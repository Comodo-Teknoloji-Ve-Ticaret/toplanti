using Microsoft.EntityFrameworkCore;
using Toplanti.Domain;

namespace Toplanti.Application;

public class CategoryService(IAppDbContext db, AccessGuard guard)
{
    public async Task<IReadOnlyList<CategoryDto>> ListAsync(CancellationToken ct) =>
        await db.Categories.OrderBy(c => c.SortOrder).ThenBy(c => c.Name)
            .Select(c => new CategoryDto(c.Id, c.Name, c.Color, c.SortOrder, db.Participants.Count(p => p.CategoryId == c.Id)))
            .ToListAsync(ct);

    public async Task<CategoryDto> SaveAsync(Guid? id, SaveCategoryRequest req, CancellationToken ct)
    {
        var name = Text.Required(req.Name, 60, "Kategori adı");
        if (await db.Categories.AnyAsync(c => c.Name == name && c.Id != id, ct)) throw new ConflictException("Bu isimde kategori var.");
        var cat = id is null ? new Category { Name = name, CreatedAt = guard.Now }
            : await db.Categories.FirstOrDefaultAsync(c => c.Id == id, ct) ?? throw new NotFoundException("Kategori bulunamadı.");
        cat.Name = name;
        cat.Color = Text.Color(req.Color);
        cat.SortOrder = req.SortOrder;
        if (id is null) db.Categories.Add(cat);
        guard.Audit(id is null ? "category.created" : "category.updated", "Category", cat.Id, cat.Name);
        await db.SaveChangesAsync(ct);
        return new CategoryDto(cat.Id, cat.Name, cat.Color, cat.SortOrder, 0);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct)
    {
        var cat = await db.Categories.FirstOrDefaultAsync(c => c.Id == id, ct) ?? throw new NotFoundException("Kategori bulunamadı.");
        await db.Participants.Where(p => p.CategoryId == id).ExecuteUpdateAsync(s => s.SetProperty(p => p.CategoryId, (Guid?)null), ct);
        db.Categories.Remove(cat);
        guard.Audit("category.deleted", "Category", id, cat.Name);
        await db.SaveChangesAsync(ct);
    }
}

public class MeetingService(IAppDbContext db, AccessGuard guard)
{
    public async Task<IReadOnlyList<MeetingDto>> ListAsync(CancellationToken ct)
    {
        var q = db.Meetings.AsQueryable();
        if (guard.Role == UserRole.Staff)
        {
            var uid = guard.UserId;
            q = q.Where(m => db.MeetingStaff.Any(s => s.MeetingId == m.Id && s.UserId == uid));
        }
        return await q.OrderByDescending(m => m.StartsAt).Select(Projection).ToListAsync(ct);
    }

    public async Task<MeetingDto> GetAsync(Guid id, CancellationToken ct)
    {
        await guard.MeetingAsync(id, ct);
        return await db.Meetings.Where(m => m.Id == id).Select(Projection).FirstAsync(ct);
    }

    private System.Linq.Expressions.Expression<Func<Meeting, MeetingDto>> Projection => m => new MeetingDto(
        m.Id, m.Title, m.Description, m.Venue, m.Address, m.StartsAt, m.EndsAt, m.Latitude, m.Longitude, m.GeofenceMeters, m.Status,
        db.Participants.Count(p => p.MeetingId == m.Id),
        db.Participants.Count(p => p.MeetingId == m.Id && p.CheckedInAt != null),
        m.CreatedAt);

