using Microsoft.EntityFrameworkCore;
using Toplanti.Domain;

namespace Toplanti.Application;

public static class PasswordPolicy
{
    public const int MinLength = 10;

    public static void Validate(string? password)
    {
        if (password is null || password.Length < MinLength || password.Length > 128 || !password.Any(char.IsLetter) || !password.Any(char.IsDigit))
            throw new BadRequestException($"Şifre en az {MinLength} karakter olmalı, harf ve rakam içermelidir.");
    }
}

public class AuthService(IAppDbContext db, IPasswordHasher hasher, ITokenService tokens, ICurrentUser me, AccessGuard guard)
{
    public const int MaxFailedAttempts = 5;
    public static readonly TimeSpan LockoutDuration = TimeSpan.FromMinutes(15);
    private const string Generic = "Kullanıcı adı veya şifre hatalı.";
    // Kullanıcı bulunamadığında da aynı sürede yanıt vermek için kullanılan sahte özet (kullanıcı adı tahminini zorlaştırır).
    private static string? _dummyHash;

    public static UserDto ToDto(User u) => new(u.Id, u.UserName, u.FullName, u.Email, u.Phone, u.Role, u.IsActive, u.LastLoginAt, u.LockoutEnd, u.MustChangePassword, u.CreatedAt);

    public async Task<AuthResult> LoginAsync(LoginRequest req, CancellationToken ct)
    {
        var name = (req.UserName ?? "").Trim().ToLowerInvariant();
        var user = name.Length is > 0 and <= 64 ? await db.Users.FirstOrDefaultAsync(u => u.UserName == name, ct) : null;
        var now = guard.Now;

        if (user is null)
        {
            hasher.Verify(_dummyHash ??= hasher.Hash(Guid.NewGuid().ToString()), req.Password ?? "");
            guard.Audit("auth.login.failed", "User", null, $"Bilinmeyen kullanıcı: {Text.Clean(name, 64)}");
            await db.SaveChangesAsync(ct);
            throw new UnauthorizedException(Generic);
        }
        if (user.LockoutEnd is { } until && until > now)
        {
            var minutes = (int)Math.Ceiling((until - now).TotalMinutes);
            throw new UnauthorizedException($"Çok fazla hatalı deneme. Hesap {minutes} dakika kilitli.");
        }
        if (!hasher.Verify(user.PasswordHash, req.Password ?? "") || !user.IsActive)
        {
            user.FailedLoginCount++;
            if (user.FailedLoginCount >= MaxFailedAttempts)
            {
                user.LockoutEnd = now.Add(LockoutDuration);
                user.FailedLoginCount = 0;
                guard.Audit("auth.lockout", "User", user.Id, user.UserName);
            }
            guard.Audit("auth.login.failed", "User", user.Id, user.IsActive ? "Hatalı şifre" : "Pasif hesap");
            await db.SaveChangesAsync(ct);
            throw new UnauthorizedException(Generic);
        }

        user.FailedLoginCount = 0;
        user.LockoutEnd = null;
        user.LastLoginAt = now;
        var (raw, refresh) = NewRefresh(user.Id, Guid.NewGuid(), now);
        db.RefreshTokens.Add(refresh);
        db.AuditLogs.Add(new AuditLog { CreatedAt = now, UserId = user.Id, UserName = user.UserName, Action = "auth.login", Entity = "User", EntityId = user.Id.ToString(), Ip = me.Ip, Details = Text.Clean(me.UserAgent, 300) });
        await RemoveExpiredAsync(user.Id, now, ct);
        await db.SaveChangesAsync(ct);
        return Result(user, raw, refresh);
    }

    public async Task<AuthResult> RefreshAsync(string? raw, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(raw) || raw.Length > 200) throw new UnauthorizedException();
        var hash = tokens.HashToken(raw);
        var token = await db.RefreshTokens.Include(t => t.User).FirstOrDefaultAsync(t => t.TokenHash == hash, ct) ?? throw new UnauthorizedException();
        var now = guard.Now;

