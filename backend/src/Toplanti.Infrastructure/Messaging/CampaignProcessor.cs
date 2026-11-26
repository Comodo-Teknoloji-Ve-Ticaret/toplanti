using System.Threading.Channels;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Toplanti.Application;
using Toplanti.Domain;
using Toplanti.Infrastructure.Persistence;

namespace Toplanti.Infrastructure.Messaging;

public class CampaignQueue : ICampaignQueue
{
    private readonly Channel<Guid> _channel = Channel.CreateUnbounded<Guid>();
    public void Enqueue(Guid campaignId) => _channel.Writer.TryWrite(campaignId);
    public ChannelReader<Guid> Reader => _channel.Reader;
}

/// <summary>
/// Toplu gönderimleri arka planda işler. Durum veritabanında tutulduğu için uygulama yeniden başlarsa
/// yarım kalan gönderimler kaldığı yerden devam eder. Ayar yoksa gönderim "simülasyon" olarak işaretlenir.
/// </summary>
public class CampaignProcessor(IServiceScopeFactory scopes, CampaignQueue queue, TimeProvider time, ILogger<CampaignProcessor> log) : BackgroundService
{
    private const int Chunk = 25;

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        try
        {
            using (var scope = scopes.CreateScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                foreach (var id in await db.MessageCampaigns.Where(c => c.Status == CampaignStatus.Queued || c.Status == CampaignStatus.Sending)
                             .OrderBy(c => c.CreatedAt).Select(c => c.Id).ToListAsync(stop))
                    queue.Enqueue(id);
            }
        }
        catch (Exception ex) when (!stop.IsCancellationRequested)
        {
            log.LogWarning(ex, "Bekleyen gönderimler yüklenemedi (veritabanı henüz hazır olmayabilir).");
        }

        await foreach (var id in queue.Reader.ReadAllAsync(stop))
        {
            try { await ProcessAsync(id, stop); }
            catch (OperationCanceledException) when (stop.IsCancellationRequested) { return; }
            catch (Exception ex)
            {
                log.LogError(ex, "Gönderim {Id} işlenirken hata", id);
                using var scope = scopes.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                await db.MessageCampaigns.Where(c => c.Id == id).ExecuteUpdateAsync(s => s
                    .SetProperty(c => c.Status, CampaignStatus.Failed).SetProperty(c => c.CompletedAt, time.GetUtcNow().UtcDateTime), CancellationToken.None);
            }
        }
    }

    private async Task ProcessAsync(Guid id, CancellationToken stop)
    {
        using var scope = scopes.CreateScope();
        var sp = scope.ServiceProvider;
        var db = sp.GetRequiredService<AppDbContext>();
        var campaign = await db.MessageCampaigns.FirstOrDefaultAsync(c => c.Id == id, stop);
        if (campaign is null || campaign.Status is CampaignStatus.Completed or CampaignStatus.Cancelled or CampaignStatus.Failed) return;

        var meeting = await db.Meetings.AsNoTracking().FirstAsync(m => m.Id == campaign.MeetingId, stop);
        var config = await sp.GetRequiredService<ISettingsStore>().LoadAsync(stop);
        var sender = sp.GetServices<IMessageSender>().First(s => s.Channel == campaign.Channel);
        var qr = sp.GetRequiredService<IQrService>();
        var simulate = !sender.IsConfigured(config);
        var paramNames = (campaign.ProviderParams ?? "").Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
        // Sağlayıcı sınırlarını aşmamak için mesajlar arası kısa bekleme
        var delay = simulate ? TimeSpan.FromMilliseconds(40) : campaign.Channel == MessageChannel.Email ? TimeSpan.FromMilliseconds(150) : TimeSpan.FromMilliseconds(120);

        campaign.Status = CampaignStatus.Sending;
        campaign.StartedAt ??= time.GetUtcNow().UtcDateTime;
        campaign.Simulated = simulate;
        await db.SaveChangesAsync(stop);

        while (true)
        {
            var status = await db.MessageCampaigns.Where(c => c.Id == id).Select(c => c.Status).FirstAsync(stop);
            if (status == CampaignStatus.Cancelled) return;

            var batch = await db.MessageRecipients.Include(r => r.Participant)
                .Where(r => r.CampaignId == id && r.Status == RecipientStatus.Pending).OrderBy(r => r.Id).Take(Chunk).ToListAsync(stop);
            if (batch.Count == 0) break;

            foreach (var r in batch)
            {
                var p = r.Participant!;
                var vars = TemplateText.Variables(p, meeting);
                var body = TemplateText.Render(campaign.Body, vars);
                var subject = campaign.Subject is null ? null : TemplateText.Render(campaign.Subject, vars);
                var parameters = paramNames.Select(n => vars.GetValueOrDefault(n, n)).ToList();
                var msg = new OutgoingMessage(r.Address!, subject, body, campaign.ProviderTemplateId, parameters,
                    campaign.IncludeQr ? qr.Png(p.BadgeCode, 8) : null, campaign.IncludeQr ? p.BadgeCode : null, p.FullName);

                var result = simulate ? SendResult.Ok("SIM-" + Guid.NewGuid().ToString("N")[..12]) : await sender.SendAsync(msg, config, stop);
                var now = time.GetUtcNow().UtcDateTime;
                r.Status = result.Success ? RecipientStatus.Sent : RecipientStatus.Failed;
                r.Error = result.Error;
                r.ProviderMessageId = result.ProviderMessageId;
                r.SentAt = now;
                if (result.Success) { campaign.SentCount++; p.LastMessagedAt = now; }
                else campaign.FailedCount++;
                await Task.Delay(delay, stop);
            }
            await db.SaveChangesAsync(stop);
        }

        campaign.Status = campaign.SentCount == 0 && campaign.FailedCount > 0 ? CampaignStatus.Failed : CampaignStatus.Completed;
        campaign.CompletedAt = time.GetUtcNow().UtcDateTime;
        await db.SaveChangesAsync(stop);
        log.LogInformation("Gönderim {Id} bitti: {Sent} başarılı, {Failed} hatalı{Sim}", id, campaign.SentCount, campaign.FailedCount, simulate ? " (simülasyon)" : "");
    }
}
