# Toplantı Takip

Toplantı / etkinlik katılımcı yönetimi: Excel'den davetli listesi, QR kodlu yaka kartı baskısı, salon girişinde telefonla
konumlu okutma, canlı katılım raporu ve e-posta / WhatsApp (Gupshup) / SMS ile toplu bilgilendirme.

**Canlı demo:** https://comodo-teknoloji-ve-ticaret.github.io/toplanti/ — tarayıcıda çalışan sürüm (veriler o cihazda saklanır, mesajlar gönderilmez;
kamera ile QR okutma ve konum gerçekten çalışır). Gerçek kullanım için API'li sunucu kurulumu gerekir (aşağıda).

## Neler yapar

| Alan | Özellik |
|---|---|
| Katılımcı | Excel (.xlsx) içe aktarım: önizleme, hatalı satır raporu, tekrar eden kişi kontrolü, "kayıtlıysa güncelle". Elle ekleme/düzenleme, kategori (VIP, Konuşmacı…), arama/filtre. |
| Yaka kartı | 3 boyut (A6, 90×120, kartvizit), kategori renkli şerit, kişiye özel QR. Toplu / filtreli / seçili baskı, "basıldı" işareti. Kayıp kart için kod yenileme (eski kart geçersiz olur). |
| Okutma | Telefon kamerası (arka kamera, fener), el tipi barkod okuyucu, kartını unutan için isimle giriş. Her okutmada saat, görevli, kapı, GPS konumu ve salona uzaklık kaydı. Kabul / tekrar / geçersiz / başka toplantı ayrımı; sesli ve titreşimli geri bildirim. İnternet koparsa okutmalar kuyruğa alınır. |
| Rapor | Canlı (5 sn): davetli, gelen, gelmeyen, oran; 15 dk'lık giriş yoğunluğu; kategori bazında katılım; okutma haritası (salon çevresi); görevli/kapı performansı; Excel raporu (Özet + Katılımcılar + Okutmalar). |
| Mesaj | Şablonlar ({AdSoyad}, {Toplanti}, {Tarih}…), hedef kitle (hepsi / gelenler / gelmeyenler / kategori / seçili kişiler), QR ekli e-posta davetiyesi, Gupshup WhatsApp (Meta onaylı şablon), Netgsm / İleti Merkezi SMS. Arka planda gönderim, ilerleme, hata detayı, tekrar dene, iptal. Sağlayıcı bağlı değilse simülasyon. |
| Yönetim | Kullanıcılar ve roller, kategoriler, entegrasyon ayarları (panelden), işlem kayıtları. |

## Mimari

```
backend/   .NET 10 — Clean Architecture
  Toplanti.Domain          Varlıklar ve kurallar (telefon normalleştirme, mesafe, QR kodu, şablon metni)
  Toplanti.Application     Kullanım senaryoları (servisler), DTO'lar, arayüzler
  Toplanti.Infrastructure  EF Core (SQL Server / yerelde SQLite), JWT, Excel (ClosedXML), QR (QRCoder),
                           SMTP (MailKit), Gupshup, Netgsm, İleti Merkezi, arka plan gönderim kuyruğu
  Toplanti.Api             Minimal API uç noktaları, yetki politikaları, hız sınırı, güvenlik başlıkları
  tests/Toplanti.Tests     Uçtan uca API testleri (gerçek uygulama + geçici veritabanı)
frontend/  React 19 + TypeScript + Vite + Material UI (MUI X DataGrid, Charts) + Leaflet + qr-scanner
```

### Tablolar (hepsi `toplanti_` önekli — paylaşılan veritabanında diğer uygulamalarla karışmaz)

`users`, `refresh_tokens`, `meetings`, `meeting_staff`, `categories`, `participants`, `check_ins`,
`message_templates`, `message_campaigns`, `message_recipients`, `import_batches`, `audit_logs`,
`integration_settings`, `data_protection_keys`

## Güvenlik

- **Roller:** Yönetici (her şey) · Görevli (yalnız atandığı toplantıda okutma; iletişim bilgilerini göremez) · İzleyici (rapor, salt okunur).
- **Oturum:** 15 dk'lık JWT (yalnız bellekte) + 7 günlük yenileme anahtarı (httpOnly, Secure, SameSite=Strict çerez, veritabanında SHA-256 özeti).
  Her yenilemede anahtar döner; eski anahtar tekrar kullanılırsa tüm oturum zinciri iptal edilir.