        if (token.RevokedAt is not null)
        {
            // Kullanılmış anahtar yeniden geldi: çalınmış olabilir, tüm zinciri iptal et.
            await db.RefreshTokens.Where(t => t.FamilyId == token.FamilyId && t.RevokedAt == null)
                .ExecuteUpdateAsync(s => s.SetProperty(t => t.RevokedAt, now), ct);
            db.AuditLogs.Add(new AuditLog { CreatedAt = now, UserId = token.UserId, UserName = token.User?.UserName, Action = "auth.token.reuse", Entity = "User", EntityId = token.UserId.ToString(), Ip = me.Ip });
            await db.SaveChangesAsync(ct);
            throw new UnauthorizedException();
        }
        if (token.ExpiresAt <= now || token.User is not { IsActive: true } user) throw new UnauthorizedException();

        var (newRaw, next) = NewRefresh(user.Id, token.FamilyId, now);
        token.RevokedAt = now;
        token.ReplacedById = next.Id;
        db.RefreshTokens.Add(next);
        await db.SaveChangesAsync(ct);
        return Result(user, newRaw, next);
    }

    public async Task LogoutAsync(string? raw, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(raw) || raw.Length > 200) return;
        var hash = tokens.HashToken(raw);
        var token = await db.RefreshTokens.FirstOrDefaultAsync(t => t.TokenHash == hash, ct);
        if (token is null) return;
        token.RevokedAt ??= guard.Now;
        guard.Audit("auth.logout", "User", token.UserId);
        await db.SaveChangesAsync(ct);
    }

    public async Task<UserDto> MeAsync(CancellationToken ct) =>
        ToDto(await db.Users.FirstOrDefaultAsync(u => u.Id == guard.UserId, ct) ?? throw new UnauthorizedException());

    public async Task ChangePasswordAsync(ChangePasswordRequest req, CancellationToken ct)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == guard.UserId, ct) ?? throw new UnauthorizedException();
        if (!hasher.Verify(user.PasswordHash, req.CurrentPassword ?? "")) throw new BadRequestException("Mevcut şifre hatalı.");
        PasswordPolicy.Validate(req.NewPassword);
        if (req.NewPassword == req.CurrentPassword) throw new BadRequestException("Yeni şifre eskisiyle aynı olamaz.");
        user.PasswordHash = hasher.Hash(req.NewPassword);
        user.MustChangePassword = false;
        user.SecurityStamp = Guid.NewGuid().ToString("N");
        await RevokeAllAsync(db, user.Id, guard.Now, ct);
        guard.Audit("auth.password.changed", "User", user.Id);
        await db.SaveChangesAsync(ct);
    }

    internal static Task RevokeAllAsync(IAppDbContext db, Guid userId, DateTime now, CancellationToken ct) =>
        db.RefreshTokens.Where(t => t.UserId == userId && t.RevokedAt == null).ExecuteUpdateAsync(s => s.SetProperty(t => t.RevokedAt, now), ct);

    private Task RemoveExpiredAsync(Guid userId, DateTime now, CancellationToken ct) =>
        db.RefreshTokens.Where(t => t.UserId == userId && t.ExpiresAt < now.AddDays(-7)).ExecuteDeleteAsync(ct);

    private (string Raw, RefreshToken Token) NewRefresh(Guid userId, Guid family, DateTime now)
    {
        var raw = tokens.NewRefreshToken();
        return (raw, new RefreshToken
        {
            UserId = userId,
            FamilyId = family,
            TokenHash = tokens.HashToken(raw),
            CreatedAt = now,
            ExpiresAt = now.Add(tokens.RefreshLifetime),
            CreatedIp = me.Ip,
            UserAgent = Text.Clean(me.UserAgent, 300),
        });
    }

    private AuthResult Result(User user, string raw, RefreshToken refresh)
    {
        var (access, exp) = tokens.CreateAccessToken(user);
        return new AuthResult(access, exp, raw, refresh.ExpiresAt, ToDto(user));
    }
}

public class UserService(IAppDbContext db, IPasswordHasher hasher, AccessGuard guard)
{
    public async Task<IReadOnlyList<UserDto>> ListAsync(CancellationToken ct) =>
        (await db.Users.OrderBy(u => u.Role).ThenBy(u => u.FullName).ToListAsync(ct)).Select(AuthService.ToDto).ToList();

