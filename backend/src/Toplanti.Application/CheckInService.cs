using Microsoft.EntityFrameworkCore;
using Toplanti.Domain;

namespace Toplanti.Application;

public class CheckInService(IAppDbContext db, AccessGuard guard, ICurrentUser me)
{
    public async Task<ScanResultDto> ScanAsync(Guid meetingId, ScanRequest req, CancellationToken ct)
    {
        var meeting = await OpenMeetingAsync(meetingId, ct);
        var code = BadgeCodes.Clean(req.Code) ?? throw new BadRequestException("QR kod okunamadı.");
        var participant = await db.Participants.Include(p => p.Category).FirstOrDefaultAsync(p => p.BadgeCode == code, ct);

        if (participant is null)
            return await RecordAsync(meeting, null, CheckInResult.Unknown, CheckInMethod.Qr, req.Latitude, req.Longitude, req.Accuracy, req.ClientTime, req.Gate, code,
                "Geçersiz kart: bu kod sistemde kayıtlı değil.", ct);
        if (participant.MeetingId != meetingId)
            return await RecordAsync(meeting, null, CheckInResult.WrongMeeting, CheckInMethod.Qr, req.Latitude, req.Longitude, req.Accuracy, req.ClientTime, req.Gate, code,
                "Bu kart başka bir toplantıya ait.", ct);
        return await CheckInParticipantAsync(meeting, participant, CheckInMethod.Qr, req.Latitude, req.Longitude, req.Accuracy, req.ClientTime, req.Gate, ct);
    }

    public async Task<ScanResultDto> ManualAsync(Guid meetingId, ManualCheckInRequest req, CancellationToken ct)
    {
        var meeting = await OpenMeetingAsync(meetingId, ct);
        var participant = await db.Participants.Include(p => p.Category).FirstOrDefaultAsync(p => p.Id == req.ParticipantId && p.MeetingId == meetingId, ct)
            ?? throw new NotFoundException("Katılımcı bulunamadı.");
        return await CheckInParticipantAsync(meeting, participant, CheckInMethod.Manual, req.Latitude, req.Longitude, req.Accuracy, req.ClientTime, req.Gate, ct);
    }

