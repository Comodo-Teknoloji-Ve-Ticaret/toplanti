using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Toplanti.Domain;

namespace Toplanti.Application;

public class ParticipantService(IAppDbContext db, AccessGuard guard)
{
    public async Task<Paged<ParticipantDto>> ListAsync(Guid meetingId, ParticipantQuery query, CancellationToken ct)
    {
        // Görevli kişisel iletişim bilgilerini görmez; girişte yalnız isimle arama (DeskSearch) kullanır.
        if (guard.Role == UserRole.Staff) throw new ForbiddenException("Görevliler katılımcı listesini göremez; okutma ekranındaki aramayı kullanın.");
        await guard.MeetingAsync(meetingId, ct);
        var (page, size) = Paging.Clamp(query.Page, query.PageSize, 1000);
        var q = db.Participants.Where(p => p.MeetingId == meetingId);
        var term = SearchNormalizer.Normalize(query.Search);
        if (term.Length > 0) q = q.Where(p => p.SearchText.Contains(term));
        if (query.CategoryId is { } cat) q = q.Where(p => p.CategoryId == cat);
        q = query.Status switch
        {
            "geldi" => q.Where(p => p.CheckedInAt != null),
            "gelmedi" => q.Where(p => p.CheckedInAt == null),
            "kartBasilmadi" => q.Where(p => p.BadgePrintedAt == null),
            _ => q,
        };
        q = query.Sort switch
        {
            "kurum" => q.OrderBy(p => p.Organization).ThenBy(p => p.FullName),
            "giris" => q.OrderByDescending(p => p.CheckedInAt),
            "eklenme" => q.OrderByDescending(p => p.CreatedAt),
            _ => q.OrderBy(p => p.FullName),
        };
        var total = await q.CountAsync(ct);
        var showCode = guard.IsAdmin;
        var items = await q.Skip((page - 1) * size).Take(size)
            .Select(p => new ParticipantDto(p.Id, p.MeetingId, p.FullName, p.Title, p.Organization, p.Email, p.Phone, p.CategoryId,
                p.Category != null ? p.Category.Name : null, p.Category != null ? p.Category.Color : null, showCode ? p.BadgeCode : null,
                p.Notes, p.CheckedInAt, p.BadgePrintedAt, p.LastMessagedAt, p.CreatedAt))
            .ToListAsync(ct);
        return new Paged<ParticipantDto>(items, total, page, size);
    }

    public async Task<ParticipantDto> SaveAsync(Guid meetingId, Guid? id, SaveParticipantRequest req, CancellationToken ct)
    {
        await guard.MeetingAsync(meetingId, ct);
        var p = id is null ? new Participant { MeetingId = meetingId, FullName = "", BadgeCode = BadgeCodes.New(), CreatedAt = guard.Now }
            : await db.Participants.FirstOrDefaultAsync(x => x.Id == id && x.MeetingId == meetingId, ct) ?? throw new NotFoundException("Katılımcı bulunamadı.");
        p.FullName = Text.Required(req.FullName, 150, "Ad Soyad");
        p.Title = Text.Clean(req.Title, 150);
        p.Organization = Text.Clean(req.Organization, 200);
        p.Email = Text.Email(req.Email);
        p.Phone = Text.PhoneOrThrow(req.Phone);
        p.Notes = Text.Clean(req.Notes, 1000);
        if (req.CategoryId is { } c && !await db.Categories.AnyAsync(x => x.Id == c, ct)) throw new BadRequestException("Kategori bulunamadı.");
        p.CategoryId = req.CategoryId;
        await EnsureUniqueAsync(meetingId, p.Id, p.Email, p.Phone, ct);
        p.UpdatedAt = id is null ? null : guard.Now;
        p.RefreshSearchText();
        if (id is null) db.Participants.Add(p);
        guard.Audit(id is null ? "participant.created" : "participant.updated", "Participant", p.Id, p.FullName);
        await db.SaveChangesAsync(ct);
        return await GetAsync(meetingId, p.Id, ct);
    }

