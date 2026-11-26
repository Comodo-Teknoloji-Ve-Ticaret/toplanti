using System.Security.Claims;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using Toplanti.Api;
using Toplanti.Application;
using Toplanti.Infrastructure;
using Toplanti.Infrastructure.Persistence;
using Toplanti.Infrastructure.Security;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.ConfigureKestrel(k => { k.AddServerHeader = false; k.Limits.MaxRequestBodySize = 12 * 1024 * 1024; });
builder.Services.Configure<FormOptions>(o => o.MultipartBodyLengthLimit = 12 * 1024 * 1024);

builder.Services.AddApplication().AddInfrastructure(builder.Configuration);
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUser, HttpCurrentUser>();
builder.Services.AddProblemDetails();
builder.Services.ConfigureHttpJsonOptions(o =>
{
    o.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
    o.SerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.Never;
});

var jwt = builder.Configuration.GetSection("Jwt").Get<JwtOptions>() ?? new JwtOptions();
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o =>
{
    o.MapInboundClaims = false;
    o.TokenValidationParameters = new TokenValidationParameters
    {
        ValidIssuer = JwtOptions.Issuer,
        ValidAudience = JwtOptions.Audience,
        IssuerSigningKey = jwt.SigningKey(),
        ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
        RoleClaimType = Claims.Role,
        NameClaimType = Claims.Name,
        ClockSkew = TimeSpan.FromSeconds(30),
    };
    o.Events = new JwtBearerEvents
    {
        // Her istekte: hesap hâlâ aktif mi, şifre/rol değişmedi mi? Değiştiyse eski anahtar anında geçersiz.
        OnTokenValidated = async ctx =>
        {
            var sub = ctx.Principal?.FindFirstValue(JwtRegisteredClaimNames.Sub);
            var stamp = ctx.Principal?.FindFirstValue(Claims.Stamp);
            var db = ctx.HttpContext.RequestServices.GetRequiredService<AppDbContext>();
            var ok = Guid.TryParse(sub, out var id) &&
                     await db.Users.AnyAsync(u => u.Id == id && u.IsActive && u.SecurityStamp == stamp, ctx.HttpContext.RequestAborted);
            if (!ok) ctx.Fail("Oturum geçersiz.");
        },
    };
});
builder.Services.AddAuthorizationBuilder()
    .AddPolicy(Policies.Admin, p => p.RequireAuthenticatedUser().RequireRole("Admin"))
    .AddPolicy(Policies.Scan, p => p.RequireAuthenticatedUser().RequireRole("Admin", "Staff"))
    .AddPolicy(Policies.Read, p => p.RequireAuthenticatedUser().RequireRole("Admin", "Staff", "Viewer"))
    .SetFallbackPolicy(new Microsoft.AspNetCore.Authorization.AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());

builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    string Ip(HttpContext h) => h.Connection.RemoteIpAddress?.ToString() ?? "?";
    string UserOrIp(HttpContext h) => h.User.FindFirstValue(JwtRegisteredClaimNames.Sub) ?? Ip(h);
    o.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(h => RateLimitPartition.GetFixedWindowLimiter(UserOrIp(h),
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 600, Window = TimeSpan.FromMinutes(1) }));
    o.AddPolicy("auth", h => RateLimitPartition.GetFixedWindowLimiter(Ip(h),
        _ => new FixedWindowRateLimiterOptions { PermitLimit = builder.Configuration.GetValue("RateLimit:AuthPerMinute", 10), Window = TimeSpan.FromMinutes(1) }));
    o.AddPolicy("scan", h => RateLimitPartition.GetFixedWindowLimiter(UserOrIp(h),
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 180, Window = TimeSpan.FromMinutes(1) }));
    o.OnRejected = async (ctx, ct) =>
    {
        ctx.HttpContext.Response.StatusCode = StatusCodes.Status429TooManyRequests;
        await Results.Problem(title: "Çok fazla istek. Lütfen biraz bekleyip tekrar deneyin.", statusCode: 429).ExecuteAsync(ctx.HttpContext);
    };
});

var corsOrigins = builder.Configuration.GetSection("Cors:Origins").Get<string[]>() ?? [];
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins(corsOrigins).AllowAnyHeader().AllowAnyMethod().AllowCredentials()));

var app = builder.Build();

// Veritabanı: SQL Server'da migration, yerel SQLite'ta şema doğrudan oluşturulur. Ardından ilk veriler.
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    if (db.Database.IsSqlite()) await db.Database.EnsureCreatedAsync();
    else if (app.Configuration.GetValue("Database:Migrate", true)) await db.Database.MigrateAsync();
    await scope.ServiceProvider.GetRequiredService<Seeder>().RunAsync(CancellationToken.None);
}

// IIS/Plesk: API sitenin "/api" alt uygulaması olarak çalışırsa IIS "/api"yi PathBase'e ayırır; yol yeniden birleştirilir.
app.Use((ctx, next) =>
{
    if (ctx.Request.PathBase.Equals("/api", StringComparison.OrdinalIgnoreCase))
    {
        ctx.Request.Path = "/api" + ctx.Request.Path;
        ctx.Request.PathBase = PathString.Empty;
    }
    return next(ctx);
});

if (app.Configuration.GetValue("Proxy:Trusted", false))
{
    var fwd = new ForwardedHeadersOptions { ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto };
    fwd.KnownIPNetworks.Clear();
    fwd.KnownProxies.Clear();
    app.UseForwardedHeaders(fwd);
}

app.UseExceptionHandler(errorApp => errorApp.Run(async ctx =>
{
    var ex = ctx.Features.Get<IExceptionHandlerFeature>()?.Error;
    var (status, title) = ex switch
    {
        BadRequestException b => (400, b.Message),
        UnauthorizedException u => (401, u.Message),
        ForbiddenException f => (403, f.Message),
        NotFoundException n => (404, n.Message),
        ConflictException c => (409, c.Message),
        BadHttpRequestException b => (b.StatusCode, "İstek geçersiz."),
        System.Text.Json.JsonException => (400, "İstek gövdesi okunamadı."),
        _ => (500, "Beklenmeyen bir hata oluştu."),
    };
    if (status == 500) app.Logger.LogError(ex, "İşlenmeyen hata: {Path}", ctx.Request.Path);
    ctx.Response.StatusCode = status;
    var extensions = ex is BadRequestException { Errors: { } errs } ? new Dictionary<string, object?> { ["errors"] = errs } : null;
    await Results.Problem(title: title, statusCode: status, extensions: extensions).ExecuteAsync(ctx);
}));

app.UseSecurityHeaders();
if (!app.Environment.IsDevelopment()) app.UseHsts();
app.UseDefaultFiles();
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = c =>
    {
        if (c.File.Name == "index.html") c.Context.Response.Headers.CacheControl = "no-cache";
        else if (c.Context.Request.Path.StartsWithSegments("/assets")) c.Context.Response.Headers.CacheControl = "public,max-age=31536000,immutable";
    },
});
app.UseRouting();
app.UseCors();
app.UseAuthentication();
app.UseRateLimiter();
app.UseAuthorization();

app.MapApi();
// Ön yüz aynı sunucudan verilirse: /api dışındaki yollar SPA'ya düşer.
app.MapFallbackToFile("index.html").AllowAnonymous();

app.Run();

public partial class Program;