    private async Task<ScanResultDto> CheckInParticipantAsync(Meeting meeting, Participant p, CheckInMethod method, double? lat, double? lng, double? acc,
        DateTime? clientTime, string? gate, CancellationToken ct)
    {
        var now = guard.Now;
        // Atomik koşullu güncelleme: iki kapıda aynı anda okutulan kart yalnız bir kez "kabul" edilir.
        var won = await db.Participants.Where(x => x.Id == p.Id && x.CheckedInAt == null)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.CheckedInAt, now), ct) == 1;
        if (won)
        {
            p.CheckedInAt = now;
            return await RecordAsync(meeting, p, CheckInResult.Accepted, method, lat, lng, acc, clientTime, gate, null, $"Hoş geldiniz, {p.FullName}", ct);
        }

        var first = await db.CheckIns.Where(c => c.ParticipantId == p.Id && c.Result == CheckInResult.Accepted)
            .OrderBy(c => c.CreatedAt).Select(c => new { c.CreatedAt, Staff = c.User!.FullName, c.Gate }).FirstOrDefaultAsync(ct);
        var firstAt = first?.CreatedAt ?? p.CheckedInAt;
        var when = firstAt is { } t ? TemplateText.Istanbul(t).ToString("HH:mm") : "daha önce";
        var r = await RecordAsync(meeting, p, CheckInResult.Duplicate, method, lat, lng, acc, clientTime, gate, null,
            $"Bu kart {when} saatinde zaten okutuldu{(first?.Staff is { } s ? $" ({s}{(first.Gate is { } g ? ", " + g : "")})" : "")}.", ct);
        return r with { FirstCheckInAt = firstAt, FirstCheckInBy = first?.Staff };
    }

    private async Task<ScanResultDto> RecordAsync(Meeting meeting, Participant? p, CheckInResult result, CheckInMethod method, double? lat, double? lng,
        double? acc, DateTime? clientTime, string? gate, string? rawCode, string message, CancellationToken ct)
    {
        if (!Geo.IsValid(lat, lng)) { lat = null; lng = null; acc = null; }
        double? distance = lat is not null && meeting.Latitude is not null
            ? Math.Round(Geo.DistanceMeters(meeting.Latitude.Value, meeting.Longitude!.Value, lat.Value, lng!.Value), 1)
            : null;
        gate = Text.Clean(gate, 40) ?? await db.MeetingStaff.Where(s => s.MeetingId == meeting.Id && s.UserId == guard.UserId).Select(s => s.Gate).FirstOrDefaultAsync(ct);
        db.CheckIns.Add(new CheckIn
        {
            MeetingId = meeting.Id, ParticipantId = p?.Id, UserId = guard.UserId, Result = result, Method = method,
            Latitude = lat, Longitude = lng, AccuracyMeters = acc is >= 0 and < 100000 ? Math.Round(acc.Value, 1) : null, DistanceMeters = distance,
            ClientTime = clientTime is { } c ? DateTime.SpecifyKind(c.ToUniversalTime(), DateTimeKind.Utc) : null,
            Gate = gate, RawCode = rawCode, Device = Text.Clean(me.UserAgent, 300), Ip = me.Ip, CreatedAt = guard.Now,
        });
        await db.SaveChangesAsync(ct);

        var invited = await db.Participants.CountAsync(x => x.MeetingId == meeting.Id, ct);
        var attended = await db.Participants.CountAsync(x => x.MeetingId == meeting.Id && x.CheckedInAt != null, ct);
        var desk = p is null ? null : new DeskParticipantDto(p.Id, p.FullName, p.Title, p.Organization, p.Category?.Name, p.Category?.Color, p.CheckedInAt);
        return new ScanResultDto(result, message, desk, result == CheckInResult.Accepted ? p?.CheckedInAt : null, null, distance,
            distance > meeting.GeofenceMeters, invited, attended);
    }

    private async Task<Meeting> OpenMeetingAsync(Guid meetingId, CancellationToken ct)
    {
        if (guard.Role == UserRole.Viewer) throw new ForbiddenException("İzleyici rolü okutma yapamaz.");
        var meeting = await guard.MeetingAsync(meetingId, ct);
        if (meeting.Status is MeetingStatus.Cancelled or MeetingStatus.Completed)
            throw new BadRequestException("Bu toplantı kapalı (iptal edildi veya tamamlandı). Okutma yapılamaz.");
        return meeting;
    }

    public async Task<Paged<CheckInDto>> ListAsync(Guid meetingId, string? result, int? page, int? pageSize, CancellationToken ct)
    {
        var meeting = await guard.MeetingAsync(meetingId, ct);
        var (pg, size) = Paging.Clamp(page, pageSize, 500);
        var q = db.CheckIns.Where(c => c.MeetingId == meetingId);
        if (Enum.TryParse<CheckInResult>(result, true, out var r)) q = q.Where(c => c.Result == r);
        if (guard.Role == UserRole.Staff) { var uid = guard.UserId; q = q.Where(c => c.UserId == uid); }
        var total = await q.CountAsync(ct);
        var items = await q.OrderByDescending(c => c.CreatedAt).Skip((pg - 1) * size).Take(size).Select(Projection(meeting.GeofenceMeters)).ToListAsync(ct);
        return new Paged<CheckInDto>(items, total, pg, size);
    }

    internal static System.Linq.Expressions.Expression<Func<CheckIn, CheckInDto>> Projection(int geofence) => c => new CheckInDto(
        c.Id, c.CreatedAt, c.Result, c.Method, c.ParticipantId, c.Participant != null ? c.Participant.FullName : null,
        c.Participant != null ? c.Participant.Organization : null,
        c.Participant != null && c.Participant.Category != null ? c.Participant.Category.Name : null,
        c.User!.FullName, c.Gate, c.Latitude, c.Longitude, c.AccuracyMeters, c.DistanceMeters, c.DistanceMeters > geofence, c.RawCode);

    /// <summary>Yanlışlıkla yapılan girişi geri al (yalnız yönetici).</summary>
    public async Task UndoAsync(Guid meetingId, Guid checkInId, CancellationToken ct)
    {
        guard.RequireAdmin();
        var c = await db.CheckIns.FirstOrDefaultAsync(x => x.Id == checkInId && x.MeetingId == meetingId, ct) ?? throw new NotFoundException("Okutma bulunamadı.");
        if (c.Result != CheckInResult.Accepted || c.ParticipantId is null) throw new BadRequestException("Yalnız kabul edilmiş girişler geri alınabilir.");
        var p = await db.Participants.FirstAsync(x => x.Id == c.ParticipantId, ct);
        p.CheckedInAt = null;
        await db.CheckIns.Where(x => x.ParticipantId == p.Id && x.Result == CheckInResult.Accepted).ExecuteDeleteAsync(ct);
        guard.Audit("checkin.undone", "Participant", p.Id, p.FullName);
        await db.SaveChangesAsync(ct);
    }
}