    public async Task<UserDto> CreateAsync(CreateUserRequest req, CancellationToken ct)
    {
        var name = NormalizeUserName(req.UserName);
        if (await db.Users.AnyAsync(u => u.UserName == name, ct)) throw new ConflictException("Bu kullanıcı adı kullanılıyor.");
        PasswordPolicy.Validate(req.Password);
        RequireRole(req.Role);
        var user = new User
        {
            UserName = name,
            FullName = Text.Required(req.FullName, 120, "Ad Soyad"),
            Email = Text.Email(req.Email),
            Phone = Text.PhoneOrThrow(req.Phone),
            Role = req.Role,
            PasswordHash = hasher.Hash(req.Password),
            MustChangePassword = true,
            CreatedAt = guard.Now,
        };
        db.Users.Add(user);
        guard.Audit("user.created", "User", user.Id, $"{user.UserName} ({user.Role})");
        await db.SaveChangesAsync(ct);
        return AuthService.ToDto(user);
    }

    public async Task<UserDto> UpdateAsync(Guid id, UpdateUserRequest req, CancellationToken ct)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == id, ct) ?? throw new NotFoundException("Kullanıcı bulunamadı.");
        RequireRole(req.Role);
        var demoted = user.Role == UserRole.Admin && (req.Role != UserRole.Admin || !req.IsActive);
        if (demoted && id == guard.UserId) throw new BadRequestException("Kendi yönetici yetkinizi kaldıramazsınız.");
        if (demoted && await db.Users.CountAsync(u => u.Role == UserRole.Admin && u.IsActive, ct) <= 1)
            throw new BadRequestException("En az bir aktif yönetici kalmalıdır.");

        var securityChanged = user.Role != req.Role || user.IsActive != req.IsActive;
        user.FullName = Text.Required(req.FullName, 120, "Ad Soyad");
        user.Email = Text.Email(req.Email);
        user.Phone = Text.PhoneOrThrow(req.Phone);
        user.Role = req.Role;
        user.IsActive = req.IsActive;
        if (securityChanged)
        {
            user.SecurityStamp = Guid.NewGuid().ToString("N");
            await AuthService.RevokeAllAsync(db, user.Id, guard.Now, ct);
        }
        guard.Audit("user.updated", "User", user.Id, $"{user.UserName}: rol={user.Role}, aktif={user.IsActive}");
        await db.SaveChangesAsync(ct);
        return AuthService.ToDto(user);
    }

    public async Task ResetPasswordAsync(Guid id, ResetPasswordRequest req, CancellationToken ct)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == id, ct) ?? throw new NotFoundException("Kullanıcı bulunamadı.");
        PasswordPolicy.Validate(req.NewPassword);
        user.PasswordHash = hasher.Hash(req.NewPassword);
        user.MustChangePassword = id != guard.UserId;
        user.SecurityStamp = Guid.NewGuid().ToString("N");
        user.FailedLoginCount = 0;
        user.LockoutEnd = null;
        await AuthService.RevokeAllAsync(db, user.Id, guard.Now, ct);
        guard.Audit("user.password.reset", "User", user.Id, user.UserName);
        await db.SaveChangesAsync(ct);
    }

    public async Task UnlockAsync(Guid id, CancellationToken ct)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == id, ct) ?? throw new NotFoundException("Kullanıcı bulunamadı.");
        user.FailedLoginCount = 0;
        user.LockoutEnd = null;
        guard.Audit("user.unlocked", "User", user.Id, user.UserName);
        await db.SaveChangesAsync(ct);
    }

    private static void RequireRole(UserRole role)
    {
        if (!Enum.IsDefined(role)) throw new BadRequestException("Geçersiz rol.");
    }

    public static string NormalizeUserName(string? raw)
    {
        var name = (raw ?? "").Trim().ToLowerInvariant();
        if (name.Length is < 3 or > 64 || !name.All(c => char.IsAsciiLetterOrDigit(c) || c is '.' or '_' or '-' or '@'))
            throw new BadRequestException("Kullanıcı adı 3-64 karakter olmalı; harf, rakam ve . _ - @ içerebilir.");
        return name;
    }
}
