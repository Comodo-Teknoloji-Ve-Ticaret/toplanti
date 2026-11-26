using Toplanti.Domain;

namespace Toplanti.Application;

// ---------- Kimlik ----------
public record LoginRequest(string UserName, string Password);
public record UserDto(Guid Id, string UserName, string FullName, string? Email, string? Phone, UserRole Role, bool IsActive,
    DateTime? LastLoginAt, DateTime? LockoutEnd, bool MustChangePassword, DateTime CreatedAt);
public record AuthResult(string AccessToken, DateTime ExpiresAt, string RefreshToken, DateTime RefreshExpiresAt, UserDto User);
public record ChangePasswordRequest(string CurrentPassword, string NewPassword);

public record CreateUserRequest(string UserName, string FullName, string? Email, string? Phone, UserRole Role, string Password);
public record UpdateUserRequest(string FullName, string? Email, string? Phone, UserRole Role, bool IsActive);
public record ResetPasswordRequest(string NewPassword);

// ---------- Kategori ----------
public record CategoryDto(Guid Id, string Name, string Color, int SortOrder, int ParticipantCount);
public record SaveCategoryRequest(string Name, string Color, int SortOrder);

// ---------- Toplantı ----------
public record MeetingDto(Guid Id, string Title, string? Description, string? Venue, string? Address, DateTime StartsAt, DateTime? EndsAt,
    double? Latitude, double? Longitude, int GeofenceMeters, MeetingStatus Status, int Invited, int Attended, DateTime CreatedAt);
public record SaveMeetingRequest(string Title, string? Description, string? Venue, string? Address, DateTime StartsAt, DateTime? EndsAt,
    double? Latitude, double? Longitude, int? GeofenceMeters, MeetingStatus Status);
public record StaffDto(Guid UserId, string UserName, string FullName, UserRole Role, string? Gate);
public record StaffAssignment(Guid UserId, string? Gate);

// ---------- Katılımcı ----------
public record ParticipantDto(Guid Id, Guid MeetingId, string FullName, string? Title, string? Organization, string? Email, string? Phone,
    Guid? CategoryId, string? CategoryName, string? CategoryColor, string? BadgeCode, string? Notes, DateTime? CheckedInAt,
    DateTime? BadgePrintedAt, DateTime? LastMessagedAt, DateTime CreatedAt);
public record SaveParticipantRequest(string FullName, string? Title, string? Organization, string? Email, string? Phone, Guid? CategoryId, string? Notes);
public record ParticipantQuery(string? Search, Guid? CategoryId, string? Status, int? Page, int? PageSize, string? Sort);
public record DeskParticipantDto(Guid Id, string FullName, string? Title, string? Organization, string? CategoryName, string? CategoryColor, DateTime? CheckedInAt);
public record BadgeDto(Guid Id, string FullName, string? Title, string? Organization, string? CategoryName, string? CategoryColor, string BadgeCode);
public record IdsRequest(List<Guid> Ids);

// ---------- Excel aktarımı ----------
public record ImportError(int Row, string Message);
public record ImportPreviewRow(int Row, string FullName, string? Title, string? Organization, string? Email, string? Phone, string? Category, string Action);
public record ImportResult(bool DryRun, int TotalRows, int Added, int Updated, int Skipped, IReadOnlyList<ImportError> Errors, IReadOnlyList<ImportPreviewRow> Preview);
public record ImportBatchDto(Guid Id, string FileName, int TotalRows, int Added, int Updated, int Skipped, string? CreatedBy, DateTime CreatedAt);

// ---------- Okutma ----------
public record ScanRequest(string Code, double? Latitude, double? Longitude, double? Accuracy, DateTime? ClientTime, string? Gate);
public record ManualCheckInRequest(Guid ParticipantId, double? Latitude, double? Longitude, double? Accuracy, DateTime? ClientTime, string? Gate);
public record ScanResultDto(CheckInResult Result, string Message, DeskParticipantDto? Participant, DateTime? FirstCheckInAt, string? FirstCheckInBy,
    double? DistanceMeters, bool OutsideGeofence, int Invited, int Attended);
