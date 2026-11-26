using Microsoft.AspNetCore.DataProtection.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Toplanti.Application;
using Toplanti.Domain;

namespace Toplanti.Infrastructure.Persistence;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options), IAppDbContext, IDataProtectionKeyContext
{
    /// <summary>Paylaşılan SQL Server veritabanında diğer uygulamaların tablolarıyla karışmaması için tüm tabloların öneki.</summary>
    public const string Prefix = "toplanti_";
    public const string MigrationsTable = Prefix + "__EFMigrationsHistory";

    public DbSet<User> Users => Set<User>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<Meeting> Meetings => Set<Meeting>();
    public DbSet<MeetingStaff> MeetingStaff => Set<MeetingStaff>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Participant> Participants => Set<Participant>();
    public DbSet<CheckIn> CheckIns => Set<CheckIn>();
    public DbSet<MessageTemplate> MessageTemplates => Set<MessageTemplate>();
    public DbSet<MessageCampaign> MessageCampaigns => Set<MessageCampaign>();
    public DbSet<MessageRecipient> MessageRecipients => Set<MessageRecipient>();
    public DbSet<ImportBatch> ImportBatches => Set<ImportBatch>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<IntegrationSetting> IntegrationSettings => Set<IntegrationSetting>();
    public DbSet<DataProtectionKey> DataProtectionKeys => Set<DataProtectionKey>();

