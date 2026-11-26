using Microsoft.EntityFrameworkCore;
using Toplanti.Domain;

namespace Toplanti.Application;

/// <summary>Toplantı bazlı erişim kontrolü ve işlem kaydı. Rol kontrolü API'de politika ile, kayıt sahipliği burada yapılır.</summary>
public class AccessGuard(IAppDbContext db, ICurrentUser me, TimeProvider time)
{
    public Guid UserId => me.Id ?? throw new UnauthorizedException();
    public UserRole Role => me.Role ?? throw new UnauthorizedException();
    public bool IsAdmin => me.Role == UserRole.Admin;

    /// <summary>Görevli yalnız atandığı toplantıyı görebilir; yönetici ve izleyici hepsini görür.</summary>
    public async Task<Meeting> MeetingAsync(Guid meetingId, CancellationToken ct)
    {
        var meeting = await db.Meetings.FirstOrDefaultAsync(m => m.Id == meetingId, ct) ?? throw new NotFoundException("Toplantı bulunamadı.");
        if (Role == UserRole.Staff && !await db.MeetingStaff.AnyAsync(s => s.MeetingId == meetingId && s.UserId == UserId, ct))
            throw new ForbiddenException("Bu toplantıya atanmadınız.");
        return meeting;
    }

    public void RequireAdmin()
    {
        if (!IsAdmin) throw new ForbiddenException();
    }

    /// <summary>Kaydı bağlama ekler; çağıran SaveChanges ile birlikte yazar.</summary>
    public void Audit(string action, string? entity = null, object? entityId = null, string? details = null) =>
        db.AuditLogs.Add(new AuditLog
        {
            CreatedAt = time.GetUtcNow().UtcDateTime,
            UserId = me.Id,
            UserName = me.UserName,
            Action = action,
            Entity = entity,
            EntityId = entityId?.ToString(),
            Details = details is { Length: > 2000 } ? details[..2000] : details,
            Ip = me.Ip,
        });

    public DateTime Now => time.GetUtcNow().UtcDateTime;
}

internal static class Text
{
    public static string? Clean(string? s, int max)
    {
        if (string.IsNullOrWhiteSpace(s)) return null;
        s = s.Trim();
        return s.Length > max ? s[..max] : s;
    }

    public static string Required(string? s, int max, string field)
    {
        var v = Clean(s, max);
        return v ?? throw new BadRequestException($"{field} zorunludur.", new Dictionary<string, string[]> { [field] = [$"{field} zorunludur."] });
    }

    public static string? Email(string? s)
    {
        var v = Clean(s, 254)?.ToLowerInvariant();
        if (v is null) return null;
        var at = v.IndexOf('@');
        if (at < 1 || at != v.LastIndexOf('@') || v.IndexOf('.', at) < at + 2 || v.EndsWith('.') || v.Contains(' '))
            throw new BadRequestException($"Geçersiz e-posta: {v}");
        return v;
    }

    public static string? PhoneOrThrow(string? s)
    {
        if (string.IsNullOrWhiteSpace(s)) return null;
        return Phone.Normalize(s) ?? throw new BadRequestException($"Geçersiz telefon: {s}");
    }

    public static string Color(string? s) =>
        s is { Length: 7 } && s[0] == '#' && s[1..].All(Uri.IsHexDigit) ? s.ToUpperInvariant() : "#1565C0";
}
