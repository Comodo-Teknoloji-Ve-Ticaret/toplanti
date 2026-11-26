using Microsoft.EntityFrameworkCore;
using Toplanti.Domain;

namespace Toplanti.Application;

public record SettingDefinition(string Key, string Group, string Label, bool IsSecret, string? Default = null, string? Hint = null);

public static class SettingKeys
{
    public static readonly IReadOnlyList<SettingDefinition> All =
    [
        new("smtp.host", "E-posta (SMTP)", "SMTP sunucusu", false, null, "ör. smtp.yandex.com, smtp.office365.com, mail.alanadi.com"),
        new("smtp.port", "E-posta (SMTP)", "Port", false, "587", "587 (STARTTLS) veya 465 (SSL)"),
        new("smtp.security", "E-posta (SMTP)", "Güvenlik", false, "StartTls", "StartTls, Ssl veya None"),
        new("smtp.user", "E-posta (SMTP)", "Kullanıcı adı", false),
        new("smtp.password", "E-posta (SMTP)", "Şifre", true),
        new("smtp.fromEmail", "E-posta (SMTP)", "Gönderen adresi", false),
        new("smtp.fromName", "E-posta (SMTP)", "Gönderen adı", false, "Toplantı Organizasyonu"),
        new("gupshup.apiKey", "WhatsApp (Gupshup)", "API anahtarı", true, null, "Gupshup panel → Settings → API Key"),
        new("gupshup.source", "WhatsApp (Gupshup)", "Gönderen numara", false, null, "Ülke koduyla, + olmadan: 90850XXXXXXX"),
        new("gupshup.appName", "WhatsApp (Gupshup)", "Uygulama adı (src.name)", false),
        new("gupshup.apiUrl", "WhatsApp (Gupshup)", "API adresi", false, "https://api.gupshup.io/wa/api/v1"),
        new("sms.provider", "SMS", "Sağlayıcı", false, "None", "None, Netgsm veya IletiMerkezi"),
        new("sms.user", "SMS", "Kullanıcı kodu (Netgsm)", false),
        new("sms.password", "SMS", "Şifre (Netgsm)", true),
        new("sms.apiKey", "SMS", "API anahtarı (İleti Merkezi)", false),
        new("sms.apiSecret", "SMS", "API gizli anahtarı (İleti Merkezi)", true),
        new("sms.header", "SMS", "Mesaj başlığı (gönderen adı)", false, null, "Sağlayıcıda onaylı başlık"),
    ];

    public static SettingDefinition? Find(string key) => All.FirstOrDefault(d => d.Key == key);
}

public class TemplateService(IAppDbContext db, AccessGuard guard)
{
    public async Task<IReadOnlyList<TemplateDto>> ListAsync(CancellationToken ct) =>
        await db.MessageTemplates.OrderBy(t => t.Channel).ThenBy(t => t.Name).Select(t => ToDto(t)).ToListAsync(ct);

    private static TemplateDto ToDto(MessageTemplate t) =>
        new(t.Id, t.Name, t.Channel, t.Subject, t.Body, t.ProviderTemplateId, t.ProviderParams, t.IncludeQr, t.IsActive, t.CreatedAt);