    protected override void ConfigureConventions(ModelConfigurationBuilder b)
    {
        // Tüm tarihler UTC saklanır; okunurken de UTC olarak işaretlenir (JSON'da "Z" ile gider).
        b.Properties<DateTime>().HaveConversion<UtcConverter>();
        b.Properties<DateTime?>().HaveConversion<NullableUtcConverter>();
        b.Properties<string>().HaveMaxLength(500);
    }

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<User>(e =>
        {
            e.ToTable(Prefix + "users");
            e.Property(x => x.UserName).HasMaxLength(64);
            e.HasIndex(x => x.UserName).IsUnique();
            e.Property(x => x.FullName).HasMaxLength(120);
            e.Property(x => x.Email).HasMaxLength(254);
            e.Property(x => x.Phone).HasMaxLength(20);
            e.Property(x => x.PasswordHash).HasMaxLength(200);
            e.Property(x => x.SecurityStamp).HasMaxLength(64);
            e.Property(x => x.Role).HasConversion<string>().HasMaxLength(16);
        });
        b.Entity<RefreshToken>(e =>
        {
            e.ToTable(Prefix + "refresh_tokens");
            e.Property(x => x.TokenHash).HasMaxLength(64);
            e.HasIndex(x => x.TokenHash).IsUnique();
            e.HasIndex(x => x.FamilyId);
            e.Property(x => x.CreatedIp).HasMaxLength(64);
            e.Property(x => x.UserAgent).HasMaxLength(300);
            e.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        b.Entity<Meeting>(e =>
        {
            e.ToTable(Prefix + "meetings");
            e.Property(x => x.Title).HasMaxLength(200);
            e.Property(x => x.Description).HasMaxLength(4000);
            e.Property(x => x.Venue).HasMaxLength(200);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(16);
            e.HasIndex(x => x.StartsAt);
        });
        b.Entity<MeetingStaff>(e =>
        {
            e.ToTable(Prefix + "meeting_staff");
            e.HasKey(x => new { x.MeetingId, x.UserId });
            e.Property(x => x.Gate).HasMaxLength(40);
            e.HasOne(x => x.Meeting).WithMany(m => m.Staff).HasForeignKey(x => x.MeetingId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        b.Entity<Category>(e =>
        {
            e.ToTable(Prefix + "categories");
            e.Property(x => x.Name).HasMaxLength(60);
            e.HasIndex(x => x.Name).IsUnique();
            e.Property(x => x.Color).HasMaxLength(7);
        });
        b.Entity<Participant>(e =>
        {
            e.ToTable(Prefix + "participants");
            e.Property(x => x.FullName).HasMaxLength(150);
            e.Property(x => x.Title).HasMaxLength(150);
            e.Property(x => x.Organization).HasMaxLength(200);
            e.Property(x => x.Email).HasMaxLength(254);
            e.Property(x => x.Phone).HasMaxLength(20);
            e.Property(x => x.BadgeCode).HasMaxLength(64);
            e.Property(x => x.Notes).HasMaxLength(1000);
            e.Property(x => x.SearchText).HasMaxLength(400);
            e.HasIndex(x => x.BadgeCode).IsUnique();
            e.HasIndex(x => new { x.MeetingId, x.FullName });
            e.HasIndex(x => new { x.MeetingId, x.Email });
            e.HasIndex(x => new { x.MeetingId, x.Phone });
            e.HasIndex(x => new { x.MeetingId, x.CheckedInAt });
            e.HasOne(x => x.Meeting).WithMany().HasForeignKey(x => x.MeetingId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Category).WithMany().HasForeignKey(x => x.CategoryId).OnDelete(DeleteBehavior.SetNull);
        });
        b.Entity<CheckIn>(e =>
        {
            e.ToTable(Prefix + "check_ins");
            e.Property(x => x.Result).HasConversion<string>().HasMaxLength(16);
            e.Property(x => x.Method).HasConversion<string>().HasMaxLength(10);
            e.Property(x => x.Gate).HasMaxLength(40);
            e.Property(x => x.RawCode).HasMaxLength(64);
            e.Property(x => x.Device).HasMaxLength(300);
            e.Property(x => x.Ip).HasMaxLength(64);
            e.HasIndex(x => new { x.MeetingId, x.CreatedAt });
            e.HasIndex(x => x.ParticipantId);
            e.HasOne(x => x.Participant).WithMany().HasForeignKey(x => x.ParticipantId).OnDelete(DeleteBehavior.NoAction);
            e.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.NoAction);
            e.HasOne<Meeting>().WithMany().HasForeignKey(x => x.MeetingId).OnDelete(DeleteBehavior.NoAction);
        });
        b.Entity<MessageTemplate>(e =>
        {
            e.ToTable(Prefix + "message_templates");
            e.Property(x => x.Name).HasMaxLength(120);
            e.Property(x => x.Subject).HasMaxLength(250);
            e.Property(x => x.Body).HasMaxLength(20000);
            e.Property(x => x.ProviderTemplateId).HasMaxLength(100);
            e.Property(x => x.Channel).HasConversion<string>().HasMaxLength(16);
        });
        b.Entity<MessageCampaign>(e =>
        {
            e.ToTable(Prefix + "message_campaigns");
            e.Property(x => x.Subject).HasMaxLength(250);
            e.Property(x => x.Body).HasMaxLength(20000);
            e.Property(x => x.ProviderTemplateId).HasMaxLength(100);
            e.Property(x => x.Channel).HasConversion<string>().HasMaxLength(16);
            e.Property(x => x.Audience).HasConversion<string>().HasMaxLength(16);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(16);
            e.HasIndex(x => new { x.MeetingId, x.CreatedAt });
            e.HasIndex(x => x.Status);
            e.HasOne(x => x.Meeting).WithMany().HasForeignKey(x => x.MeetingId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.CreatedBy).WithMany().HasForeignKey(x => x.CreatedById).OnDelete(DeleteBehavior.NoAction);
        });
        b.Entity<MessageRecipient>(e =>
        {
            e.ToTable(Prefix + "message_recipients");
            e.Property(x => x.Address).HasMaxLength(254);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(16);
            e.Property(x => x.ProviderMessageId).HasMaxLength(120);
            e.HasIndex(x => new { x.CampaignId, x.Status });
            e.HasOne(x => x.Campaign).WithMany(c => c.Recipients).HasForeignKey(x => x.CampaignId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Participant).WithMany().HasForeignKey(x => x.ParticipantId).OnDelete(DeleteBehavior.NoAction);
        });
        b.Entity<ImportBatch>(e =>
        {
            e.ToTable(Prefix + "import_batches");
            e.Property(x => x.FileName).HasMaxLength(200);
            e.Property(x => x.ErrorsJson).HasMaxLength(100000);
            e.HasOne(x => x.CreatedBy).WithMany().HasForeignKey(x => x.CreatedById).OnDelete(DeleteBehavior.NoAction);
            e.HasOne<Meeting>().WithMany().HasForeignKey(x => x.MeetingId).OnDelete(DeleteBehavior.Cascade);
        });
        b.Entity<AuditLog>(e =>
        {
            e.ToTable(Prefix + "audit_logs");
            e.Property(x => x.Action).HasMaxLength(64);
            e.Property(x => x.UserName).HasMaxLength(64);
            e.Property(x => x.Entity).HasMaxLength(64);
            e.Property(x => x.EntityId).HasMaxLength(64);
            e.Property(x => x.Details).HasMaxLength(2000);
            e.Property(x => x.Ip).HasMaxLength(64);
            e.HasIndex(x => x.CreatedAt);
        });
        b.Entity<IntegrationSetting>(e =>
        {
            e.ToTable(Prefix + "integration_settings");
            e.HasKey(x => x.Key);
            e.Property(x => x.Key).HasMaxLength(64);
            e.Property(x => x.Value).HasMaxLength(4000);
        });
        b.Entity<DataProtectionKey>(e =>
        {
            e.ToTable(Prefix + "data_protection_keys");
            e.Property(x => x.FriendlyName).HasMaxLength(200);
            e.Property(x => x.Xml).HasMaxLength(10000);
        });
    }

    private class UtcConverter() : Microsoft.EntityFrameworkCore.Storage.ValueConversion.ValueConverter<DateTime, DateTime>(
        v => v.Kind == DateTimeKind.Utc ? v : v.ToUniversalTime(), v => DateTime.SpecifyKind(v, DateTimeKind.Utc));

    private class NullableUtcConverter() : Microsoft.EntityFrameworkCore.Storage.ValueConversion.ValueConverter<DateTime?, DateTime?>(
        v => v == null ? v : v.Value.Kind == DateTimeKind.Utc ? v : v.Value.ToUniversalTime(),
        v => v == null ? v : DateTime.SpecifyKind(v.Value, DateTimeKind.Utc));
}
