using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Toplanti.Application;
using Toplanti.Domain;
using Toplanti.Infrastructure.Persistence;

namespace Toplanti.Infrastructure.Messaging;

/// <summary>Entegrasyon ayarları veritabanında; şifre/API anahtarı gibi gizli değerler Data Protection (AES-256) ile şifreli tutulur.</summary>
public class SettingsStore(AppDbContext db, IDataProtectionProvider dp, TimeProvider time) : ISettingsStore
{
    private readonly IDataProtector _protector = dp.CreateProtector("Toplanti.IntegrationSettings.v1");

    public async Task<IntegrationConfig> LoadAsync(CancellationToken ct)
    {
        var rows = await db.IntegrationSettings.AsNoTracking().ToDictionaryAsync(s => s.Key, ct);
        string? V(string key)
        {
            if (rows.TryGetValue(key, out var row) && !string.IsNullOrEmpty(row.Value))
                return row.IsSecret ? Unprotect(row.Value) : row.Value;
            return SettingKeys.Find(key)?.Default;
        }
        return new IntegrationConfig(
            new SmtpConfig(V("smtp.host"), int.TryParse(V("smtp.port"), out var port) ? port : 587, V("smtp.user"), V("smtp.password"),
                V("smtp.fromEmail"), V("smtp.fromName"), V("smtp.security") ?? "StartTls"),
            new GupshupConfig(V("gupshup.apiKey"), V("gupshup.source"), V("gupshup.appName"), V("gupshup.apiUrl") ?? "https://api.gupshup.io/wa/api/v1"),
            new SmsConfig(V("sms.provider") ?? "None", V("sms.user"), V("sms.password"), V("sms.header"), V("sms.apiKey"), V("sms.apiSecret")));
    }

    public async Task<IReadOnlyList<SettingDto>> ListAsync(CancellationToken ct)
    {
        var rows = await db.IntegrationSettings.AsNoTracking().ToDictionaryAsync(s => s.Key, ct);
        return SettingKeys.All.Select(d =>
        {
            rows.TryGetValue(d.Key, out var row);
            var has = !string.IsNullOrEmpty(row?.Value);
            // Gizli değerler hiçbir zaman istemciye gönderilmez; yalnız "kayıtlı" bilgisi döner.
            return new SettingDto(d.Key, d.Group, d.Label, d.IsSecret, d.IsSecret ? null : (has ? row!.Value : d.Default), has, d.Hint, row?.UpdatedAt);
        }).ToList();
    }

    public async Task SaveAsync(IReadOnlyDictionary<string, string?> values, Guid? userId, CancellationToken ct)
    {
        var now = time.GetUtcNow().UtcDateTime;
        foreach (var (key, raw) in values)
        {
            var def = SettingKeys.Find(key) ?? throw new BadRequestException($"Bilinmeyen ayar: {key}");
            var value = raw?.Trim();
            if (value is { Length: > 2000 }) throw new BadRequestException($"{def.Label} çok uzun.");
            var row = await db.IntegrationSettings.FirstOrDefaultAsync(s => s.Key == key, ct);
            if (row is null) db.IntegrationSettings.Add(row = new IntegrationSetting { Key = key });
            row.IsSecret = def.IsSecret;
            row.Value = string.IsNullOrEmpty(value) ? null : def.IsSecret ? _protector.Protect(value) : value;
            row.UpdatedAt = now;
            row.UpdatedById = userId;
        }
        await db.SaveChangesAsync(ct);
    }

    private string? Unprotect(string value)
    {
        try { return _protector.Unprotect(value); }
        catch (System.Security.Cryptography.CryptographicException) { return null; } // anahtar değiştiyse ayarın yeniden girilmesi gerekir
    }
}