    public async Task<TemplateDto> SaveAsync(Guid? id, SaveTemplateRequest req, CancellationToken ct)
    {
        if (!Enum.IsDefined(req.Channel)) throw new BadRequestException("Geçersiz kanal.");
        var t = id is null ? new MessageTemplate { Name = "", Body = "", CreatedAt = guard.Now }
            : await db.MessageTemplates.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw new NotFoundException("Şablon bulunamadı.");
        t.Name = Text.Required(req.Name, 120, "Şablon adı");
        t.Channel = req.Channel;
        t.Subject = Text.Clean(req.Subject, 250);
        t.Body = Text.Required(req.Body, req.Channel == MessageChannel.Email ? 20000 : 1600, "Mesaj metni");
        t.ProviderTemplateId = Text.Clean(req.ProviderTemplateId, 100);
        t.ProviderParams = Text.Clean(req.ProviderParams, 500);
        t.IncludeQr = req.IncludeQr && req.Channel == MessageChannel.Email;
        t.IsActive = req.IsActive;
        if (t.Channel == MessageChannel.Email && t.Subject is null) throw new BadRequestException("E-posta şablonunda konu zorunludur.");
        if (id is null) db.MessageTemplates.Add(t);
        guard.Audit(id is null ? "template.created" : "template.updated", "MessageTemplate", t.Id, t.Name);
        await db.SaveChangesAsync(ct);
        return ToDto(t);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct)
    {
        var t = await db.MessageTemplates.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw new NotFoundException("Şablon bulunamadı.");
        db.MessageTemplates.Remove(t);
        guard.Audit("template.deleted", "MessageTemplate", id, t.Name);
        await db.SaveChangesAsync(ct);
    }
}

public class CampaignService(IAppDbContext db, AccessGuard guard, ISettingsStore settings, IEnumerable<IMessageSender> senders, ICampaignQueue queue)
{
    private IQueryable<Participant> AudienceQuery(Guid meetingId, Audience audience, Guid? categoryId, List<Guid>? ids)
    {
        var q = db.Participants.Where(p => p.MeetingId == meetingId);
        if (ids is { Count: > 0 }) return q.Where(p => ids.Contains(p.Id));
        return audience switch
        {
            Audience.Attended => q.Where(p => p.CheckedInAt != null),
            Audience.NotAttended => q.Where(p => p.CheckedInAt == null),
            Audience.Category => q.Where(p => p.CategoryId == categoryId),
            _ => q,
        };
    }

    public async Task<AudiencePreview> PreviewAsync(Guid meetingId, AudienceRequest req, CancellationToken ct)
    {
        await guard.MeetingAsync(meetingId, ct);
        var q = AudienceQuery(meetingId, req.Audience, req.CategoryId, req.ParticipantIds);
        var total = await q.CountAsync(ct);
        var reachable = req.Channel == MessageChannel.Email ? await q.CountAsync(p => p.Email != null, ct) : await q.CountAsync(p => p.Phone != null, ct);
        var cfg = await settings.LoadAsync(ct);
        return new AudiencePreview(total, reachable, total - reachable, Sender(req.Channel).IsConfigured(cfg));
    }

    public async Task<CampaignDto> CreateAsync(Guid meetingId, CreateCampaignRequest req, CancellationToken ct)
    {
        await guard.MeetingAsync(meetingId, ct);
        if (!Enum.IsDefined(req.Channel) || !Enum.IsDefined(req.Audience)) throw new BadRequestException("Geçersiz kanal veya hedef kitle.");
        if (req.Audience == Audience.Category && req.CategoryId is null && req.ParticipantIds is not { Count: > 0 }) throw new BadRequestException("Kategori seçin.");
        var body = Text.Required(req.Body, req.Channel == MessageChannel.Email ? 20000 : 1600, "Mesaj metni");
        var subject = Text.Clean(req.Subject, 250);
        if (req.Channel == MessageChannel.Email && subject is null) throw new BadRequestException("E-posta konusu zorunludur.");

        var people = await AudienceQuery(meetingId, req.Audience, req.CategoryId, req.ParticipantIds)
            .Select(p => new { p.Id, p.Email, p.Phone }).ToListAsync(ct);
        if (people.Count == 0) throw new BadRequestException("Seçilen hedef kitlede kimse yok.");
        if (people.Count > 20000) throw new BadRequestException("Bir gönderimde en fazla 20.000 kişi olabilir.");

        var cfg = await settings.LoadAsync(ct);
        var now = guard.Now;
        var campaign = new MessageCampaign
        {
            MeetingId = meetingId, Channel = req.Channel, TemplateId = req.TemplateId, Subject = subject, Body = body,
            ProviderTemplateId = req.Channel == MessageChannel.WhatsApp ? Text.Clean(req.ProviderTemplateId, 100) : null,
            ProviderParams = req.Channel == MessageChannel.WhatsApp ? Text.Clean(req.ProviderParams, 500) : null,
            IncludeQr = req.IncludeQr && req.Channel == MessageChannel.Email, Audience = req.ParticipantIds is { Count: > 0 } ? Audience.All : req.Audience,
            CategoryId = req.CategoryId, CreatedById = guard.UserId, CreatedAt = now, Simulated = !Sender(req.Channel).IsConfigured(cfg),
        };
        foreach (var p in people)
        {
            var address = req.Channel == MessageChannel.Email ? p.Email : p.Phone;
            campaign.Recipients.Add(new MessageRecipient
            {
                ParticipantId = p.Id, Address = address, CreatedAt = now,
                Status = address is null ? RecipientStatus.Skipped : RecipientStatus.Pending,
                Error = address is null ? (req.Channel == MessageChannel.Email ? "E-posta adresi yok" : "Telefon numarası yok") : null,
            });
        }
        campaign.Total = people.Count;
        campaign.SkippedCount = campaign.Recipients.Count(r => r.Status == RecipientStatus.Skipped);
        db.MessageCampaigns.Add(campaign);
        guard.Audit("campaign.created", "MessageCampaign", campaign.Id, $"{req.Channel}: {people.Count} kişi{(campaign.Simulated ? " (simülasyon)" : "")}");
        await db.SaveChangesAsync(ct);
        queue.Enqueue(campaign.Id);
        return await GetAsync(meetingId, campaign.Id, ct);
    }

