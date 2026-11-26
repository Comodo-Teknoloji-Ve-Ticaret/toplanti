using Microsoft.EntityFrameworkCore;
using Toplanti.Domain;

namespace Toplanti.Application;

public interface IAppDbContext
{
    DbSet<User> Users { get; }
    DbSet<RefreshToken> RefreshTokens { get; }
    DbSet<Meeting> Meetings { get; }
    DbSet<MeetingStaff> MeetingStaff { get; }
    DbSet<Category> Categories { get; }
    DbSet<Participant> Participants { get; }
    DbSet<CheckIn> CheckIns { get; }
    DbSet<MessageTemplate> MessageTemplates { get; }
    DbSet<MessageCampaign> MessageCampaigns { get; }
    DbSet<MessageRecipient> MessageRecipients { get; }
    DbSet<ImportBatch> ImportBatches { get; }
    DbSet<AuditLog> AuditLogs { get; }
    DbSet<IntegrationSetting> IntegrationSettings { get; }
    Task<int> SaveChangesAsync(CancellationToken ct = default);
}

public interface ICurrentUser
{
    Guid? Id { get; }
    string? UserName { get; }
    UserRole? Role { get; }
    string? Ip { get; }
    string? UserAgent { get; }
}

public interface IPasswordHasher
{
    string Hash(string password);
    bool Verify(string hash, string password);
}

public interface ITokenService
{
    (string Token, DateTime ExpiresAt) CreateAccessToken(User user);
    string NewRefreshToken();
    string HashToken(string raw);
    TimeSpan RefreshLifetime { get; }
}

public interface IQrService
{
    byte[] Png(string text, int pixelsPerModule = 10);
}

public record ImportRow(int Row, string? FullName, string? Title, string? Organization, string? Email, string? Phone, string? Category, string? Notes);

public interface IExcelService
{
    IReadOnlyList<ImportRow> ReadParticipants(Stream stream);
    byte[] ParticipantTemplate();
    byte[] AttendanceReport(AttendanceExport data);
}

public interface ICampaignQueue
{
    void Enqueue(Guid campaignId);
}

public record OutgoingMessage(string To, string? Subject, string Body, string? ProviderTemplateId, IReadOnlyList<string> TemplateParams, byte[]? QrPng, string? QrCode, string? RecipientName);

public record SendResult(bool Success, string? ProviderMessageId, string? Error)
{
    public static SendResult Ok(string? id) => new(true, id, null);
    public static SendResult Fail(string error) => new(false, null, error);
}

public interface IMessageSender
{
    MessageChannel Channel { get; }
    bool IsConfigured(IntegrationConfig config);
    Task<SendResult> SendAsync(OutgoingMessage message, IntegrationConfig config, CancellationToken ct);
}

public record SmtpConfig(string? Host, int Port, string? User, string? Password, string? FromEmail, string? FromName, string Security);
public record GupshupConfig(string? ApiKey, string? Source, string? AppName, string ApiUrl);
public record SmsConfig(string Provider, string? User, string? Password, string? Header, string? ApiKey, string? ApiSecret);
public record IntegrationConfig(SmtpConfig Smtp, GupshupConfig Gupshup, SmsConfig Sms);

public interface ISettingsStore
{
    Task<IntegrationConfig> LoadAsync(CancellationToken ct);
    Task<IReadOnlyList<SettingDto>> ListAsync(CancellationToken ct);
    Task SaveAsync(IReadOnlyDictionary<string, string?> values, Guid? userId, CancellationToken ct);
}

// ---------- Hatalar (API katmanı HTTP durum kodlarına çevirir) ----------

public class AppException(string message) : Exception(message);
public class NotFoundException(string message = "Kayıt bulunamadı.") : AppException(message);
public class ForbiddenException(string message = "Bu işlem için yetkiniz yok.") : AppException(message);
public class UnauthorizedException(string message = "Oturum geçersiz.") : AppException(message);
public class ConflictException(string message) : AppException(message);
public class BadRequestException(string message, IDictionary<string, string[]>? errors = null) : AppException(message)
{
    public IDictionary<string, string[]>? Errors { get; } = errors;
}

public record Paged<T>(IReadOnlyList<T> Items, int Total, int Page, int PageSize);

public static class Paging
{
    public static (int Page, int Size) Clamp(int? page, int? size, int max = 200) =>
        (Math.Max(1, page ?? 1), Math.Clamp(size ?? 25, 1, max));
}
