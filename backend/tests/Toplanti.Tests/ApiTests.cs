using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using ClosedXML.Excel;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Toplanti.Tests;

/// <summary>Her test sınıfı kendi geçici SQLite veritabanıyla gerçek API'yi ayağa kaldırır (demo verisiyle).</summary>
public sealed class ApiFactory : WebApplicationFactory<Program>
{
    private readonly string _db = Path.Combine(Path.GetTempPath(), $"toplanti-test-{Guid.NewGuid():N}.db");

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.UseSetting("ConnectionStrings:Db", $"Data Source={_db}");
        builder.UseSetting("RateLimit:AuthPerMinute", "1000");
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        foreach (var f in new[] { _db, _db + "-wal", _db + "-shm" }) try { File.Delete(f); } catch { /* yok say */ }
    }
}

public class ApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };
    private const string AdminPw = "Admin2026!guvenli";
    private const string StaffPw = "Gorevli2026!";

    private HttpClient Client() => factory.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = true, BaseAddress = new Uri("https://localhost") });

    private async Task<HttpClient> LoginAsync(string user, string pw)
    {
        var c = Client();
        var res = await c.PostAsJsonAsync("/api/auth/login", new { userName = user, password = pw });
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var body = await res.Content.ReadFromJsonAsync<JsonObject>();
        c.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", body!["accessToken"]!.GetValue<string>());
        c.DefaultRequestHeaders.Add("X-Requested-With", "toplanti");
        return c;
    }

    private static async Task<string> MeetingIdAsync(HttpClient c) =>
        (await c.GetFromJsonAsync<JsonArray>("/api/meetings"))![0]!["id"]!.GetValue<string>();

    private static async Task<string> FreeBadgeAsync(HttpClient admin, string meetingId) =>
        (await admin.GetFromJsonAsync<JsonObject>($"/api/meetings/{meetingId}/participants?status=gelmedi&pageSize=1"))!["items"]![0]!["badgeCode"]!.GetValue<string>();

    [Fact]
    public async Task Unauthenticated_requests_are_rejected()
    {
        var c = Client();
        Assert.Equal(HttpStatusCode.Unauthorized, (await c.GetAsync("/api/meetings")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await c.GetAsync("/api/users")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync("/api/health")).StatusCode);
    }

    [Fact]
    public async Task Security_headers_are_set()
    {
        var res = await Client().GetAsync("/api/health");
        Assert.Equal("DENY", res.Headers.GetValues("X-Frame-Options").Single());
        Assert.Contains("frame-ancestors 'none'", res.Headers.GetValues("Content-Security-Policy").Single());
        Assert.False(res.Headers.Contains("Server"));
    }

    [Fact]
    public async Task Staff_cannot_manage_users_or_read_contacts_but_can_scan()
    {
        var staff = await LoginAsync("gorevli1", StaffPw);
        var mid = await MeetingIdAsync(staff);
        Assert.Equal(HttpStatusCode.Forbidden, (await staff.GetAsync("/api/users")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await staff.GetAsync("/api/settings")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await staff.GetAsync($"/api/meetings/{mid}/participants")).StatusCode);
        var desk = await staff.GetFromJsonAsync<JsonArray>($"/api/meetings/{mid}/participants/desk?q=ay");
        Assert.NotEmpty(desk!);
        Assert.Null(desk![0]!["email"]); // isimle aramada iletişim bilgisi yok

        var viewer = await LoginAsync("izleyici", StaffPw);
        var scan = await viewer.PostAsJsonAsync($"/api/meetings/{mid}/scan", new { code = "X" });
        Assert.Equal(HttpStatusCode.Forbidden, scan.StatusCode);
    }

    [Fact]
    public async Task Scan_accepts_once_then_reports_duplicate_and_unknown()
    {
        var admin = await LoginAsync("admin", AdminPw);
        var mid = await MeetingIdAsync(admin);
        var code = await FreeBadgeAsync(admin, mid);
        var staff = await LoginAsync("gorevli2", StaffPw);

        var first = await (await staff.PostAsJsonAsync($"/api/meetings/{mid}/scan", new { code, latitude = 37.7766, longitude = 29.0865, accuracy = 10 })).Content.ReadFromJsonAsync<JsonObject>();
        Assert.Equal("Accepted", first!["result"]!.GetValue<string>());
        Assert.True(first["distanceMeters"]!.GetValue<double>() < 50);

        var second = await (await staff.PostAsJsonAsync($"/api/meetings/{mid}/scan", new { code })).Content.ReadFromJsonAsync<JsonObject>();
        Assert.Equal("Duplicate", second!["result"]!.GetValue<string>());

        var unknown = await (await staff.PostAsJsonAsync($"/api/meetings/{mid}/scan", new { code = "TPL1-YOK" })).Content.ReadFromJsonAsync<JsonObject>();
        Assert.Equal("Unknown", unknown!["result"]!.GetValue<string>());

        var far = await (await staff.PostAsJsonAsync($"/api/meetings/{mid}/scan", new { code = await FreeBadgeAsync(admin, mid), latitude = 37.80, longitude = 29.0865 })).Content.ReadFromJsonAsync<JsonObject>();
        Assert.True(far!["outsideGeofence"]!.GetValue<bool>());
    }

    [Fact]
    public async Task Simultaneous_scans_of_same_card_accept_exactly_once()
    {
        var admin = await LoginAsync("admin", AdminPw);
        var mid = await MeetingIdAsync(admin);
        var code = await FreeBadgeAsync(admin, mid);
        var a = await LoginAsync("gorevli1", StaffPw);
        var b = await LoginAsync("gorevli2", StaffPw);
        var results = await Task.WhenAll(Enumerable.Range(0, 6).Select(async i =>
            (await (await (i % 2 == 0 ? a : b).PostAsJsonAsync($"/api/meetings/{mid}/scan", new { code })).Content.ReadFromJsonAsync<JsonObject>())!["result"]!.GetValue<string>()));
        Assert.Equal(1, results.Count(r => r == "Accepted"));
        Assert.Equal(5, results.Count(r => r == "Duplicate"));
    }

    [Fact]
    public async Task Refresh_token_rotates_and_reuse_revokes_family()
    {
        var c = Client();
        c.DefaultRequestHeaders.Add("X-Requested-With", "toplanti");
        var login = await c.PostAsJsonAsync("/api/auth/login", new { userName = "admin", password = AdminPw });
        var cookie = login.Headers.GetValues("Set-Cookie").Single(h => h.StartsWith("tt_rt="));
        Assert.Contains("httponly", cookie, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("samesite=strict", cookie, StringComparison.OrdinalIgnoreCase);
        var oldToken = cookie.Split(';')[0]["tt_rt=".Length..];

        Assert.Equal(HttpStatusCode.OK, (await c.PostAsync("/api/auth/refresh", null)).StatusCode); // döndürüldü

        var thief = Client();
        thief.DefaultRequestHeaders.Add("X-Requested-With", "toplanti");
        thief.DefaultRequestHeaders.Add("Cookie", $"tt_rt={oldToken}");
        Assert.Equal(HttpStatusCode.Unauthorized, (await thief.PostAsync("/api/auth/refresh", null)).StatusCode);
        // Eski anahtar tekrar kullanıldığı için meşru oturum da iptal edildi.
        Assert.Equal(HttpStatusCode.Unauthorized, (await c.PostAsync("/api/auth/refresh", null)).StatusCode);
    }

    [Fact]
    public async Task Refresh_requires_csrf_header()
    {
        var c = Client();
        await c.PostAsJsonAsync("/api/auth/login", new { userName = "admin", password = AdminPw });
        Assert.Equal(HttpStatusCode.Forbidden, (await c.PostAsync("/api/auth/refresh", null)).StatusCode);
    }

    [Fact]
    public async Task Account_locks_after_five_failed_logins()
    {
        var admin = await LoginAsync("admin", AdminPw);
        var create = await admin.PostAsJsonAsync("/api/users", new { userName = "kilit.test", fullName = "Kilit Test", role = "Staff", password = "IlkSifre12345" });
        create.EnsureSuccessStatusCode();
        var c = Client();
        for (var i = 0; i < 5; i++)
            Assert.Equal(HttpStatusCode.Unauthorized, (await c.PostAsJsonAsync("/api/auth/login", new { userName = "kilit.test", password = "yanlis" + i })).StatusCode);
        var res = await c.PostAsJsonAsync("/api/auth/login", new { userName = "kilit.test", password = "IlkSifre12345" });
        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
        Assert.Contains("kilitli", (await res.Content.ReadFromJsonAsync<JsonObject>())!["title"]!.GetValue<string>());
    }

    [Fact]
    public async Task Deactivated_user_token_stops_working_immediately()
    {
        var admin = await LoginAsync("admin", AdminPw);
        var created = await (await admin.PostAsJsonAsync("/api/users", new { userName = "gecici", fullName = "Geçici", role = "Viewer", password = "IlkSifre12345" })).Content.ReadFromJsonAsync<JsonObject>();
        var viewer = await LoginAsync("gecici", "IlkSifre12345");
        Assert.Equal(HttpStatusCode.OK, (await viewer.GetAsync("/api/meetings")).StatusCode);
        var id = created!["id"]!.GetValue<string>();
        (await admin.PutAsJsonAsync($"/api/users/{id}", new { fullName = "Geçici", role = "Viewer", isActive = false })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Unauthorized, (await viewer.GetAsync("/api/meetings")).StatusCode);
    }

    [Fact]
    public async Task Excel_import_previews_then_adds_and_skips_duplicates()
    {
        var admin = await LoginAsync("admin", AdminPw);
        var mid = await MeetingIdAsync(admin);
        using var wb = new XLWorkbook();
        var ws = wb.AddWorksheet("Liste");
        ws.Cell(1, 1).Value = "Adı"; ws.Cell(1, 2).Value = "Soyadı"; ws.Cell(1, 3).Value = "E-Posta"; ws.Cell(1, 4).Value = "GSM"; ws.Cell(1, 5).Value = "Grup";
        ws.Cell(2, 1).Value = "Deniz"; ws.Cell(2, 2).Value = "Ak"; ws.Cell(2, 3).Value = "deniz@test.com"; ws.Cell(2, 4).Value = "0533 000 11 22"; ws.Cell(2, 5).Value = "Yeni Grup";
        ws.Cell(3, 1).Value = "Tekrar"; ws.Cell(3, 2).Value = "Kişi"; ws.Cell(3, 3).Value = "deniz@test.com";
        ws.Cell(4, 1).Value = "Bozuk"; ws.Cell(4, 3).Value = "bozuk-eposta";
        using var ms = new MemoryStream();
        wb.SaveAs(ms);

        async Task<JsonObject> Post(bool dry)
        {
            using var form = new MultipartFormDataContent { { new ByteArrayContent(ms.ToArray()), "file", "liste.xlsx" } };
            var res = await admin.PostAsync($"/api/meetings/{mid}/import?dryRun={dry}", form);
            res.EnsureSuccessStatusCode();
            return (await res.Content.ReadFromJsonAsync<JsonObject>())!;
        }
        var preview = await Post(true);
        Assert.Equal(1, preview["added"]!.GetValue<int>());
        Assert.Equal(2, preview["skipped"]!.GetValue<int>());
        var done = await Post(false);
        Assert.Equal(1, done["added"]!.GetValue<int>());
        var again = await Post(false);
        Assert.Equal(0, again["added"]!.GetValue<int>()); // aynı kişi ikinci kez eklenmez

        var found = await admin.GetFromJsonAsync<JsonObject>($"/api/meetings/{mid}/participants?search=deniz ak");
        Assert.Equal("905330001122", found!["items"]![0]!["phone"]!.GetValue<string>());
    }

    [Fact]
    public async Task Import_rejects_non_excel_files()
    {
        var admin = await LoginAsync("admin", AdminPw);
        var mid = await MeetingIdAsync(admin);
        using var form = new MultipartFormDataContent { { new ByteArrayContent("<script>alert(1)</script>"u8.ToArray()), "file", "liste.xlsx" } };
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsync($"/api/meetings/{mid}/import?dryRun=true", form)).StatusCode);
    }

    [Fact]
    public async Task Secret_settings_are_encrypted_and_never_returned()
    {
        var admin = await LoginAsync("admin", AdminPw);
        (await admin.PutAsJsonAsync("/api/settings", new { values = new Dictionary<string, string> { ["gupshup.apiKey"] = "cok-gizli-anahtar", ["gupshup.source"] = "905000000000" } })).EnsureSuccessStatusCode();
        var text = await admin.GetStringAsync("/api/settings");
        Assert.DoesNotContain("cok-gizli-anahtar", text);
        var list = JsonSerializer.Deserialize<JsonArray>(text, Json)!;
        var key = list.Single(x => x!["key"]!.GetValue<string>() == "gupshup.apiKey")!;
        Assert.True(key["hasValue"]!.GetValue<bool>());
        Assert.Null(key["value"]);
    }

    [Fact]
    public async Task Campaign_runs_in_simulation_when_provider_missing()
    {
        var admin = await LoginAsync("admin", AdminPw);
        var mid = await MeetingIdAsync(admin);
        var created = await (await admin.PostAsJsonAsync($"/api/meetings/{mid}/campaigns", new { channel = "Sms", audience = "Attended", body = "Sayın {AdSoyad}, hoş geldiniz." })).Content.ReadFromJsonAsync<JsonObject>();
        var id = created!["id"]!.GetValue<string>();
        JsonObject? c = null;
        for (var i = 0; i < 50; i++)
        {
            c = await admin.GetFromJsonAsync<JsonObject>($"/api/meetings/{mid}/campaigns/{id}");
            if (c!["status"]!.GetValue<string>() == "Completed") break;
            await Task.Delay(200);
        }
        Assert.Equal("Completed", c!["status"]!.GetValue<string>());
        Assert.True(c["simulated"]!.GetValue<bool>());
        Assert.Equal(c["total"]!.GetValue<int>(), c["sentCount"]!.GetValue<int>() + c["skippedCount"]!.GetValue<int>());
    }
}