    public async Task<MeetingDto> SaveAsync(Guid? id, SaveMeetingRequest req, CancellationToken ct)
    {
        var m = id is null ? new Meeting { Title = "", CreatedAt = guard.Now, CreatedById = guard.UserId }
            : await db.Meetings.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw new NotFoundException("Toplantı bulunamadı.");
        m.Title = Text.Required(req.Title, 200, "Toplantı adı");
        m.Description = Text.Clean(req.Description, 4000);
        m.Venue = Text.Clean(req.Venue, 200);
        m.Address = Text.Clean(req.Address, 500);
        m.StartsAt = DateTime.SpecifyKind(req.StartsAt.ToUniversalTime(), DateTimeKind.Utc);
        m.EndsAt = req.EndsAt is { } e ? DateTime.SpecifyKind(e.ToUniversalTime(), DateTimeKind.Utc) : null;
        if (m.EndsAt is { } end && end < m.StartsAt) throw new BadRequestException("Bitiş, başlangıçtan önce olamaz.");
        if ((req.Latitude is null) != (req.Longitude is null) || (req.Latitude is not null && !Geo.IsValid(req.Latitude, req.Longitude)))
            throw new BadRequestException("Salon konumu geçersiz.");
        m.Latitude = req.Latitude;
        m.Longitude = req.Longitude;
        m.GeofenceMeters = Math.Clamp(req.GeofenceMeters ?? 300, 20, 50000);
        m.Status = Enum.IsDefined(req.Status) ? req.Status : MeetingStatus.Active;
        if (id is null) db.Meetings.Add(m);
        guard.Audit(id is null ? "meeting.created" : "meeting.updated", "Meeting", m.Id, m.Title);
        await db.SaveChangesAsync(ct);
        return await GetAsync(m.Id, ct);
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct)
    {
        var m = await db.Meetings.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw new NotFoundException("Toplantı bulunamadı.");
        var campaigns = db.MessageCampaigns.Where(c => c.MeetingId == id).Select(c => c.Id);
        await db.MessageRecipients.Where(r => campaigns.Contains(r.CampaignId)).ExecuteDeleteAsync(ct);
        await db.MessageCampaigns.Where(c => c.MeetingId == id).ExecuteDeleteAsync(ct);
        await db.CheckIns.Where(c => c.MeetingId == id).ExecuteDeleteAsync(ct);
        await db.ImportBatches.Where(c => c.MeetingId == id).ExecuteDeleteAsync(ct);
        await db.Participants.Where(c => c.MeetingId == id).ExecuteDeleteAsync(ct);
        await db.MeetingStaff.Where(c => c.MeetingId == id).ExecuteDeleteAsync(ct);
        db.Meetings.Remove(m);
        guard.Audit("meeting.deleted", "Meeting", id, m.Title);
        await db.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<StaffDto>> StaffAsync(Guid meetingId, CancellationToken ct)
    {
        await guard.MeetingAsync(meetingId, ct);
        return await db.MeetingStaff.Where(s => s.MeetingId == meetingId)
            .Select(s => new StaffDto(s.UserId, s.User!.UserName, s.User.FullName, s.User.Role, s.Gate))
            .ToListAsync(ct);
    }

    public async Task<IReadOnlyList<StaffDto>> SetStaffAsync(Guid meetingId, List<StaffAssignment> list, CancellationToken ct)
    {
        await guard.MeetingAsync(meetingId, ct);
        var ids = list.Select(x => x.UserId).Distinct().ToList();
        var valid = await db.Users.Where(u => ids.Contains(u.Id) && u.IsActive && u.Role != UserRole.Viewer).Select(u => u.Id).ToListAsync(ct);
        if (valid.Count != ids.Count) throw new BadRequestException("Listede okutma yetkisi olmayan veya pasif kullanıcı var.");
        await db.MeetingStaff.Where(s => s.MeetingId == meetingId).ExecuteDeleteAsync(ct);
        foreach (var a in list.DistinctBy(x => x.UserId))
            db.MeetingStaff.Add(new MeetingStaff { MeetingId = meetingId, UserId = a.UserId, Gate = Text.Clean(a.Gate, 40) });
        guard.Audit("meeting.staff.updated", "Meeting", meetingId, $"{ids.Count} görevli");
        await db.SaveChangesAsync(ct);
        return await StaffAsync(meetingId, ct);
    }
}
