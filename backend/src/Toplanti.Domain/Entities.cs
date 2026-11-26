namespace Toplanti.Domain;

/// <summary>Sistem rolleri. Yönetici her şeyi yönetir; Görevli yalnız atandığı toplantılarda okutma yapar; İzleyici yalnız raporları görür.</summary>
public enum UserRole { Admin = 1, Staff = 2, Viewer = 3 }

public enum MeetingStatus { Draft = 0, Active = 1, Completed = 2, Cancelled = 3 }

public enum CheckInResult
{
    /// <summary>İlk başarılı giriş.</summary>
    Accepted = 1,
    /// <summary>Kart daha önce okutulmuş.</summary>
    Duplicate = 2,
    /// <summary>Kod sistemde yok.</summary>
    Unknown = 3,
    /// <summary>Kod başka bir toplantıya ait.</summary>
    WrongMeeting = 4,
}

public enum CheckInMethod { Qr = 1, Manual = 2 }

public enum MessageChannel { Email = 1, WhatsApp = 2, Sms = 3 }

public enum Audience { All = 1, Attended = 2, NotAttended = 3, Category = 4 }

public enum CampaignStatus { Queued = 1, Sending = 2, Completed = 3, Failed = 4, Cancelled = 5 }

public enum RecipientStatus { Pending = 1, Sent = 2, Failed = 3, Skipped = 4 }

public abstract class Entity
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public DateTime CreatedAt { get; set; }
}

public class User : Entity
{
    public required string UserName { get; set; }
    public required string FullName { get; set; }
    public string? Email { get; set; }
    public string? Phone { get; set; }
    public required string PasswordHash { get; set; }
    public UserRole Role { get; set; }
    public bool IsActive { get; set; } = true;
    /// <summary>Şifre değişince yenilenir; eski oturumlar geçersiz olur.</summary>
    public string SecurityStamp { get; set; } = Guid.NewGuid().ToString("N");
    public int FailedLoginCount { get; set; }
    public DateTime? LockoutEnd { get; set; }
    public DateTime? LastLoginAt { get; set; }
    public bool MustChangePassword { get; set; }
}

/// <summary>Yenileme anahtarı. Ham değer yalnız istemcide (httpOnly çerez); burada SHA-256 özeti tutulur.</summary>
public class RefreshToken : Entity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }
    public required string TokenHash { get; set; }
    /// <summary>Aynı girişten türeyen anahtar zinciri; çalınmış anahtar tekrar kullanılırsa zincirin tamamı iptal edilir.</summary>
    public Guid FamilyId { get; set; }
    public DateTime ExpiresAt { get; set; }
    public DateTime? RevokedAt { get; set; }
    public Guid? ReplacedById { get; set; }
    public string? CreatedIp { get; set; }
    public string? UserAgent { get; set; }
}

public class Meeting : Entity
{
    public required string Title { get; set; }
    public string? Description { get; set; }
    public string? Venue { get; set; }
    public string? Address { get; set; }
    public DateTime StartsAt { get; set; }
    public DateTime? EndsAt { get; set; }
    /// <summary>Salonun konumu: okutmaların salondan uzaklığı bununla hesaplanır.</summary>
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    /// <summary>Bu mesafeden uzak okutmalar raporda "konum dışı" işaretlenir.</summary>
    public int GeofenceMeters { get; set; } = 300;
    public MeetingStatus Status { get; set; } = MeetingStatus.Active;
    public Guid? CreatedById { get; set; }
    public List<MeetingStaff> Staff { get; set; } = [];
}

public class MeetingStaff
{
    public Guid MeetingId { get; set; }
    public Meeting? Meeting { get; set; }
    public Guid UserId { get; set; }
    public User? User { get; set; }
    /// <summary>Görevlinin durduğu giriş noktası (ör. "Kapı 1").</summary>
    public string? Gate { get; set; }
}

public class Category : Entity
{
    public required string Name { get; set; }
    /// <summary>Yaka kartı şerit rengi (#RRGGBB).</summary>
    public string Color { get; set; } = "#1565C0";
    public int SortOrder { get; set; }
}

public class Participant : Entity
{
    public Guid MeetingId { get; set; }
    public Meeting? Meeting { get; set; }
    public required string FullName { get; set; }
    public string? Title { get; set; }
    public string? Organization { get; set; }
    public string? Email { get; set; }
    /// <summary>E.164 biçiminde, başında + olmadan (905xxxxxxxxx).</summary>
    public string? Phone { get; set; }
    public Guid? CategoryId { get; set; }
    public Category? Category { get; set; }
    /// <summary>Yaka kartındaki QR'ın içeriği: tahmin edilemez rastgele kod, kişisel bilgi içermez.</summary>
    public required string BadgeCode { get; set; }
    public string? Notes { get; set; }
    public DateTime? CheckedInAt { get; set; }
    public DateTime? BadgePrintedAt { get; set; }
    public DateTime? LastMessagedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
    /// <summary>Arama için küçük harfe çevrilmiş, Türkçe karakterleri sadeleştirilmiş metin (ad, kurum, e-posta, telefon).</summary>
    public string SearchText { get; set; } = "";