public class ReportService(IAppDbContext db, AccessGuard guard, IExcelService excel)
{
    public async Task<ReportDto> SummaryAsync(Guid meetingId, CancellationToken ct)
    {
        var m = await guard.MeetingAsync(meetingId, ct);
        var people = await db.Participants.Where(p => p.MeetingId == meetingId)
            .Select(p => new { p.CategoryId, p.CheckedInAt }).ToListAsync(ct);
        var cats = await db.Categories.OrderBy(c => c.SortOrder).ToListAsync(ct);
        var scans = await db.CheckIns.Where(c => c.MeetingId == meetingId)
            .Select(c => new
            {
                c.CreatedAt, c.Result, c.Method, c.Latitude, c.Longitude, c.DistanceMeters, c.Gate, Staff = c.User!.FullName,
                Name = c.Participant != null ? c.Participant.FullName : null,
            }).ToListAsync(ct);

        var invited = people.Count;
        var attended = people.Count(p => p.CheckedInAt != null);
        var byCategory = cats.Select(c => new CategoryStat(c.Name, c.Color, people.Count(p => p.CategoryId == c.Id), people.Count(p => p.CategoryId == c.Id && p.CheckedInAt != null)))
            .Where(c => c.Invited > 0).ToList();
        var uncategorized = people.Where(p => p.CategoryId == null || cats.All(c => c.Id != p.CategoryId)).ToList();
        if (uncategorized.Count > 0) byCategory.Add(new CategoryStat("Kategorisiz", "#9E9E9E", uncategorized.Count, uncategorized.Count(p => p.CheckedInAt != null)));

        // 15 dakikalık dilimlerde giriş yoğunluğu
        var accepted = scans.Where(s => s.Result == CheckInResult.Accepted).ToList();
        var byTime = accepted.GroupBy(s => new DateTime(s.CreatedAt.Ticks - s.CreatedAt.Ticks % TimeSpan.FromMinutes(15).Ticks, DateTimeKind.Utc))
            .OrderBy(g => g.Key).Select(g => new TimeBucket(g.Key, g.Count())).ToList();
        var byStaff = scans.GroupBy(s => (s.Staff, s.Gate)).Select(g => new StaffStat(g.Key.Staff, g.Key.Gate,
                g.Count(x => x.Result == CheckInResult.Accepted), g.Count(x => x.Result == CheckInResult.Duplicate),
                g.Count(x => x.Result is CheckInResult.Unknown or CheckInResult.WrongMeeting)))
            .OrderByDescending(s => s.Accepted).ToList();
        var locations = scans.Where(s => s.Latitude != null).OrderByDescending(s => s.CreatedAt).Take(1000)
            .Select(s => new LocationPoint(s.Latitude!.Value, s.Longitude!.Value, s.Result, s.Name, s.CreatedAt, s.DistanceMeters > m.GeofenceMeters)).ToList();

        var recent = await db.CheckIns.Where(c => c.MeetingId == meetingId && c.Result == CheckInResult.Accepted)
            .OrderByDescending(c => c.CreatedAt).Take(12)
            .Select(c => new RecentArrival(c.Participant!.FullName, c.Participant.Organization,
                c.Participant.Category != null ? c.Participant.Category.Name : null, c.Participant.Category != null ? c.Participant.Category.Color : null,
                c.CreatedAt, c.User!.FullName))
            .ToListAsync(ct);

        return new ReportDto(m.Id, m.Title, invited, attended, invited - attended, invited == 0 ? 0 : Math.Round(attended * 100.0 / invited, 1),
            scans.Count, scans.Count(s => s.Result == CheckInResult.Duplicate), scans.Count(s => s.Result == CheckInResult.Unknown),
            scans.Count(s => s.Result == CheckInResult.WrongMeeting), accepted.Count(s => s.DistanceMeters > m.GeofenceMeters),
            accepted.Count(s => s.Method == CheckInMethod.Manual), byCategory, byTime, byStaff, locations, recent,
            m.Latitude, m.Longitude, m.GeofenceMeters, guard.Now);
    }

    public async Task<(byte[] File, string Name)> ExportAsync(Guid meetingId, CancellationToken ct)
    {
        var m = await guard.MeetingAsync(meetingId, ct);
        var report = await SummaryAsync(meetingId, ct);
        var showCode = guard.IsAdmin;
        var participants = await db.Participants.Where(p => p.MeetingId == meetingId).OrderBy(p => p.FullName)
            .Select(p => new ParticipantDto(p.Id, p.MeetingId, p.FullName, p.Title, p.Organization, p.Email, p.Phone, p.CategoryId,
                p.Category != null ? p.Category.Name : null, p.Category != null ? p.Category.Color : null, showCode ? p.BadgeCode : null,
                p.Notes, p.CheckedInAt, p.BadgePrintedAt, p.LastMessagedAt, p.CreatedAt))
            .ToListAsync(ct);
        var checkIns = await db.CheckIns.Where(c => c.MeetingId == meetingId).OrderBy(c => c.CreatedAt)
            .Select(CheckInService.Projection(m.GeofenceMeters)).ToListAsync(ct);
        guard.Audit("report.exported", "Meeting", meetingId, m.Title);
        await db.SaveChangesAsync(ct);
        var safe = new string(m.Title.Select(ch => char.IsLetterOrDigit(ch) ? ch : '_').ToArray());
        return (excel.AttendanceReport(new AttendanceExport(m, report, participants, checkIns)), $"Katilim_Raporu_{safe}_{TemplateText.Istanbul(guard.Now):yyyyMMdd_HHmm}.xlsx");
    }
}
