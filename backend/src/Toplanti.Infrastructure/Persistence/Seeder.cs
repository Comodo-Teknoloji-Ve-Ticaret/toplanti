using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Toplanti.Application;
using Toplanti.Domain;

namespace Toplanti.Infrastructure.Persistence;

public class Seeder(AppDbContext db, IPasswordHasher hasher, IConfiguration config, TimeProvider time, ILogger<Seeder> log)
{
    public async Task RunAsync(CancellationToken ct)
    {
        var now = time.GetUtcNow().UtcDateTime;
        // İlk yönetici: yalnız hiç kullanıcı yoksa ve şifre ayarlanmışsa oluşturulur.
        if (!await db.Users.AnyAsync(ct) && config["Seed:AdminPassword"] is { Length: > 0 } pw)
        {
            PasswordPolicy.Validate(pw);
            db.Users.Add(new User
            {
                UserName = (config["Seed:AdminUser"] ?? "admin").ToLowerInvariant(), FullName = config["Seed:AdminName"] ?? "Sistem Yöneticisi",
                PasswordHash = hasher.Hash(pw), Role = UserRole.Admin, CreatedAt = now,
                MustChangePassword = !config.GetValue("Seed:Demo", false),
            });
            await db.SaveChangesAsync(ct);
            log.LogInformation("İlk yönetici hesabı oluşturuldu.");
        }

        if (!await db.Categories.AnyAsync(ct))
        {
            string[][] cats = [["VIP", "#C62828"], ["Konuşmacı", "#6A1B9A"], ["Katılımcı", "#1565C0"], ["Basın", "#EF6C00"], ["Organizasyon", "#2E7D32"]];
            for (var i = 0; i < cats.Length; i++) db.Categories.Add(new Category { Name = cats[i][0], Color = cats[i][1], SortOrder = i + 1, CreatedAt = now });
            await db.SaveChangesAsync(ct);
        }

        if (!await db.MessageTemplates.AnyAsync(ct))
        {
            db.MessageTemplates.AddRange(
                new MessageTemplate
                {
                    Name = "Davetiye (QR kodlu)", Channel = MessageChannel.Email, Subject = "Davetlisiniz: {Toplanti}", IncludeQr = true, CreatedAt = now,
                    Body = "Sayın {AdSoyad},\n\n{Tarih} günü saat {Saat}'te {Yer} adresinde gerçekleşecek \"{Toplanti}\" toplantımıza davetlisiniz.\n\nAdres: {Adres}\n\nGirişte aşağıdaki QR kodu veya size verilecek yaka kartını okutmanız yeterlidir.\n\nSaygılarımızla",
                },
                new MessageTemplate
                {
                    Name = "Hatırlatma", Channel = MessageChannel.WhatsApp, CreatedAt = now, ProviderTemplateId = null, ProviderParams = "AdSoyad,Toplanti,Tarih,Saat,Yer",
                    Body = "Merhaba {AdSoyad}, {Toplanti} toplantısı {Tarih} saat {Saat}'te {Yer}'de başlıyor. Görüşmek üzere!",
                },
                new MessageTemplate
                {
                    Name = "Hatırlatma SMS", Channel = MessageChannel.Sms, CreatedAt = now,
                    Body = "Sayin {AdSoyad}, {Toplanti} {Tarih} {Saat} - {Yer}. Giriste yaka kartinizi okutunuz.",
                },
                new MessageTemplate
                {
                    Name = "Katılım teşekkürü", Channel = MessageChannel.Email, Subject = "Katılımınız için teşekkürler", CreatedAt = now,
                    Body = "Sayın {AdSoyad},\n\n\"{Toplanti}\" toplantımıza katıldığınız için teşekkür ederiz.\n\nSaygılarımızla",
                });
            await db.SaveChangesAsync(ct);
        }

        if (config.GetValue("Seed:Demo", false) && !await db.Meetings.AnyAsync(ct)) await DemoAsync(now, ct);
    }

