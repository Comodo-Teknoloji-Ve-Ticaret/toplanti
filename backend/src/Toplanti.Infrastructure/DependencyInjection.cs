using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Toplanti.Application;
using Toplanti.Infrastructure.Files;
using Toplanti.Infrastructure.Messaging;
using Toplanti.Infrastructure.Persistence;
using Toplanti.Infrastructure.Security;

namespace Toplanti.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration config)
    {
        var provider = config["Database:Provider"] ?? "SqlServer";
        var cs = config.GetConnectionString("Db") ?? throw new InvalidOperationException("ConnectionStrings:Db tanımlı değil (ortam değişkeni ConnectionStrings__Db).");
        services.AddDbContext<AppDbContext>(o =>
        {
            if (provider == "Sqlite") o.UseSqlite(cs);
            else o.UseSqlServer(cs, sql => sql.MigrationsHistoryTable(AppDbContext.MigrationsTable).EnableRetryOnFailure(3));
        });
        services.AddScoped<IAppDbContext>(sp => sp.GetRequiredService<AppDbContext>());

        // Şifreleme anahtarları veritabanında: uygulama havuzu yeniden başlasa veya sunucu değişse de gizli ayarlar çözülebilir.
        services.AddDataProtection().SetApplicationName("Toplanti.Takip").PersistKeysToDbContext<AppDbContext>();

        services.AddSingleton(TimeProvider.System);
        services.AddSingleton(config.GetSection("Jwt").Get<JwtOptions>() ?? new JwtOptions());
        services.AddSingleton<IPasswordHasher, PasswordHasher>();
        services.AddSingleton<ITokenService, TokenService>();
        services.AddSingleton<IQrService, QrService>();
        services.AddSingleton<IExcelService, ExcelService>();
        services.AddScoped<ISettingsStore, SettingsStore>();
        services.AddScoped<Seeder>();

        services.AddHttpClient("gupshup", c => c.Timeout = TimeSpan.FromSeconds(20));
        services.AddHttpClient("sms", c => c.Timeout = TimeSpan.FromSeconds(20));
        services.AddSingleton<IMessageSender, EmailSender>();
        services.AddSingleton<IMessageSender, GupshupWhatsAppSender>();
        services.AddSingleton<IMessageSender, SmsSender>();
        services.AddSingleton<CampaignQueue>();
        services.AddSingleton<ICampaignQueue>(sp => sp.GetRequiredService<CampaignQueue>());
        services.AddHostedService<CampaignProcessor>();
        return services;
    }
}
