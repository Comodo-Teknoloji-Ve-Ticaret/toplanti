using System.Security.Claims;
using Microsoft.IdentityModel.JsonWebTokens;
using Toplanti.Application;
using Toplanti.Domain;
using Toplanti.Infrastructure.Security;

namespace Toplanti.Api;

public static class Policies
{
    public const string Admin = "admin";
    public const string Scan = "scan";
    public const string Read = "read";
}

public class HttpCurrentUser(IHttpContextAccessor http) : ICurrentUser
{
    private ClaimsPrincipal? P => http.HttpContext?.User;
    public Guid? Id => Guid.TryParse(P?.FindFirstValue(JwtRegisteredClaimNames.Sub), out var id) ? id : null;
    public string? UserName => P?.FindFirstValue(Claims.Name);
    public UserRole? Role => Enum.TryParse<UserRole>(P?.FindFirstValue(Claims.Role), out var r) ? r : null;
    public string? Ip => http.HttpContext?.Connection.RemoteIpAddress?.ToString();
    public string? UserAgent => http.HttpContext?.Request.Headers.UserAgent.ToString();
}

public static class SecurityHeaders
{
    /// <summary>
    /// Tarayıcı güvenlik başlıkları. Kamera ve konum yalnız bu site için açık; çerçeveleme, MIME tahmini ve dış betikler kapalı.
    /// Harita karoları OpenStreetMap'ten yüklenir.
    /// </summary>
    public static IApplicationBuilder UseSecurityHeaders(this IApplicationBuilder app) => app.Use((ctx, next) =>
    {
        var h = ctx.Response.Headers;
        h.XContentTypeOptions = "nosniff";
        h.XFrameOptions = "DENY";
        h["Referrer-Policy"] = "strict-origin-when-cross-origin";
        h["Permissions-Policy"] = "camera=(self), geolocation=(self), microphone=(), payment=(), usb=()";
        h["Cross-Origin-Opener-Policy"] = "same-origin";
        h["Cross-Origin-Resource-Policy"] = "same-origin";
        h.ContentSecurityPolicy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
                                  "font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https://*.tile.openstreetmap.org; " +
                                  "connect-src 'self'; media-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; " +
                                  "form-action 'self'; frame-ancestors 'none'";
        if (ctx.Request.Path.StartsWithSegments("/api")) h.CacheControl = "no-store";
        return next(ctx);
    });
}

public static class RefreshCookie
{
    public const string Name = "tt_rt";
    public const string Path = "/api/auth";

    public static void Set(HttpContext http, string token, DateTime expires) =>
        http.Response.Cookies.Append(Name, token, new CookieOptions
        {
            HttpOnly = true,
            Secure = http.Request.IsHttps || !IsLocal(http),
            SameSite = SameSiteMode.Strict,
            Path = Path,
            Expires = expires,
            IsEssential = true,
        });

    public static void Clear(HttpContext http) =>
        http.Response.Cookies.Delete(Name, new CookieOptions { Path = Path, HttpOnly = true, Secure = http.Request.IsHttps, SameSite = SameSiteMode.Strict });

    private static bool IsLocal(HttpContext http) => http.Request.Host.Host is "localhost" or "127.0.0.1";

    /// <summary>Çerezle gelen isteklerde CSRF koruması: tarayıcılar başka siteden bu başlığı ön kontrol (CORS) olmadan gönderemez.</summary>
    public static void RequireCsrfHeader(HttpContext http)
    {
        if (http.Request.Headers["X-Requested-With"] != "toplanti") throw new ForbiddenException("Geçersiz istek kaynağı.");
    }
}