    public async Task<IReadOnlyList<CampaignDto>> ListAsync(Guid meetingId, CancellationToken ct)
    {
        await guard.MeetingAsync(meetingId, ct);
        return await db.MessageCampaigns.Where(c => c.MeetingId == meetingId).OrderByDescending(c => c.CreatedAt).Select(Projection).ToListAsync(ct);
    }

    public async Task<CampaignDto> GetAsync(Guid meetingId, Guid id, CancellationToken ct)
    {
        await guard.MeetingAsync(meetingId, ct);
        return await db.MessageCampaigns.Where(c => c.Id == id && c.MeetingId == meetingId).Select(Projection).FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException("Gönderim bulunamadı.");
    }

    private System.Linq.Expressions.Expression<Func<MessageCampaign, CampaignDto>> Projection => c => new CampaignDto(
        c.Id, c.MeetingId, c.Channel, c.Subject, c.Body, c.Audience,
        db.Categories.Where(x => x.Id == c.CategoryId).Select(x => x.Name).FirstOrDefault(),
        c.Status, c.Total, c.SentCount, c.FailedCount, c.SkippedCount, c.Simulated, c.CreatedBy!.FullName, c.CreatedAt, c.StartedAt, c.CompletedAt);

    public async Task<Paged<RecipientDto>> RecipientsAsync(Guid meetingId, Guid id, string? status, int? page, int? pageSize, CancellationToken ct)
    {
        await GetAsync(meetingId, id, ct);
        var (pg, size) = Paging.Clamp(page, pageSize, 500);
        var q = db.MessageRecipients.Where(r => r.CampaignId == id);
        if (Enum.TryParse<RecipientStatus>(status, true, out var s)) q = q.Where(r => r.Status == s);
        var total = await q.CountAsync(ct);
        var items = await q.OrderBy(r => r.Participant!.FullName).Skip((pg - 1) * size).Take(size)
            .Select(r => new RecipientDto(r.Id, r.ParticipantId, r.Participant!.FullName, r.Address, r.Status, r.Error, r.SentAt)).ToListAsync(ct);
        return new Paged<RecipientDto>(items, total, pg, size);
    }