    public async Task<ParticipantDto> GetAsync(Guid meetingId, Guid id, CancellationToken ct)
    {
        await guard.MeetingAsync(meetingId, ct);
        var showCode = guard.IsAdmin;
        return await db.Participants.Where(p => p.Id == id && p.MeetingId == meetingId)
            .Select(p => new ParticipantDto(p.Id, p.MeetingId, p.FullName, p.Title, p.Organization, p.Email, p.Phone, p.CategoryId,
                p.Category != null ? p.Category.Name : null, p.Category != null ? p.Category.Color : null, showCode ? p.BadgeCode : null,
                p.Notes, p.CheckedInAt, p.BadgePrintedAt, p.LastMessagedAt, p.CreatedAt))
            .FirstOrDefaultAsync(ct) ?? throw new NotFoundException("Katılımcı bulunamadı.");
    }

    public async Task<int> DeleteAsync(Guid meetingId, List<Guid> ids, CancellationToken ct)
    {
        await guard.MeetingAsync(meetingId, ct);
        var targets = db.Participants.Where(p => p.MeetingId == meetingId && ids.Contains(p.Id));
        await db.MessageRecipients.Where(r => targets.Select(t => t.Id).Contains(r.ParticipantId)).ExecuteDeleteAsync(ct);
        await db.CheckIns.Where(c => c.ParticipantId != null && targets.Select(t => t.Id).Contains(c.ParticipantId.Value))
            .ExecuteUpdateAsync(s => s.SetProperty(c => c.ParticipantId, (Guid?)null), ct);
        var n = await targets.ExecuteDeleteAsync(ct);
        guard.Audit("participant.deleted", "Meeting", meetingId, $"{n} katılımcı silindi");
        await db.SaveChangesAsync(ct);
        return n;
    }

    /// <summary>Kayıp/çalıntı kart: eski QR geçersiz olur, yeni kart basılmalıdır.</summary>
    public async Task<ParticipantDto> RegenerateCodeAsync(Guid meetingId, Guid id, CancellationToken ct)
    {
        await guard.MeetingAsync(meetingId, ct);
        var p = await db.Participants.FirstOrDefaultAsync(x => x.Id == id && x.MeetingId == meetingId, ct) ?? throw new NotFoundException("Katılımcı bulunamadı.");
        p.BadgeCode = BadgeCodes.New();
        p.BadgePrintedAt = null;
        guard.Audit("participant.code.regenerated", "Participant", p.Id, p.FullName);
        await db.SaveChangesAsync(ct);
        return await GetAsync(meetingId, id, ct);
    }

    public async Task<IReadOnlyList<BadgeDto>> BadgesAsync(Guid meetingId, List<Guid>? ids, CancellationToken ct)
    {
        await guard.MeetingAsync(meetingId, ct);
        var q = db.Participants.Where(p => p.MeetingId == meetingId);
        if (ids is { Count: > 0 }) q = q.Where(p => ids.Contains(p.Id));
        return await q.OrderBy(p => p.Category != null ? p.Category.SortOrder : 999).ThenBy(p => p.FullName)
            .Select(p => new BadgeDto(p.Id, p.FullName, p.Title, p.Organization, p.Category != null ? p.Category.Name : null,
                p.Category != null ? p.Category.Color : null, p.BadgeCode))
            .ToListAsync(ct);
    }

    public async Task<int> MarkPrintedAsync(Guid meetingId, List<Guid> ids, CancellationToken ct)
    {
        await guard.MeetingAsync(meetingId, ct);
        var now = guard.Now;
        var n = await db.Participants.Where(p => p.MeetingId == meetingId && ids.Contains(p.Id))
            .ExecuteUpdateAsync(s => s.SetProperty(p => p.BadgePrintedAt, now), ct);
        guard.Audit("badges.printed", "Meeting", meetingId, $"{n} yaka kartı basıldı");
        await db.SaveChangesAsync(ct);
        return n;
    }