    /// <summary>Yerel deneme için örnek toplantı, görevliler, katılımcılar ve okutmalar.</summary>
    private async Task DemoAsync(DateTime now, CancellationToken ct)
    {
        var demoPw = config["Seed:DemoStaffPassword"] ?? "Gorevli2026!";
        var staff = new[]
        {
            new User { UserName = "gorevli1", FullName = "Ali Kapı", PasswordHash = hasher.Hash(demoPw), Role = UserRole.Staff, CreatedAt = now },
            new User { UserName = "gorevli2", FullName = "Elif Giriş", PasswordHash = hasher.Hash(demoPw), Role = UserRole.Staff, CreatedAt = now },
            new User { UserName = "izleyici", FullName = "Rapor İzleyici", PasswordHash = hasher.Hash(demoPw), Role = UserRole.Viewer, CreatedAt = now },
        };
        db.Users.AddRange(staff);
        var start = now.Date.AddHours(7); // bugün 10:00 (TR)
        var meeting = new Meeting
        {
            Title = "2026 Yıl Sonu Bayi Toplantısı", Description = "Bölge bayileriyle yıllık değerlendirme ve 2027 hedefleri.",
            Venue = "Denizli Kongre Merkezi - Salon A", Address = "Sırakapılar, Denizli", StartsAt = start, EndsAt = start.AddHours(6),
            Latitude = 37.7765, Longitude = 29.0864, GeofenceMeters = 300, CreatedAt = now, Status = MeetingStatus.Active,
        };
        db.Meetings.Add(meeting);
        meeting.Staff.Add(new MeetingStaff { UserId = staff[0].Id, Gate = "Kapı 1" });
        meeting.Staff.Add(new MeetingStaff { UserId = staff[1].Id, Gate = "Kapı 2" });

        var cats = await db.Categories.OrderBy(c => c.SortOrder).ToListAsync(ct);
        string[] first = ["Ayşe", "Mehmet", "Zeynep", "Mustafa", "Fatma", "Ahmet", "Elif", "Hüseyin", "Emine", "Murat", "Selin", "Burak", "Merve", "Emre", "Derya", "Can", "Gizem", "Oğuz", "Büşra", "Kerem"];
        string[] last = ["Yılmaz", "Kaya", "Demir", "Şahin", "Çelik", "Yıldız", "Aydın", "Öztürk", "Arslan", "Doğan", "Kılıç", "Aslan", "Koç", "Kurt", "Özdemir"];
        string[] orgs = ["Ege Ticaret", "Pamukkale Tekstil", "Denizli Yapı", "Anadolu Gıda", "Lider Otomotiv", "Merkez Bayi", "Kuzey Lojistik", "Güney Enerji"];
        string[] titles = ["Genel Müdür", "Bayi Sahibi", "Satış Müdürü", "Bölge Sorumlusu", "Pazarlama Uzmanı", "Finans Müdürü"];
        var rnd = new Random(42);
        var participants = new List<Participant>();
        for (var i = 0; i < 64; i++)
        {
            var name = $"{first[i % first.Length]} {last[(i * 7) % last.Length]}";
            var cat = i < 6 ? cats[0] : i < 10 ? cats[1] : i < 56 ? cats[2] : i < 61 ? cats[3] : cats[4];
            var p = new Participant
            {
                MeetingId = meeting.Id, FullName = name, Title = titles[i % titles.Length], Organization = orgs[i % orgs.Length],
                Email = $"katilimci{i + 1}@ornek.com.tr", Phone = $"90532{1000000 + i * 7919 % 8999999:0000000}", CategoryId = cat.Id,
                BadgeCode = BadgeCodes.New(), CreatedAt = now,
            };
            p.RefreshSearchText();
            participants.Add(p);
        }
        db.Participants.AddRange(participants);

        // 41 kişi giriş yapmış: saat 09:30-10:45 arası, iki kapıdan, salon çevresinde konumlarla
        foreach (var (p, i) in participants.Take(41).Select((p, i) => (p, i)))
        {
            var t = start.AddMinutes(-30 + i * 1.8 + rnd.NextDouble());
            p.CheckedInAt = t;
            var gate = i % 2;
            db.CheckIns.Add(new CheckIn
            {
                MeetingId = meeting.Id, ParticipantId = p.Id, UserId = staff[gate].Id, Result = CheckInResult.Accepted, Method = i % 13 == 5 ? CheckInMethod.Manual : CheckInMethod.Qr,
                Latitude = 37.7765 + (gate == 0 ? 0.0002 : -0.00015) + rnd.NextDouble() * 0.0001, Longitude = 29.0864 + (gate == 0 ? 0.0001 : -0.0002) + rnd.NextDouble() * 0.0001,
                AccuracyMeters = 8 + rnd.Next(20), DistanceMeters = 15 + rnd.Next(25), Gate = gate == 0 ? "Kapı 1" : "Kapı 2", CreatedAt = t, ClientTime = t,
            });
        }
        db.CheckIns.Add(new CheckIn { MeetingId = meeting.Id, ParticipantId = participants[3].Id, UserId = staff[1].Id, Result = CheckInResult.Duplicate, Method = CheckInMethod.Qr, Gate = "Kapı 2", CreatedAt = start.AddMinutes(20), Latitude = 37.7764, Longitude = 29.0862, DistanceMeters = 22 });
        db.CheckIns.Add(new CheckIn { MeetingId = meeting.Id, UserId = staff[0].Id, Result = CheckInResult.Unknown, Method = CheckInMethod.Qr, Gate = "Kapı 1", RawCode = "HTTPS://ORNEK.COM/ESKI-KART", CreatedAt = start.AddMinutes(25), Latitude = 37.7767, Longitude = 29.0865, DistanceMeters = 18 });
        await db.SaveChangesAsync(ct);
        log.LogInformation("Demo verisi yüklendi.");
    }
}