public record CheckInDto(Guid Id, DateTime CreatedAt, CheckInResult Result, CheckInMethod Method, Guid? ParticipantId, string? ParticipantName,
    string? Organization, string? CategoryName, string StaffName, string? Gate, double? Latitude, double? Longitude, double? AccuracyMeters,
    double? DistanceMeters, bool OutsideGeofence, string? RawCode);

// ---------- Rapor ----------
public record CategoryStat(string Name, string Color, int Invited, int Attended);
public record TimeBucket(DateTime Start, int Count);
public record StaffStat(string FullName, string? Gate, int Accepted, int Duplicate, int Rejected);
public record LocationPoint(double Latitude, double Longitude, CheckInResult Result, string? Name, DateTime Time, bool OutsideGeofence);
public record RecentArrival(string FullName, string? Organization, string? CategoryName, string? CategoryColor, DateTime Time, string StaffName);
public record ReportDto(Guid MeetingId, string Title, int Invited, int Attended, int NotAttended, double Rate, int TotalScans, int Duplicates,
    int Unknown, int WrongMeeting, int OutsideGeofence, int ManualCheckIns, IReadOnlyList<CategoryStat> ByCategory, IReadOnlyList<TimeBucket> ByTime,
    IReadOnlyList<StaffStat> ByStaff, IReadOnlyList<LocationPoint> Locations, IReadOnlyList<RecentArrival> Recent,
    double? VenueLatitude, double? VenueLongitude, int GeofenceMeters, DateTime GeneratedAt);

public record AttendanceExport(Meeting Meeting, ReportDto Report, IReadOnlyList<ParticipantDto> Participants, IReadOnlyList<CheckInDto> CheckIns);

// ---------- Mesajlaşma ----------
public record TemplateDto(Guid Id, string Name, MessageChannel Channel, string? Subject, string Body, string? ProviderTemplateId,
    string? ProviderParams, bool IncludeQr, bool IsActive, DateTime CreatedAt);
public record SaveTemplateRequest(string Name, MessageChannel Channel, string? Subject, string Body, string? ProviderTemplateId,
    string? ProviderParams, bool IncludeQr, bool IsActive);

public record AudienceRequest(MessageChannel Channel, Audience Audience, Guid? CategoryId, List<Guid>? ParticipantIds);
public record AudiencePreview(int Total, int Reachable, int MissingAddress, bool ProviderConfigured);
public record CreateCampaignRequest(MessageChannel Channel, Audience Audience, Guid? CategoryId, List<Guid>? ParticipantIds, Guid? TemplateId,
    string? Subject, string Body, string? ProviderTemplateId, string? ProviderParams, bool IncludeQr);
public record CampaignDto(Guid Id, Guid MeetingId, MessageChannel Channel, string? Subject, string Body, Audience Audience, string? CategoryName,
    CampaignStatus Status, int Total, int SentCount, int FailedCount, int SkippedCount, bool Simulated, string CreatedBy, DateTime CreatedAt,
    DateTime? StartedAt, DateTime? CompletedAt);
public record RecipientDto(Guid Id, Guid ParticipantId, string FullName, string? Address, RecipientStatus Status, string? Error, DateTime? SentAt);
public record TestMessageRequest(MessageChannel Channel, string To);

// ---------- Ayarlar / Kayıtlar ----------
public record SettingDto(string Key, string Group, string Label, bool IsSecret, string? Value, bool HasValue, string? Hint, DateTime? UpdatedAt);
public record SaveSettingsRequest(Dictionary<string, string?> Values);
public record AuditDto(long Id, DateTime CreatedAt, string? UserName, string Action, string? Entity, string? EntityId, string? Details, string? Ip);
public record IntegrationStatus(bool Email, bool WhatsApp, bool Sms, string SmsProvider);