    public void RefreshSearchText() =>
        SearchText = SearchNormalizer.Normalize(string.Join(' ', FullName, Organization, Title, Email, Phone));
}

public class CheckIn : Entity
{
    public Guid MeetingId { get; set; }
    public Guid? ParticipantId { get; set; }
    public Participant? Participant { get; set; }
    public Guid UserId { get; set; }
    public User? User { get; set; }
    public CheckInResult Result { get; set; }
    public CheckInMethod Method { get; set; }
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public double? AccuracyMeters { get; set; }
    /// <summary>Okutma noktasının salon konumuna uzaklığı (metre).</summary>
    public double? DistanceMeters { get; set; }
    public DateTime? ClientTime { get; set; }
    public string? Gate { get; set; }
    /// <summary>Tanınmayan kodlar için okunan değerin ilk 64 karakteri (inceleme amaçlı).</summary>
    public string? RawCode { get; set; }
    public string? Device { get; set; }
    public string? Ip { get; set; }
}

public class MessageTemplate : Entity
{
    public required string Name { get; set; }
    public MessageChannel Channel { get; set; }
    public string? Subject { get; set; }
    /// <summary>Değişkenler: {AdSoyad} {Unvan} {Kurum} {Toplanti} {Tarih} {Saat} {Yer} {Adres}</summary>
    public required string Body { get; set; }
    /// <summary>WhatsApp: Gupshup'ta onaylı şablon kimliği (işletme başlatan mesajlar için zorunlu).</summary>
    public string? ProviderTemplateId { get; set; }
    /// <summary>WhatsApp şablon parametreleri, sırayla: ör. "AdSoyad,Toplanti,Tarih".</summary>
    public string? ProviderParams { get; set; }
    /// <summary>E-postaya kişinin QR kodunu ekle.</summary>
    public bool IncludeQr { get; set; }
    public bool IsActive { get; set; } = true;
}

public class MessageCampaign : Entity
{
    public Guid MeetingId { get; set; }
    public Meeting? Meeting { get; set; }
    public MessageChannel Channel { get; set; }
    public Guid? TemplateId { get; set; }
    public string? Subject { get; set; }
    public required string Body { get; set; }
    public string? ProviderTemplateId { get; set; }
    public string? ProviderParams { get; set; }
    public bool IncludeQr { get; set; }
    public Audience Audience { get; set; }
    public Guid? CategoryId { get; set; }
    public CampaignStatus Status { get; set; } = CampaignStatus.Queued;
    public int Total { get; set; }
    public int SentCount { get; set; }
    public int FailedCount { get; set; }
    public int SkippedCount { get; set; }
    public bool Simulated { get; set; }
    public Guid CreatedById { get; set; }
    public User? CreatedBy { get; set; }
    public DateTime? StartedAt { get; set; }
    public DateTime? CompletedAt { get; set; }
    public List<MessageRecipient> Recipients { get; set; } = [];
}

public class MessageRecipient : Entity
{
    public Guid CampaignId { get; set; }
    public MessageCampaign? Campaign { get; set; }
    public Guid ParticipantId { get; set; }
    public Participant? Participant { get; set; }
    public string? Address { get; set; }
    public RecipientStatus Status { get; set; } = RecipientStatus.Pending;
    public string? Error { get; set; }
    public string? ProviderMessageId { get; set; }
    public DateTime? SentAt { get; set; }
}

public class ImportBatch : Entity
{
    public Guid MeetingId { get; set; }
    public required string FileName { get; set; }
    public int TotalRows { get; set; }
    public int Added { get; set; }
    public int Updated { get; set; }
    public int Skipped { get; set; }
    public string? ErrorsJson { get; set; }
    public Guid CreatedById { get; set; }
    public User? CreatedBy { get; set; }
}

public class AuditLog
{
    public long Id { get; set; }
    public DateTime CreatedAt { get; set; }
    public Guid? UserId { get; set; }
    public string? UserName { get; set; }
    public required string Action { get; set; }
    public string? Entity { get; set; }
    public string? EntityId { get; set; }
    public string? Details { get; set; }
    public string? Ip { get; set; }
}

/// <summary>Panelden yönetilen entegrasyon ayarları. Gizli değerler (şifre, API anahtarı) Data Protection ile şifreli saklanır.</summary>
public class IntegrationSetting
{
    public required string Key { get; set; }
    public string? Value { get; set; }
    public bool IsSecret { get; set; }
    public DateTime UpdatedAt { get; set; }
    public Guid? UpdatedById { get; set; }
}
