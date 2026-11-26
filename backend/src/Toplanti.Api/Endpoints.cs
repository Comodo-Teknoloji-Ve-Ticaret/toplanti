using Toplanti.Application;

namespace Toplanti.Api;

public static class Endpoints
{
    private const string Xlsx = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

    public static void MapApi(this WebApplication app)
    {
        var api = app.MapGroup("/api");
        api.MapGet("/health", () => Results.Ok(new { status = "ok" })).AllowAnonymous();
        api.MapFallback(() => Results.Problem(title: "Uç nokta bulunamadı.", statusCode: 404)).AllowAnonymous();

        // ---------- Kimlik ----------
        var auth = api.MapGroup("/auth");
        auth.MapPost("/login", async (LoginRequest req, AuthService s, HttpContext http, CancellationToken ct) =>
        {
            var r = await s.LoginAsync(req, ct);
            RefreshCookie.Set(http, r.RefreshToken, r.RefreshExpiresAt);
            return Results.Ok(new { r.AccessToken, r.ExpiresAt, r.User });
        }).AllowAnonymous().RequireRateLimiting("auth");

        auth.MapPost("/refresh", async (AuthService s, HttpContext http, CancellationToken ct) =>
        {
            RefreshCookie.RequireCsrfHeader(http);
            try
            {
                var r = await s.RefreshAsync(http.Request.Cookies[RefreshCookie.Name], ct);
                RefreshCookie.Set(http, r.RefreshToken, r.RefreshExpiresAt);
                return Results.Ok(new { r.AccessToken, r.ExpiresAt, r.User });
            }
            catch (UnauthorizedException)
            {
                RefreshCookie.Clear(http);
                throw;
            }
        }).AllowAnonymous().RequireRateLimiting("auth");

        auth.MapPost("/logout", async (AuthService s, HttpContext http, CancellationToken ct) =>
        {
            RefreshCookie.RequireCsrfHeader(http);
            await s.LogoutAsync(http.Request.Cookies[RefreshCookie.Name], ct);
            RefreshCookie.Clear(http);
            return Results.NoContent();
        }).AllowAnonymous();

        auth.MapGet("/me", (AuthService s, CancellationToken ct) => s.MeAsync(ct)).RequireAuthorization(Policies.Read);
        auth.MapPost("/change-password", async (ChangePasswordRequest req, AuthService s, HttpContext http, CancellationToken ct) =>
        {
            await s.ChangePasswordAsync(req, ct);
            RefreshCookie.Clear(http);
            return Results.NoContent();
        }).RequireAuthorization(Policies.Read).RequireRateLimiting("auth");

        // ---------- Kullanıcılar (yönetici) ----------
        var users = api.MapGroup("/users").RequireAuthorization(Policies.Admin);
        users.MapGet("/", (UserService s, CancellationToken ct) => s.ListAsync(ct));
        users.MapPost("/", (CreateUserRequest req, UserService s, CancellationToken ct) => s.CreateAsync(req, ct));
        users.MapPut("/{id:guid}", (Guid id, UpdateUserRequest req, UserService s, CancellationToken ct) => s.UpdateAsync(id, req, ct));
        users.MapPost("/{id:guid}/reset-password", async (Guid id, ResetPasswordRequest req, UserService s, CancellationToken ct) =>
        { await s.ResetPasswordAsync(id, req, ct); return Results.NoContent(); });
        users.MapPost("/{id:guid}/unlock", async (Guid id, UserService s, CancellationToken ct) => { await s.UnlockAsync(id, ct); return Results.NoContent(); });

        // ---------- Kategoriler ----------
        var cats = api.MapGroup("/categories");
        cats.MapGet("/", (CategoryService s, CancellationToken ct) => s.ListAsync(ct)).RequireAuthorization(Policies.Read);
        cats.MapPost("/", (SaveCategoryRequest req, CategoryService s, CancellationToken ct) => s.SaveAsync(null, req, ct)).RequireAuthorization(Policies.Admin);
        cats.MapPut("/{id:guid}", (Guid id, SaveCategoryRequest req, CategoryService s, CancellationToken ct) => s.SaveAsync(id, req, ct)).RequireAuthorization(Policies.Admin);
        cats.MapDelete("/{id:guid}", async (Guid id, CategoryService s, CancellationToken ct) => { await s.DeleteAsync(id, ct); return Results.NoContent(); })
            .RequireAuthorization(Policies.Admin);

        // ---------- Toplantılar ----------
        var meetings = api.MapGroup("/meetings");
        meetings.MapGet("/", (MeetingService s, CancellationToken ct) => s.ListAsync(ct)).RequireAuthorization(Policies.Read);
        meetings.MapGet("/{id:guid}", (Guid id, MeetingService s, CancellationToken ct) => s.GetAsync(id, ct)).RequireAuthorization(Policies.Read);
        meetings.MapPost("/", (SaveMeetingRequest req, MeetingService s, CancellationToken ct) => s.SaveAsync(null, req, ct)).RequireAuthorization(Policies.Admin);
        meetings.MapPut("/{id:guid}", (Guid id, SaveMeetingRequest req, MeetingService s, CancellationToken ct) => s.SaveAsync(id, req, ct)).RequireAuthorization(Policies.Admin);
        meetings.MapDelete("/{id:guid}", async (Guid id, MeetingService s, CancellationToken ct) => { await s.DeleteAsync(id, ct); return Results.NoContent(); })
            .RequireAuthorization(Policies.Admin);
        meetings.MapGet("/{id:guid}/staff", (Guid id, MeetingService s, CancellationToken ct) => s.StaffAsync(id, ct)).RequireAuthorization(Policies.Read);
        meetings.MapPut("/{id:guid}/staff", (Guid id, List<StaffAssignment> req, MeetingService s, CancellationToken ct) => s.SetStaffAsync(id, req, ct))
            .RequireAuthorization(Policies.Admin);

        // ---------- Katılımcılar ----------
        var people = meetings.MapGroup("/{meetingId:guid}/participants");
        people.MapGet("/", (Guid meetingId, [AsParameters] ParticipantQuery q, ParticipantService s, CancellationToken ct) => s.ListAsync(meetingId, q, ct))
            .RequireAuthorization(Policies.Read);
        people.MapPost("/", (Guid meetingId, SaveParticipantRequest req, ParticipantService s, CancellationToken ct) => s.SaveAsync(meetingId, null, req, ct))
            .RequireAuthorization(Policies.Admin);
        people.MapPut("/{id:guid}", (Guid meetingId, Guid id, SaveParticipantRequest req, ParticipantService s, CancellationToken ct) => s.SaveAsync(meetingId, id, req, ct))
            .RequireAuthorization(Policies.Admin);
        people.MapPost("/delete", async (Guid meetingId, IdsRequest req, ParticipantService s, CancellationToken ct) =>
            Results.Ok(new { deleted = await s.DeleteAsync(meetingId, req.Ids, ct) })).RequireAuthorization(Policies.Admin);
        people.MapPost("/{id:guid}/regenerate-code", (Guid meetingId, Guid id, ParticipantService s, CancellationToken ct) => s.RegenerateCodeAsync(meetingId, id, ct))
            .RequireAuthorization(Policies.Admin);
        people.MapPost("/badges", (Guid meetingId, IdsRequest req, ParticipantService s, CancellationToken ct) => s.BadgesAsync(meetingId, req.Ids, ct))
            .RequireAuthorization(Policies.Admin);
        people.MapPost("/badges/printed", async (Guid meetingId, IdsRequest req, ParticipantService s, CancellationToken ct) =>
            Results.Ok(new { updated = await s.MarkPrintedAsync(meetingId, req.Ids, ct) })).RequireAuthorization(Policies.Admin);
        people.MapGet("/desk", (Guid meetingId, string? q, ParticipantService s, CancellationToken ct) => s.DeskSearchAsync(meetingId, q, ct))
            .RequireAuthorization(Policies.Scan);

        // ---------- Excel aktarımı ----------
        api.MapGet("/import/template", (IExcelService excel) => Results.File(excel.ParticipantTemplate(), Xlsx, "Katilimci_Sablonu.xlsx"))
            .RequireAuthorization(Policies.Admin);
        meetings.MapPost("/{meetingId:guid}/import", async (Guid meetingId, IFormFile file, bool? dryRun, bool? updateExisting, ImportService s, CancellationToken ct) =>
        {
            if (file.Length == 0 || file.Length > 10 * 1024 * 1024) throw new BadRequestException("Dosya boş veya 10 MB'tan büyük.");
            if (!file.FileName.EndsWith(".xlsx", StringComparison.OrdinalIgnoreCase)) throw new BadRequestException("Yalnız .xlsx (Excel) dosyası yüklenebilir.");
            await using var stream = file.OpenReadStream();
            using var ms = new MemoryStream();
            await stream.CopyToAsync(ms, ct);
            ms.Position = 0;
            // Dosya imzası: .xlsx bir ZIP arşividir ("PK").
            if (ms.Length < 4 || ms.GetBuffer()[0] != 'P' || ms.GetBuffer()[1] != 'K') throw new BadRequestException("Dosya geçerli bir Excel dosyası değil.");
            return await s.ImportAsync(meetingId, ms, file.FileName, dryRun ?? true, updateExisting ?? false, ct);
        }).RequireAuthorization(Policies.Admin).DisableAntiforgery();
        meetings.MapGet("/{meetingId:guid}/imports", (Guid meetingId, ImportService s, CancellationToken ct) => s.HistoryAsync(meetingId, ct))
            .RequireAuthorization(Policies.Admin);

        // ---------- Okutma ----------
        meetings.MapPost("/{meetingId:guid}/scan", (Guid meetingId, ScanRequest req, CheckInService s, CancellationToken ct) => s.ScanAsync(meetingId, req, ct))
            .RequireAuthorization(Policies.Scan).RequireRateLimiting("scan");
        meetings.MapPost("/{meetingId:guid}/checkin-manual", (Guid meetingId, ManualCheckInRequest req, CheckInService s, CancellationToken ct) => s.ManualAsync(meetingId, req, ct))
            .RequireAuthorization(Policies.Scan).RequireRateLimiting("scan");
        meetings.MapGet("/{meetingId:guid}/checkins", (Guid meetingId, string? result, int? page, int? pageSize, CheckInService s, CancellationToken ct) =>
            s.ListAsync(meetingId, result, page, pageSize, ct)).RequireAuthorization(Policies.Read);
        meetings.MapDelete("/{meetingId:guid}/checkins/{id:guid}", async (Guid meetingId, Guid id, CheckInService s, CancellationToken ct) =>
        { await s.UndoAsync(meetingId, id, ct); return Results.NoContent(); }).RequireAuthorization(Policies.Admin);

        // ---------- Rapor ----------
        meetings.MapGet("/{meetingId:guid}/report", (Guid meetingId, ReportService s, CancellationToken ct) => s.SummaryAsync(meetingId, ct)).RequireAuthorization(Policies.Read);
        meetings.MapGet("/{meetingId:guid}/report/export", async (Guid meetingId, ReportService s, CancellationToken ct) =>
        {
            var (file, name) = await s.ExportAsync(meetingId, ct);
            return Results.File(file, Xlsx, name);
        }).RequireAuthorization(Policies.Read);

        // ---------- Mesaj şablonları ve toplu gönderim ----------
        var templates = api.MapGroup("/templates").RequireAuthorization(Policies.Admin);
        templates.MapGet("/", (TemplateService s, CancellationToken ct) => s.ListAsync(ct));
        templates.MapPost("/", (SaveTemplateRequest req, TemplateService s, CancellationToken ct) => s.SaveAsync(null, req, ct));
        templates.MapPut("/{id:guid}", (Guid id, SaveTemplateRequest req, TemplateService s, CancellationToken ct) => s.SaveAsync(id, req, ct));
        templates.MapDelete("/{id:guid}", async (Guid id, TemplateService s, CancellationToken ct) => { await s.DeleteAsync(id, ct); return Results.NoContent(); });

        var campaigns = meetings.MapGroup("/{meetingId:guid}/campaigns").RequireAuthorization(Policies.Admin);
        campaigns.MapGet("/", (Guid meetingId, CampaignService s, CancellationToken ct) => s.ListAsync(meetingId, ct));
        campaigns.MapPost("/preview", (Guid meetingId, AudienceRequest req, CampaignService s, CancellationToken ct) => s.PreviewAsync(meetingId, req, ct));
        campaigns.MapPost("/", (Guid meetingId, CreateCampaignRequest req, CampaignService s, CancellationToken ct) => s.CreateAsync(meetingId, req, ct));
        campaigns.MapGet("/{id:guid}", (Guid meetingId, Guid id, CampaignService s, CancellationToken ct) => s.GetAsync(meetingId, id, ct));
        campaigns.MapGet("/{id:guid}/recipients", (Guid meetingId, Guid id, string? status, int? page, int? pageSize, CampaignService s, CancellationToken ct) =>
            s.RecipientsAsync(meetingId, id, status, page, pageSize, ct));
        campaigns.MapPost("/{id:guid}/cancel", async (Guid meetingId, Guid id, CampaignService s, CancellationToken ct) => { await s.CancelAsync(meetingId, id, ct); return Results.NoContent(); });
        campaigns.MapPost("/{id:guid}/retry", (Guid meetingId, Guid id, CampaignService s, CancellationToken ct) => s.RetryFailedAsync(meetingId, id, ct));

        // ---------- Entegrasyon ayarları ve işlem kayıtları ----------
        var settings = api.MapGroup("/settings").RequireAuthorization(Policies.Admin);
        settings.MapGet("/", (ISettingsStore s, CancellationToken ct) => s.ListAsync(ct));
        settings.MapPut("/", async (SaveSettingsRequest req, ISettingsStore s, AccessGuard guard, Toplanti.Infrastructure.Persistence.AppDbContext db, CancellationToken ct) =>
        {
            await s.SaveAsync(req.Values, guard.UserId, ct);
            guard.Audit("settings.updated", "IntegrationSetting", null, string.Join(", ", req.Values.Keys));
            await db.SaveChangesAsync(ct);
            return await s.ListAsync(ct);
        });
        settings.MapPost("/test", (TestMessageRequest req, CampaignService s, CancellationToken ct) => s.TestAsync(req, ct));
        api.MapGet("/settings/status", (CampaignService s, CancellationToken ct) => s.StatusAsync(ct)).RequireAuthorization(Policies.Read);

        api.MapGet("/audit", (string? q, int? page, int? pageSize, AuditService s, CancellationToken ct) => s.ListAsync(q, page, pageSize, ct))
            .RequireAuthorization(Policies.Admin);
    }
}