    public async Task CancelAsync(Guid meetingId, Guid id, CancellationToken ct)
    {
        await GetAsync(meetingId, id, ct);
        var n = await db.MessageCampaigns.Where(c => c.Id == id && (c.Status == CampaignStatus.Queued || c.Status == CampaignStatus.Sending))
            .ExecuteUpdateAsync(s => s.SetProperty(c => c.Status, CampaignStatus.Cancelled).SetProperty(c => c.CompletedAt, guard.Now), ct);
        if (n == 0) throw new BadRequestException("Bu gönderim artık iptal edilemez.");
        guard.Audit("campaign.cancelled", "MessageCampaign", id);
        await db.SaveChangesAsync(ct);
    }

    public async Task<CampaignDto> RetryFailedAsync(Guid meetingId, Guid id, CancellationToken ct)
    {
        await GetAsync(meetingId, id, ct);
        var c = await db.MessageCampaigns.FirstAsync(x => x.Id == id, ct);
        if (c.Status is CampaignStatus.Queued or CampaignStatus.Sending) throw new BadRequestException("Gönderim zaten sürüyor.");
        var n = await db.MessageRecipients.Where(r => r.CampaignId == id && r.Status == RecipientStatus.Failed)
            .ExecuteUpdateAsync(s => s.SetProperty(r => r.Status, RecipientStatus.Pending).SetProperty(r => r.Error, (string?)null), ct);
        if (n == 0) throw new BadRequestException("Tekrar denenecek hatalı gönderim yok.");
        c.FailedCount -= n;
        c.Status = CampaignStatus.Queued;
        c.CompletedAt = null;
        guard.Audit("campaign.retry", "MessageCampaign", id, $"{n} alıcı");
        await db.SaveChangesAsync(ct);
        queue.Enqueue(id);
        return await GetAsync(meetingId, id, ct);
    }

    public async Task<SendResult> TestAsync(TestMessageRequest req, CancellationToken ct)
    {
        guard.RequireAdmin();
        var cfg = await settings.LoadAsync(ct);
        var sender = Sender(req.Channel);
        if (!sender.IsConfigured(cfg)) throw new BadRequestException("Bu kanalın ayarları eksik. Önce bilgileri kaydedin.");
        var to = req.Channel == MessageChannel.Email ? Text.Email(req.To) : Phone.Normalize(req.To);
        if (to is null) throw new BadRequestException("Alıcı geçersiz.");
        var result = await sender.SendAsync(new OutgoingMessage(to, "Test mesajı", "Bu bir test mesajıdır. Toplantı Takip sistemi bağlantısı çalışıyor.",
            null, [], null, null, null), cfg, ct);
        guard.Audit("integration.test", "IntegrationSetting", req.Channel, result.Success ? $"Başarılı → {to}" : $"Hata: {result.Error}");
        await db.SaveChangesAsync(ct);
        return result;
    }

    public async Task<IntegrationStatus> StatusAsync(CancellationToken ct)
    {
        var cfg = await settings.LoadAsync(ct);
        return new IntegrationStatus(Sender(MessageChannel.Email).IsConfigured(cfg), Sender(MessageChannel.WhatsApp).IsConfigured(cfg),
            Sender(MessageChannel.Sms).IsConfigured(cfg), cfg.Sms.Provider);
    }

    private IMessageSender Sender(MessageChannel ch) => senders.First(s => s.Channel == ch);
}

public class AuditService(IAppDbContext db)
{
    public async Task<Paged<AuditDto>> ListAsync(string? search, int? page, int? pageSize, CancellationToken ct)
    {
        var (pg, size) = Paging.Clamp(page, pageSize, 500);
        var q = db.AuditLogs.AsQueryable();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            q = q.Where(a => a.Action.Contains(s) || (a.UserName != null && a.UserName.Contains(s)) || (a.Details != null && a.Details.Contains(s)));
        }
        var total = await q.CountAsync(ct);
        var items = await q.OrderByDescending(a => a.Id).Skip((pg - 1) * size).Take(size)
            .Select(a => new AuditDto(a.Id, a.CreatedAt, a.UserName, a.Action, a.Entity, a.EntityId, a.Details, a.Ip)).ToListAsync(ct);
        return new Paged<AuditDto>(items, total, pg, size);
    }
}
