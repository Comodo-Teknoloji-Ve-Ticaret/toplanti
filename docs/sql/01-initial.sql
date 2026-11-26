IF OBJECT_ID(N'[toplanti___EFMigrationsHistory]') IS NULL
BEGIN
    CREATE TABLE [toplanti___EFMigrationsHistory] (
        [MigrationId] nvarchar(150) NOT NULL,
        [ProductVersion] nvarchar(32) NOT NULL,
        CONSTRAINT [PK_toplanti___EFMigrationsHistory] PRIMARY KEY ([MigrationId])
    );
END;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE TABLE [toplanti_audit_logs] (
        [Id] bigint NOT NULL IDENTITY,
        [CreatedAt] datetime2 NOT NULL,
        [UserId] uniqueidentifier NULL,
        [UserName] nvarchar(64) NULL,
        [Action] nvarchar(64) NOT NULL,
        [Entity] nvarchar(64) NULL,
        [EntityId] nvarchar(64) NULL,
        [Details] nvarchar(2000) NULL,
        [Ip] nvarchar(64) NULL,
        CONSTRAINT [PK_toplanti_audit_logs] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE TABLE [toplanti_categories] (
        [Id] uniqueidentifier NOT NULL,
        [Name] nvarchar(60) NOT NULL,
        [Color] nvarchar(7) NOT NULL,
        [SortOrder] int NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_toplanti_categories] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE TABLE [toplanti_data_protection_keys] (
        [Id] int NOT NULL IDENTITY,
        [FriendlyName] nvarchar(200) NULL,
        [Xml] nvarchar(max) NULL,
        CONSTRAINT [PK_toplanti_data_protection_keys] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE TABLE [toplanti_integration_settings] (
        [Key] nvarchar(64) NOT NULL,
        [Value] nvarchar(4000) NULL,
        [IsSecret] bit NOT NULL,
        [UpdatedAt] datetime2 NOT NULL,
        [UpdatedById] uniqueidentifier NULL,
        CONSTRAINT [PK_toplanti_integration_settings] PRIMARY KEY ([Key])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE TABLE [toplanti_meetings] (
        [Id] uniqueidentifier NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [Description] nvarchar(4000) NULL,
        [Venue] nvarchar(200) NULL,
        [Address] nvarchar(500) NULL,
        [StartsAt] datetime2 NOT NULL,
        [EndsAt] datetime2 NULL,
        [Latitude] float NULL,
        [Longitude] float NULL,
        [GeofenceMeters] int NOT NULL,
        [Status] nvarchar(16) NOT NULL,
        [CreatedById] uniqueidentifier NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_toplanti_meetings] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE TABLE [toplanti_message_templates] (
        [Id] uniqueidentifier NOT NULL,
        [Name] nvarchar(120) NOT NULL,
        [Channel] nvarchar(16) NOT NULL,
        [Subject] nvarchar(250) NULL,
        [Body] nvarchar(max) NOT NULL,
        [ProviderTemplateId] nvarchar(100) NULL,
        [ProviderParams] nvarchar(500) NULL,
        [IncludeQr] bit NOT NULL,
        [IsActive] bit NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_toplanti_message_templates] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE TABLE [toplanti_users] (
        [Id] uniqueidentifier NOT NULL,
        [UserName] nvarchar(64) NOT NULL,
        [FullName] nvarchar(120) NOT NULL,
        [Email] nvarchar(254) NULL,
        [Phone] nvarchar(20) NULL,
        [PasswordHash] nvarchar(200) NOT NULL,
        [Role] nvarchar(16) NOT NULL,
        [IsActive] bit NOT NULL,
        [SecurityStamp] nvarchar(64) NOT NULL,
        [FailedLoginCount] int NOT NULL,
        [LockoutEnd] datetime2 NULL,
        [LastLoginAt] datetime2 NULL,
        [MustChangePassword] bit NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_toplanti_users] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE TABLE [toplanti_participants] (
        [Id] uniqueidentifier NOT NULL,
        [MeetingId] uniqueidentifier NOT NULL,
        [FullName] nvarchar(150) NOT NULL,
        [Title] nvarchar(150) NULL,
        [Organization] nvarchar(200) NULL,
        [Email] nvarchar(254) NULL,
        [Phone] nvarchar(20) NULL,
        [CategoryId] uniqueidentifier NULL,
        [BadgeCode] nvarchar(64) NOT NULL,
        [Notes] nvarchar(1000) NULL,
        [CheckedInAt] datetime2 NULL,
        [BadgePrintedAt] datetime2 NULL,
        [LastMessagedAt] datetime2 NULL,
        [UpdatedAt] datetime2 NULL,
        [SearchText] nvarchar(400) NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_toplanti_participants] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_toplanti_participants_toplanti_categories_CategoryId] FOREIGN KEY ([CategoryId]) REFERENCES [toplanti_categories] ([Id]) ON DELETE SET NULL,
        CONSTRAINT [FK_toplanti_participants_toplanti_meetings_MeetingId] FOREIGN KEY ([MeetingId]) REFERENCES [toplanti_meetings] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE TABLE [toplanti_import_batches] (
        [Id] uniqueidentifier NOT NULL,
        [MeetingId] uniqueidentifier NOT NULL,
        [FileName] nvarchar(200) NOT NULL,
        [TotalRows] int NOT NULL,
        [Added] int NOT NULL,
        [Updated] int NOT NULL,
        [Skipped] int NOT NULL,
        [ErrorsJson] nvarchar(max) NULL,
        [CreatedById] uniqueidentifier NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_toplanti_import_batches] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_toplanti_import_batches_toplanti_meetings_MeetingId] FOREIGN KEY ([MeetingId]) REFERENCES [toplanti_meetings] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_toplanti_import_batches_toplanti_users_CreatedById] FOREIGN KEY ([CreatedById]) REFERENCES [toplanti_users] ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE TABLE [toplanti_meeting_staff] (
        [MeetingId] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [Gate] nvarchar(40) NULL,
        CONSTRAINT [PK_toplanti_meeting_staff] PRIMARY KEY ([MeetingId], [UserId]),
        CONSTRAINT [FK_toplanti_meeting_staff_toplanti_meetings_MeetingId] FOREIGN KEY ([MeetingId]) REFERENCES [toplanti_meetings] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_toplanti_meeting_staff_toplanti_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [toplanti_users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE TABLE [toplanti_message_campaigns] (
        [Id] uniqueidentifier NOT NULL,
        [MeetingId] uniqueidentifier NOT NULL,
        [Channel] nvarchar(16) NOT NULL,
        [TemplateId] uniqueidentifier NULL,
        [Subject] nvarchar(250) NULL,
        [Body] nvarchar(max) NOT NULL,
        [ProviderTemplateId] nvarchar(100) NULL,
        [ProviderParams] nvarchar(500) NULL,
        [IncludeQr] bit NOT NULL,
        [Audience] nvarchar(16) NOT NULL,
        [CategoryId] uniqueidentifier NULL,
        [Status] nvarchar(16) NOT NULL,
        [Total] int NOT NULL,
        [SentCount] int NOT NULL,
        [FailedCount] int NOT NULL,
        [SkippedCount] int NOT NULL,
        [Simulated] bit NOT NULL,
        [CreatedById] uniqueidentifier NOT NULL,
        [StartedAt] datetime2 NULL,
        [CompletedAt] datetime2 NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_toplanti_message_campaigns] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_toplanti_message_campaigns_toplanti_meetings_MeetingId] FOREIGN KEY ([MeetingId]) REFERENCES [toplanti_meetings] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_toplanti_message_campaigns_toplanti_users_CreatedById] FOREIGN KEY ([CreatedById]) REFERENCES [toplanti_users] ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE TABLE [toplanti_refresh_tokens] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [TokenHash] nvarchar(64) NOT NULL,
        [FamilyId] uniqueidentifier NOT NULL,
        [ExpiresAt] datetime2 NOT NULL,
        [RevokedAt] datetime2 NULL,
        [ReplacedById] uniqueidentifier NULL,
        [CreatedIp] nvarchar(64) NULL,
        [UserAgent] nvarchar(300) NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_toplanti_refresh_tokens] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_toplanti_refresh_tokens_toplanti_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [toplanti_users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE TABLE [toplanti_check_ins] (
        [Id] uniqueidentifier NOT NULL,
        [MeetingId] uniqueidentifier NOT NULL,
        [ParticipantId] uniqueidentifier NULL,
        [UserId] uniqueidentifier NOT NULL,
        [Result] nvarchar(16) NOT NULL,
        [Method] nvarchar(10) NOT NULL,
        [Latitude] float NULL,
        [Longitude] float NULL,
        [AccuracyMeters] float NULL,
        [DistanceMeters] float NULL,
        [ClientTime] datetime2 NULL,
        [Gate] nvarchar(40) NULL,
        [RawCode] nvarchar(64) NULL,
        [Device] nvarchar(300) NULL,
        [Ip] nvarchar(64) NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_toplanti_check_ins] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_toplanti_check_ins_toplanti_meetings_MeetingId] FOREIGN KEY ([MeetingId]) REFERENCES [toplanti_meetings] ([Id]),
        CONSTRAINT [FK_toplanti_check_ins_toplanti_participants_ParticipantId] FOREIGN KEY ([ParticipantId]) REFERENCES [toplanti_participants] ([Id]),
        CONSTRAINT [FK_toplanti_check_ins_toplanti_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [toplanti_users] ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE TABLE [toplanti_message_recipients] (
        [Id] uniqueidentifier NOT NULL,
        [CampaignId] uniqueidentifier NOT NULL,
        [ParticipantId] uniqueidentifier NOT NULL,
        [Address] nvarchar(254) NULL,
        [Status] nvarchar(16) NOT NULL,
        [Error] nvarchar(500) NULL,
        [ProviderMessageId] nvarchar(120) NULL,
        [SentAt] datetime2 NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_toplanti_message_recipients] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_toplanti_message_recipients_toplanti_message_campaigns_CampaignId] FOREIGN KEY ([CampaignId]) REFERENCES [toplanti_message_campaigns] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_toplanti_message_recipients_toplanti_participants_ParticipantId] FOREIGN KEY ([ParticipantId]) REFERENCES [toplanti_participants] ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE INDEX [IX_toplanti_audit_logs_CreatedAt] ON [toplanti_audit_logs] ([CreatedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE UNIQUE INDEX [IX_toplanti_categories_Name] ON [toplanti_categories] ([Name]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE INDEX [IX_toplanti_check_ins_MeetingId_CreatedAt] ON [toplanti_check_ins] ([MeetingId], [CreatedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE INDEX [IX_toplanti_check_ins_ParticipantId] ON [toplanti_check_ins] ([ParticipantId]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE INDEX [IX_toplanti_check_ins_UserId] ON [toplanti_check_ins] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE INDEX [IX_toplanti_import_batches_CreatedById] ON [toplanti_import_batches] ([CreatedById]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE INDEX [IX_toplanti_import_batches_MeetingId] ON [toplanti_import_batches] ([MeetingId]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE INDEX [IX_toplanti_meeting_staff_UserId] ON [toplanti_meeting_staff] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE INDEX [IX_toplanti_meetings_StartsAt] ON [toplanti_meetings] ([StartsAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE INDEX [IX_toplanti_message_campaigns_CreatedById] ON [toplanti_message_campaigns] ([CreatedById]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE INDEX [IX_toplanti_message_campaigns_MeetingId_CreatedAt] ON [toplanti_message_campaigns] ([MeetingId], [CreatedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE INDEX [IX_toplanti_message_campaigns_Status] ON [toplanti_message_campaigns] ([Status]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE INDEX [IX_toplanti_message_recipients_CampaignId_Status] ON [toplanti_message_recipients] ([CampaignId], [Status]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE INDEX [IX_toplanti_message_recipients_ParticipantId] ON [toplanti_message_recipients] ([ParticipantId]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE UNIQUE INDEX [IX_toplanti_participants_BadgeCode] ON [toplanti_participants] ([BadgeCode]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE INDEX [IX_toplanti_participants_CategoryId] ON [toplanti_participants] ([CategoryId]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE INDEX [IX_toplanti_participants_MeetingId_CheckedInAt] ON [toplanti_participants] ([MeetingId], [CheckedInAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE INDEX [IX_toplanti_participants_MeetingId_Email] ON [toplanti_participants] ([MeetingId], [Email]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE INDEX [IX_toplanti_participants_MeetingId_FullName] ON [toplanti_participants] ([MeetingId], [FullName]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE INDEX [IX_toplanti_participants_MeetingId_Phone] ON [toplanti_participants] ([MeetingId], [Phone]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE INDEX [IX_toplanti_refresh_tokens_FamilyId] ON [toplanti_refresh_tokens] ([FamilyId]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE UNIQUE INDEX [IX_toplanti_refresh_tokens_TokenHash] ON [toplanti_refresh_tokens] ([TokenHash]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE INDEX [IX_toplanti_refresh_tokens_UserId] ON [toplanti_refresh_tokens] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    CREATE UNIQUE INDEX [IX_toplanti_users_UserName] ON [toplanti_users] ([UserName]);
END;

IF NOT EXISTS (
    SELECT * FROM [toplanti___EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126132719_Initial'
)
BEGIN
    INSERT INTO [toplanti___EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261126132719_Initial', N'10.0.14');
END;

COMMIT;
GO