    /// <summary>Kartını unutan kişi için girişte isimle arama (görevli de kullanır; e-posta/telefon/kod dönmez).</summary>
    public async Task<IReadOnlyList<DeskParticipantDto>> DeskSearchAsync(Guid meetingId, string? search, CancellationToken ct)
    {
        await guard.MeetingAsync(meetingId, ct);
        var term = SearchNormalizer.Normalize(search);
        if (term.Length < 2) return [];
        return await db.Participants.Where(p => p.MeetingId == meetingId && p.SearchText.Contains(term))
            .OrderBy(p => p.FullName).Take(20)
            .Select(p => new DeskParticipantDto(p.Id, p.FullName, p.Title, p.Organization, p.Category != null ? p.Category.Name : null,
                p.Category != null ? p.Category.Color : null, p.CheckedInAt))
            .ToListAsync(ct);
    }

    private async Task EnsureUniqueAsync(Guid meetingId, Guid id, string? email, string? phone, CancellationToken ct)
    {
        if (email is not null && await db.Participants.AnyAsync(p => p.MeetingId == meetingId && p.Id != id && p.Email == email, ct))
            throw new ConflictException("Bu e-posta ile kayıtlı bir katılımcı var.");
        if (phone is not null && await db.Participants.AnyAsync(p => p.MeetingId == meetingId && p.Id != id && p.Phone == phone, ct))
            throw new ConflictException("Bu telefon ile kayıtlı bir katılımcı var.");
    }
}

public class ImportService(IAppDbContext db, AccessGuard guard, IExcelService excel)
{
    public const int MaxRows = 20000;