- Her istekte hesap aktifliği ve güvenlik damgası kontrol edilir: şifre/rol değişince veya hesap pasife alınınca açık oturumlar **anında** düşer.
- Şifreler PBKDF2 (ASP.NET Identity v3); en az 10 karakter, harf+rakam; ilk girişte değiştirme zorunlu.
- 5 hatalı girişte 15 dk kilit; giriş uç noktasında IP başına hız sınırı; kullanıcı adı tahminine karşı sabit süreli yanıt.
- CSRF: çerezli uç noktalar özel başlık ister. CSP, HSTS, X-Frame-Options, Permissions-Policy (kamera/konum yalnız bu site).
- QR içinde kişisel bilgi yok: 100+ bit rastgele kod. Aynı kart iki kapıda aynı anda okutulsa da yalnız bir kez kabul edilir (atomik güncelleme).
- Entegrasyon şifreleri/API anahtarları veritabanında AES ile şifreli (Data Protection), ekrana asla geri gönderilmez.
- Tüm kritik işlemler `audit_logs` tablosunda (kim, ne, ne zaman, IP).
- Excel yüklemede boyut (10 MB), uzantı ve dosya imzası kontrolü.

## Yerelde çalıştırma

```bash
# API (SQLite + demo verisi, http://localhost:5050)
cd backend/src/Toplanti.Api && ASPNETCORE_ENVIRONMENT=Development dotnet run --urls http://localhost:5050

# Ön yüz (http://localhost:5180, /api isteklerini 5050'ye yönlendirir)
cd frontend && npm install && npm run dev

# Telefondan denemek için (aynı Wi-Fi, HTTPS — kamera ve konum için şart):
cd frontend && npm run dev:telefon   # ekrandaki https://192.168.x.x:5180 adresini telefonda açın
```

Demo hesapları **yalnız geliştirme ortamında** oluşur (`appsettings.Development.json`):
`admin` / `Admin2026!guvenli` · `gorevli1`, `gorevli2`, `izleyici` / `Gorevli2026!`

Testler: `cd backend && dotnet test`

Demo derlemesi (GitHub Pages, API'siz): `cd frontend && npm run build:demo` — `main`'e her gönderimde `.github/workflows/pages.yml` otomatik yayınlar.

## Yayına alma (Plesk / IIS + SQL Server)

1. Plesk'te alt alan adı açın (ör. `toplanti.alanadi.com`) ve **SSL sertifikası** kurun — kamera ve konum yalnız HTTPS'te çalışır.
2. Veritabanı: uygulama ilk açılışta migration'ı kendisi uygular (`Database:Migrate=true`).
   Elle kurmak isterseniz `docs/sql/01-initial.sql` (idempotent) betiğini çalıştırın.
3. API: `dotnet publish backend/src/Toplanti.Api -c Release -r win-x86 --self-contained false -o publish/api`
   → sunucuda sitenin `/api` klasörüne yükleyin, IIS'te **uygulama** olarak işaretleyin.
   `deploy/api.web.config.ornek` dosyasını `web.config` olarak kopyalayıp gerçek bağlantı dizesi, `Jwt__Key` (≥48 karakter rastgele)
   ve ilk yönetici şifresini **yalnız sunucuda** girin.
4. Ön yüz: `cd frontend && npm run build` → `dist/` içeriğini site köküne, `deploy/site.web.config` dosyasını `web.config` olarak yükleyin.
5. Panelde **Entegrasyonlar** sayfasından SMTP, Gupshup ve SMS bilgilerini girip "Test" ile doğrulayın.

## Entegrasyon notları

- **Gupshup WhatsApp:** İşletmenin başlattığı toplu mesajlar Meta onaylı şablon ister. Gupshup panelinde şablonu onaylatın,
  şablon kimliğini ve parametre sırasını (ör. `AdSoyad,Toplanti,Tarih`) Mesaj Şablonları'na girin. Şablonsuz metin yalnız son 24 saatte size yazmış kişilere ulaşır.
- **SMS:** Netgsm (REST v2) ve İleti Merkezi desteklenir; mesaj başlığı sağlayıcıda onaylı olmalı. Gönderimler "bilgilendirme" (İYS dışı) olarak işaretlenir —
  ticari içerik gönderilecekse sağlayıcıyla İYS ayarını teyit edin.
- **E-posta:** Kurumsal SMTP (587 STARTTLS / 465 SSL). Davetiye şablonu kişinin QR kodunu e-postaya gömülü görsel olarak ekler.
