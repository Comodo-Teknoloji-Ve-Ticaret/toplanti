using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Toplanti.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Initial : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "toplanti_audit_logs",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    UserName = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    Action = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Entity = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    EntityId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    Details = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                    Ip = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_toplanti_audit_logs", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "toplanti_categories",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                    Color = table.Column<string>(type: "nvarchar(7)", maxLength: 7, nullable: false),
                    SortOrder = table.Column<int>(type: "int", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_toplanti_categories", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "toplanti_data_protection_keys",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    FriendlyName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    Xml = table.Column<string>(type: "nvarchar(max)", maxLength: 10000, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_toplanti_data_protection_keys", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "toplanti_integration_settings",
                columns: table => new
                {
                    Key = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Value = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                    IsSecret = table.Column<bool>(type: "bit", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedById = table.Column<Guid>(type: "uniqueidentifier", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_toplanti_integration_settings", x => x.Key);
                });

            migrationBuilder.CreateTable(
                name: "toplanti_meetings",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true),
                    Venue = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    Address = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    StartsAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    EndsAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    Latitude = table.Column<double>(type: "float", nullable: true),
                    Longitude = table.Column<double>(type: "float", nullable: true),
                    GeofenceMeters = table.Column<int>(type: "int", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    CreatedById = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_toplanti_meetings", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "toplanti_message_templates",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    Channel = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    Subject = table.Column<string>(type: "nvarchar(250)", maxLength: 250, nullable: true),
                    Body = table.Column<string>(type: "nvarchar(max)", maxLength: 20000, nullable: false),
                    ProviderTemplateId = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    ProviderParams = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    IncludeQr = table.Column<bool>(type: "bit", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_toplanti_message_templates", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "toplanti_users",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserName = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    FullName = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    Email = table.Column<string>(type: "nvarchar(254)", maxLength: 254, nullable: true),
                    Phone = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true),
                    PasswordHash = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Role = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    SecurityStamp = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    FailedLoginCount = table.Column<int>(type: "int", nullable: false),
                    LockoutEnd = table.Column<DateTime>(type: "datetime2", nullable: true),
                    LastLoginAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    MustChangePassword = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_toplanti_users", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "toplanti_participants",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    MeetingId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    FullName = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    Title = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: true),
                    Organization = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    Email = table.Column<string>(type: "nvarchar(254)", maxLength: 254, nullable: true),
                    Phone = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true),
                    CategoryId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    BadgeCode = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Notes = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    CheckedInAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    BadgePrintedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    LastMessagedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    SearchText = table.Column<string>(type: "nvarchar(400)", maxLength: 400, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_toplanti_participants", x => x.Id);
                    table.ForeignKey(
                        name: "FK_toplanti_participants_toplanti_categories_CategoryId",
                        column: x => x.CategoryId,
                        principalTable: "toplanti_categories",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_toplanti_participants_toplanti_meetings_MeetingId",
                        column: x => x.MeetingId,
                        principalTable: "toplanti_meetings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "toplanti_import_batches",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    MeetingId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    FileName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    TotalRows = table.Column<int>(type: "int", nullable: false),
                    Added = table.Column<int>(type: "int", nullable: false),
                    Updated = table.Column<int>(type: "int", nullable: false),
                    Skipped = table.Column<int>(type: "int", nullable: false),
                    ErrorsJson = table.Column<string>(type: "nvarchar(max)", maxLength: 100000, nullable: true),
                    CreatedById = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_toplanti_import_batches", x => x.Id);
                    table.ForeignKey(
                        name: "FK_toplanti_import_batches_toplanti_meetings_MeetingId",
                        column: x => x.MeetingId,
                        principalTable: "toplanti_meetings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_toplanti_import_batches_toplanti_users_CreatedById",
                        column: x => x.CreatedById,
                        principalTable: "toplanti_users",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "toplanti_meeting_staff",
                columns: table => new
                {
                    MeetingId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Gate = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_toplanti_meeting_staff", x => new { x.MeetingId, x.UserId });
                    table.ForeignKey(
                        name: "FK_toplanti_meeting_staff_toplanti_meetings_MeetingId",
                        column: x => x.MeetingId,
                        principalTable: "toplanti_meetings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_toplanti_meeting_staff_toplanti_users_UserId",
                        column: x => x.UserId,
                        principalTable: "toplanti_users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "toplanti_message_campaigns",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    MeetingId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Channel = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    TemplateId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Subject = table.Column<string>(type: "nvarchar(250)", maxLength: 250, nullable: true),
                    Body = table.Column<string>(type: "nvarchar(max)", maxLength: 20000, nullable: false),
                    ProviderTemplateId = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    ProviderParams = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    IncludeQr = table.Column<bool>(type: "bit", nullable: false),
                    Audience = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    CategoryId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Status = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    Total = table.Column<int>(type: "int", nullable: false),
                    SentCount = table.Column<int>(type: "int", nullable: false),
                    FailedCount = table.Column<int>(type: "int", nullable: false),
                    SkippedCount = table.Column<int>(type: "int", nullable: false),
                    Simulated = table.Column<bool>(type: "bit", nullable: false),
                    CreatedById = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    StartedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CompletedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_toplanti_message_campaigns", x => x.Id);
                    table.ForeignKey(
                        name: "FK_toplanti_message_campaigns_toplanti_meetings_MeetingId",
                        column: x => x.MeetingId,
                        principalTable: "toplanti_meetings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_toplanti_message_campaigns_toplanti_users_CreatedById",
                        column: x => x.CreatedById,
                        principalTable: "toplanti_users",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "toplanti_refresh_tokens",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TokenHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    FamilyId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ExpiresAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    RevokedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    ReplacedById = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    CreatedIp = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    UserAgent = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_toplanti_refresh_tokens", x => x.Id);
                    table.ForeignKey(
                        name: "FK_toplanti_refresh_tokens_toplanti_users_UserId",
                        column: x => x.UserId,
                        principalTable: "toplanti_users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "toplanti_check_ins",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    MeetingId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ParticipantId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Result = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    Method = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    Latitude = table.Column<double>(type: "float", nullable: true),
                    Longitude = table.Column<double>(type: "float", nullable: true),
                    AccuracyMeters = table.Column<double>(type: "float", nullable: true),
                    DistanceMeters = table.Column<double>(type: "float", nullable: true),
                    ClientTime = table.Column<DateTime>(type: "datetime2", nullable: true),
                    Gate = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    RawCode = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    Device = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                    Ip = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_toplanti_check_ins", x => x.Id);
                    table.ForeignKey(
                        name: "FK_toplanti_check_ins_toplanti_meetings_MeetingId",
                        column: x => x.MeetingId,
                        principalTable: "toplanti_meetings",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_toplanti_check_ins_toplanti_participants_ParticipantId",
                        column: x => x.ParticipantId,
                        principalTable: "toplanti_participants",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_toplanti_check_ins_toplanti_users_UserId",
                        column: x => x.UserId,
                        principalTable: "toplanti_users",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "toplanti_message_recipients",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CampaignId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ParticipantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Address = table.Column<string>(type: "nvarchar(254)", maxLength: 254, nullable: true),
                    Status = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    Error = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    ProviderMessageId = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                    SentAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_toplanti_message_recipients", x => x.Id);
                    table.ForeignKey(
                        name: "FK_toplanti_message_recipients_toplanti_message_campaigns_CampaignId",
                        column: x => x.CampaignId,
                        principalTable: "toplanti_message_campaigns",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_toplanti_message_recipients_toplanti_participants_ParticipantId",
                        column: x => x.ParticipantId,
                        principalTable: "toplanti_participants",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_audit_logs_CreatedAt",
                table: "toplanti_audit_logs",
                column: "CreatedAt");

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_categories_Name",
                table: "toplanti_categories",
                column: "Name",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_check_ins_MeetingId_CreatedAt",
                table: "toplanti_check_ins",
                columns: new[] { "MeetingId", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_check_ins_ParticipantId",
                table: "toplanti_check_ins",
                column: "ParticipantId");

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_check_ins_UserId",
                table: "toplanti_check_ins",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_import_batches_CreatedById",
                table: "toplanti_import_batches",
                column: "CreatedById");

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_import_batches_MeetingId",
                table: "toplanti_import_batches",
                column: "MeetingId");

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_meeting_staff_UserId",
                table: "toplanti_meeting_staff",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_meetings_StartsAt",
                table: "toplanti_meetings",
                column: "StartsAt");

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_message_campaigns_CreatedById",
                table: "toplanti_message_campaigns",
                column: "CreatedById");

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_message_campaigns_MeetingId_CreatedAt",
                table: "toplanti_message_campaigns",
                columns: new[] { "MeetingId", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_message_campaigns_Status",
                table: "toplanti_message_campaigns",
                column: "Status");

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_message_recipients_CampaignId_Status",
                table: "toplanti_message_recipients",
                columns: new[] { "CampaignId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_message_recipients_ParticipantId",
                table: "toplanti_message_recipients",
                column: "ParticipantId");

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_participants_BadgeCode",
                table: "toplanti_participants",
                column: "BadgeCode",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_participants_CategoryId",
                table: "toplanti_participants",
                column: "CategoryId");

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_participants_MeetingId_CheckedInAt",
                table: "toplanti_participants",
                columns: new[] { "MeetingId", "CheckedInAt" });

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_participants_MeetingId_Email",
                table: "toplanti_participants",
                columns: new[] { "MeetingId", "Email" });

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_participants_MeetingId_FullName",
                table: "toplanti_participants",
                columns: new[] { "MeetingId", "FullName" });

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_participants_MeetingId_Phone",
                table: "toplanti_participants",
                columns: new[] { "MeetingId", "Phone" });

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_refresh_tokens_FamilyId",
                table: "toplanti_refresh_tokens",
                column: "FamilyId");

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_refresh_tokens_TokenHash",
                table: "toplanti_refresh_tokens",
                column: "TokenHash",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_refresh_tokens_UserId",
                table: "toplanti_refresh_tokens",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_toplanti_users_UserName",
                table: "toplanti_users",
                column: "UserName",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "toplanti_audit_logs");

            migrationBuilder.DropTable(
                name: "toplanti_check_ins");

            migrationBuilder.DropTable(
                name: "toplanti_data_protection_keys");

            migrationBuilder.DropTable(
                name: "toplanti_import_batches");

            migrationBuilder.DropTable(
                name: "toplanti_integration_settings");

            migrationBuilder.DropTable(
                name: "toplanti_meeting_staff");

            migrationBuilder.DropTable(
                name: "toplanti_message_recipients");

            migrationBuilder.DropTable(
                name: "toplanti_message_templates");

            migrationBuilder.DropTable(
                name: "toplanti_refresh_tokens");

            migrationBuilder.DropTable(
                name: "toplanti_message_campaigns");

            migrationBuilder.DropTable(
                name: "toplanti_participants");

            migrationBuilder.DropTable(
                name: "toplanti_users");

            migrationBuilder.DropTable(
                name: "toplanti_categories");

            migrationBuilder.DropTable(
                name: "toplanti_meetings");
        }
    }
}