    public async Task<ImportResult> ImportAsync(Guid meetingId, Stream file, string fileName, bool dryRun, bool updateExisting, CancellationToken ct)
    {
        await guard.MeetingAsync(meetingId, ct);
        IReadOnlyList<ImportRow> rows;
        try { rows = excel.ReadParticipants(file); }
        catch (BadRequestException) { throw; }
        catch (Exception) { throw new BadRequestException("Excel dosyası okunamadı. Lütfen .xlsx biçiminde ve ilk satırı başlık olan bir dosya yükleyin."); }
        if (rows.Count > MaxRows) throw new BadRequestException($"Bir seferde en fazla {MaxRows} satır aktarılabilir.");

        var existing = await db.Participants.Where(p => p.MeetingId == meetingId).ToListAsync(ct);
        var byEmail = existing.Where(p => p.Email != null).GroupBy(p => p.Email!).ToDictionary(g => g.Key, g => g.First());
        var byPhone = existing.Where(p => p.Phone != null).GroupBy(p => p.Phone!).ToDictionary(g => g.Key, g => g.First());
        var categories = await db.Categories.ToListAsync(ct);
        var catByName = categories.ToDictionary(c => SearchNormalizer.Normalize(c.Name));
        var seenEmail = new HashSet<string>();
        var seenPhone = new HashSet<string>();
        var errors = new List<ImportError>();
        var preview = new List<ImportPreviewRow>();
        int added = 0, updated = 0, skipped = 0;
        var now = guard.Now;

        foreach (var r in rows)
        {
            var name = Text.Clean(r.FullName, 150);
            if (name is null)
            {
                if (new[] { r.Email, r.Phone, r.Organization }.All(string.IsNullOrWhiteSpace)) continue; // tamamen boş satır
                errors.Add(new(r.Row, "Ad Soyad boş.")); skipped++; continue;
            }
            string? email, phone;
            try { email = Text.Email(r.Email); }
            catch (BadRequestException e) { errors.Add(new(r.Row, e.Message)); skipped++; continue; }
            phone = Phone.Normalize(r.Phone);
            if (!string.IsNullOrWhiteSpace(r.Phone) && phone is null) { errors.Add(new(r.Row, $"Geçersiz telefon: {r.Phone}")); skipped++; continue; }
            if ((email is not null && !seenEmail.Add(email)) || (phone is not null && !seenPhone.Add(phone)))
            {
                errors.Add(new(r.Row, "Dosyada tekrar eden kişi (aynı e-posta/telefon).")); skipped++; continue;
            }

            Category? cat = null;
            var catName = Text.Clean(r.Category, 60);
            if (catName is not null && !catByName.TryGetValue(SearchNormalizer.Normalize(catName), out cat))
            {
                cat = new Category { Name = catName, Color = Palette[catByName.Count % Palette.Length], SortOrder = catByName.Count + 1, CreatedAt = now };
                catByName[SearchNormalizer.Normalize(catName)] = cat;
                if (!dryRun) db.Categories.Add(cat);
            }

            var match = (email is not null ? byEmail.GetValueOrDefault(email) : null) ?? (phone is not null ? byPhone.GetValueOrDefault(phone) : null);
            string action;
            if (match is not null)
            {
                if (!updateExisting) { skipped++; action = "Atlandı (zaten kayıtlı)"; }
                else
                {
                    updated++; action = "Güncellenecek";
                    if (!dryRun)
                    {
                        match.FullName = name;
                        match.Title = Text.Clean(r.Title, 150) ?? match.Title;
                        match.Organization = Text.Clean(r.Organization, 200) ?? match.Organization;
                        match.Email = email ?? match.Email;
                        match.Phone = phone ?? match.Phone;
                        match.CategoryId = cat?.Id ?? match.CategoryId;
                        match.Notes = Text.Clean(r.Notes, 1000) ?? match.Notes;
                        match.UpdatedAt = now;
                        match.RefreshSearchText();
                    }
                }
            }
            else
            {
                added++; action = "Eklenecek";
                if (!dryRun)
                {
                    var p = new Participant
                    {
                        MeetingId = meetingId, FullName = name, Title = Text.Clean(r.Title, 150), Organization = Text.Clean(r.Organization, 200),
                        Email = email, Phone = phone, CategoryId = cat?.Id, Notes = Text.Clean(r.Notes, 1000), BadgeCode = BadgeCodes.New(), CreatedAt = now,
                    };
                    p.RefreshSearchText();
                    db.Participants.Add(p);
                }
            }
            if (preview.Count < 50) preview.Add(new(r.Row, name, Text.Clean(r.Title, 150), Text.Clean(r.Organization, 200), email, phone, catName, action));
        }

        if (!dryRun)
        {
            db.ImportBatches.Add(new ImportBatch
            {
                MeetingId = meetingId, FileName = Text.Clean(Path.GetFileName(fileName), 200) ?? "dosya.xlsx", TotalRows = rows.Count, Added = added,
                Updated = updated, Skipped = skipped, ErrorsJson = errors.Count > 0 ? JsonSerializer.Serialize(errors.Take(500)) : null,
                CreatedById = guard.UserId, CreatedAt = now,
            });
            guard.Audit("participants.imported", "Meeting", meetingId, $"{fileName}: +{added}, ~{updated}, atlanan {skipped}");
            await db.SaveChangesAsync(ct);
        }
        return new ImportResult(dryRun, rows.Count, added, updated, skipped, errors.Take(500).ToList(), preview);
    }

    public async Task<IReadOnlyList<ImportBatchDto>> HistoryAsync(Guid meetingId, CancellationToken ct)
    {
        await guard.MeetingAsync(meetingId, ct);
        return await db.ImportBatches.Where(b => b.MeetingId == meetingId).OrderByDescending(b => b.CreatedAt).Take(50)
            .Select(b => new ImportBatchDto(b.Id, b.FileName, b.TotalRows, b.Added, b.Updated, b.Skipped, b.CreatedBy!.FullName, b.CreatedAt))
            .ToListAsync(ct);
    }

    private static readonly string[] Palette = ["#1565C0", "#C62828", "#2E7D32", "#6A1B9A", "#EF6C00", "#00838F", "#AD1457", "#4E342E"];
}
