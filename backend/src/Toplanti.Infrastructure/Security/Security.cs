using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using Toplanti.Application;
using Toplanti.Domain;

namespace Toplanti.Infrastructure.Security;

/// <summary>ASP.NET Identity v3 şifre özeti (PBKDF2-HMAC-SHA512, 100.000 tur, tuzlu).</summary>
public class PasswordHasher : IPasswordHasher
{
    private static readonly PasswordHasher<object> Inner = new();
    private static readonly object Subject = new();

    public string Hash(string password) => Inner.HashPassword(Subject, password);

    public bool Verify(string hash, string password)
    {
        try { return Inner.VerifyHashedPassword(Subject, hash, password) != PasswordVerificationResult.Failed; }
        catch (FormatException) { return false; }
    }
}

public class JwtOptions
{
    public const string Issuer = "toplanti-takip";
    public const string Audience = "toplanti-takip-api";
    public string Key { get; set; } = "";
    public int AccessMinutes { get; set; } = 15;
    public int RefreshDays { get; set; } = 7;

    public SymmetricSecurityKey SigningKey()
    {
        if (Encoding.UTF8.GetByteCount(Key) < 48)
            throw new InvalidOperationException("Jwt:Key en az 48 karakter olmalı (ortam değişkeni Jwt__Key veya web.config).");
        return new SymmetricSecurityKey(Encoding.UTF8.GetBytes(Key));
    }
}

public static class Claims
{
    public const string Role = "role";
    public const string Name = "name";
    public const string Stamp = "stamp";
}

public class TokenService(JwtOptions options, TimeProvider time) : ITokenService
{
    public TimeSpan RefreshLifetime => TimeSpan.FromDays(options.RefreshDays);

    public (string Token, DateTime ExpiresAt) CreateAccessToken(User user)
    {
        var now = time.GetUtcNow().UtcDateTime;
        var exp = now.AddMinutes(options.AccessMinutes);
        var token = new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
        {
            Issuer = JwtOptions.Issuer,
            Audience = JwtOptions.Audience,
            Claims = new Dictionary<string, object>
            {
                [JwtRegisteredClaimNames.Sub] = user.Id.ToString(),
                [JwtRegisteredClaimNames.Jti] = Guid.NewGuid().ToString("N"),
                [Claims.Role] = user.Role.ToString(),
                [Claims.Name] = user.UserName,
                [Claims.Stamp] = user.SecurityStamp,
            },
            IssuedAt = now,
            NotBefore = now,
            Expires = exp,
            SigningCredentials = new SigningCredentials(options.SigningKey(), SecurityAlgorithms.HmacSha256),
        });
        return (token, exp);
    }

    public string NewRefreshToken() => Base64Url(RandomNumberGenerator.GetBytes(48));

    public string HashToken(string raw) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(raw)));

    private static string Base64Url(byte[] b) => Convert.ToBase64String(b).TrimEnd('=').Replace('+', '-').Replace('/', '_');
}
