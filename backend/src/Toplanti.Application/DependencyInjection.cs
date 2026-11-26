using Microsoft.Extensions.DependencyInjection;

namespace Toplanti.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services) => services
        .AddScoped<AccessGuard>()
        .AddScoped<AuthService>()
        .AddScoped<UserService>()
        .AddScoped<CategoryService>()
        .AddScoped<MeetingService>()
        .AddScoped<ParticipantService>()
        .AddScoped<ImportService>()
        .AddScoped<CheckInService>()
        .AddScoped<ReportService>()
        .AddScoped<TemplateService>()
        .AddScoped<CampaignService>()
        .AddScoped<AuditService>();
}
