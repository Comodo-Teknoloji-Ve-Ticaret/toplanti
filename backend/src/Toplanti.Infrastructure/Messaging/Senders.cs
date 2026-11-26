using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using MailKit.Net.Smtp;
using MailKit.Security;
using MimeKit;
using MimeKit.Utils;
using Toplanti.Application;
using Toplanti.Domain;

namespace Toplanti.Infrastructure.Messaging;

/// <summary>SMTP ile e-posta (MailKit). Toplu gönderimde bağlantı açık tutulur; hata olursa yeniden bağlanılır.</summary>
public sealed class EmailSender : IMessageSender, IAsyncDisposable
{
    private readonly SemaphoreSlim _lock = new(1, 1);
    private SmtpClient? _client;
    private string? _clientKey;

    public MessageChannel Channel => MessageChannel.Email;

    public bool IsConfigured(IntegrationConfig c) => !string.IsNullOrWhiteSpace(c.Smtp.Host) && !string.IsNullOrWhiteSpace(c.Smtp.FromEmail ?? c.Smtp.User);

    public async Task<SendResult> SendAsync(OutgoingMessage m, IntegrationConfig cfg, CancellationToken ct)
    {
        var s = cfg.Smtp;
        var mail = new MimeMessage();
        mail.From.Add(new MailboxAddress(s.FromName ?? "", s.FromEmail ?? s.User ?? ""));
        mail.To.Add(new MailboxAddress(m.RecipientName ?? "", m.To));
        mail.Subject = m.Subject ?? "";
        var builder = new BodyBuilder { TextBody = m.Body + (m.QrCode is null ? "" : $"\n\nGiriş kodunuz: {m.QrCode}") };
        var html = new StringBuilder("<div style=\"font-family:Segoe UI,Arial,sans-serif;font-size:15px;line-height:1.6;color:#1a1a1a;max-width:600px\">");
        html.Append(WebUtility.HtmlEncode(m.Body).Replace("\r\n", "\n").Replace("\n", "<br>"));
        if (m.QrPng is not null)
        {
            var img = builder.LinkedResources.Add("giris-qr.png", m.QrPng, ContentType.Parse("image/png"));
            img.ContentId = MimeUtils.GenerateMessageId();
            html.Append("<div style=\"margin:24px 0;padding:16px;border:1px solid #e0e0e0;border-radius:12px;text-align:center\">")
                .Append("<div style=\"font-weight:600;margin-bottom:8px\">Girişte bu QR kodu gösterin</div>")
                .Append($"<img src=\"cid:{img.ContentId}\" width=\"220\" height=\"220\" alt=\"Giriş QR kodu\">")
                .Append($"<div style=\"font-family:monospace;color:#555;margin-top:6px\">{WebUtility.HtmlEncode(m.QrCode)}</div></div>");
        }
        html.Append("</div>");
        builder.HtmlBody = html.ToString();
        mail.Body = builder.ToMessageBody();

        await _lock.WaitAsync(ct);
        try
        {
            for (var attempt = 0; ; attempt++)
            {
                try
                {
                    var client = await ConnectAsync(s, ct);
                    var sent = await client.SendAsync(new MailKit.SendRequest(mail), ct);
                    var id = mail.MessageId ?? sent.ResponseText;
                    return SendResult.Ok(Text(id, 120));
                }
                catch (Exception ex) when (attempt == 0 && ex is not OperationCanceledException && ex is not SmtpCommandException)
                {
                    await ResetAsync(); // bağlantı düşmüş olabilir: bir kez yeniden dene
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    await ResetAsync();
                    return SendResult.Fail(Text(ex.Message, 400)!);
                }
            }
        }
        finally { _lock.Release(); }
    }

    private async Task<SmtpClient> ConnectAsync(SmtpConfig s, CancellationToken ct)
    {
        var key = $"{s.Host}|{s.Port}|{s.User}|{s.Password}|{s.Security}";
        if (_client is { IsConnected: true } && _clientKey == key) return _client;
        await ResetAsync();
        var client = new SmtpClient { Timeout = 30000 };
        var options = s.Security switch
        {
            "Ssl" => SecureSocketOptions.SslOnConnect,
            "None" => SecureSocketOptions.None,
            _ => SecureSocketOptions.StartTls,
        };
        await client.ConnectAsync(s.Host!, s.Port, options, ct);
        if (!string.IsNullOrEmpty(s.User)) await client.AuthenticateAsync(s.User, s.Password ?? "", ct);
        _client = client;
        _clientKey = key;
        return client;
    }

    private async Task ResetAsync()
    {
        if (_client is null) return;
        try { if (_client.IsConnected) await _client.DisconnectAsync(true); } catch { /* yok say */ }
        _client.Dispose();
        _client = null;
    }

    public async ValueTask DisposeAsync() => await ResetAsync();

    internal static string? Text(string? s, int max) => s is null ? null : s.Length > max ? s[..max] : s;
}

/// <summary>
/// Gupshup WhatsApp Business API. İşletme tarafından başlatılan toplu mesajlar Meta onaylı şablon ister
/// (ProviderTemplateId); şablon yoksa düz metin gönderilir — bu yalnız son 24 saatte size yazmış kişilere ulaşır.
/// </summary>
public class GupshupWhatsAppSender(IHttpClientFactory http) : IMessageSender
{
    public MessageChannel Channel => MessageChannel.WhatsApp;

    public bool IsConfigured(IntegrationConfig c) =>
        !string.IsNullOrWhiteSpace(c.Gupshup.ApiKey) && !string.IsNullOrWhiteSpace(c.Gupshup.Source) && !string.IsNullOrWhiteSpace(c.Gupshup.AppName);

    public async Task<SendResult> SendAsync(OutgoingMessage m, IntegrationConfig cfg, CancellationToken ct)
    {
        var g = cfg.Gupshup;
        var form = new Dictionary<string, string>
        {
            ["channel"] = "whatsapp",
            ["source"] = g.Source!,
            ["destination"] = m.To,
            ["src.name"] = g.AppName!,
        };
        string path;
        if (!string.IsNullOrWhiteSpace(m.ProviderTemplateId))
        {
            path = "/template/msg";
            form["template"] = JsonSerializer.Serialize(new { id = m.ProviderTemplateId, @params = m.TemplateParams });
        }
        else
        {
            path = "/msg";
            form["message"] = JsonSerializer.Serialize(new { type = "text", text = m.Body });
        }
        using var req = new HttpRequestMessage(HttpMethod.Post, g.ApiUrl.TrimEnd('/') + path) { Content = new FormUrlEncodedContent(form) };
        req.Headers.Add("apikey", g.ApiKey);
        try
        {
            using var res = await http.CreateClient("gupshup").SendAsync(req, ct);
            var body = await res.Content.ReadAsStringAsync(ct);
            var json = TryParse(body);
            var status = json?["status"]?.GetValue<string>();
            if (res.IsSuccessStatusCode && status is "submitted" or "success")
                return SendResult.Ok(EmailSender.Text(json?["messageId"]?.GetValue<string>(), 120));
            return SendResult.Fail(EmailSender.Text($"Gupshup {(int)res.StatusCode}: {json?["message"]?.ToString() ?? body}", 400)!);
        }
        catch (Exception ex) when (ex is not OperationCanceledException || !ct.IsCancellationRequested)
        {
            return SendResult.Fail(EmailSender.Text("Gupshup bağlantı hatası: " + ex.Message, 400)!);
        }
    }

    internal static JsonNode? TryParse(string s)
    {
        try { return JsonNode.Parse(s); } catch { return null; }
    }
}

/// <summary>SMS: ayarlardaki sağlayıcıya (Netgsm / İleti Merkezi) yönlendirir.</summary>
public class SmsSender(IHttpClientFactory http) : IMessageSender
{
    public MessageChannel Channel => MessageChannel.Sms;

    public bool IsConfigured(IntegrationConfig c) => c.Sms.Provider switch
    {
        "Netgsm" => !string.IsNullOrWhiteSpace(c.Sms.User) && !string.IsNullOrWhiteSpace(c.Sms.Password) && !string.IsNullOrWhiteSpace(c.Sms.Header),
        "IletiMerkezi" => !string.IsNullOrWhiteSpace(c.Sms.ApiKey) && !string.IsNullOrWhiteSpace(c.Sms.ApiSecret) && !string.IsNullOrWhiteSpace(c.Sms.Header),
        _ => false,
    };

    public Task<SendResult> SendAsync(OutgoingMessage m, IntegrationConfig cfg, CancellationToken ct) => cfg.Sms.Provider switch
    {
        "Netgsm" => NetgsmAsync(m, cfg.Sms, ct),
        "IletiMerkezi" => IletiMerkeziAsync(m, cfg.Sms, ct),
        _ => Task.FromResult(SendResult.Fail("SMS sağlayıcısı seçilmemiş.")),
    };

    /// <summary>Netgsm REST v2. iysfilter "0": bilgilendirme amaçlı (ticari olmayan) mesaj.</summary>
    private async Task<SendResult> NetgsmAsync(OutgoingMessage m, SmsConfig s, CancellationToken ct)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, "https://api.netgsm.com.tr/sms/rest/v2/send")
        {
            Content = JsonContent.Create(new
            {
                msgheader = s.Header,
                encoding = "TR",
                iysfilter = "0",
                messages = new[] { new { msg = m.Body, no = m.To } },
            }),
        };
        req.Headers.Authorization = new AuthenticationHeaderValue("Basic", Convert.ToBase64String(Encoding.UTF8.GetBytes($"{s.User}:{s.Password}")));
        try
        {
            using var res = await http.CreateClient("sms").SendAsync(req, ct);
            var body = await res.Content.ReadAsStringAsync(ct);
            var json = GupshupWhatsAppSender.TryParse(body);
            var code = json?["code"]?.ToString();
            return res.IsSuccessStatusCode && code == "00"
                ? SendResult.Ok(EmailSender.Text(json?["jobid"]?.ToString(), 120))
                : SendResult.Fail(EmailSender.Text($"Netgsm {code ?? ((int)res.StatusCode).ToString()}: {json?["description"]?.ToString() ?? body}", 400)!);
        }
        catch (Exception ex) when (ex is not OperationCanceledException || !ct.IsCancellationRequested)
        {
            return SendResult.Fail(EmailSender.Text("Netgsm bağlantı hatası: " + ex.Message, 400)!);
        }
    }

    /// <summary>İleti Merkezi JSON API. hash = HMAC-SHA256(apiKey, apiSecret).</summary>
    private async Task<SendResult> IletiMerkeziAsync(OutgoingMessage m, SmsConfig s, CancellationToken ct)
    {
        var hash = Convert.ToHexStringLower(HMACSHA256.HashData(Encoding.UTF8.GetBytes(s.ApiSecret!), Encoding.UTF8.GetBytes(s.ApiKey!)));
        var payload = new
        {
            request = new
            {
                authentication = new { key = s.ApiKey, hash },
                order = new
                {
                    sender = s.Header,
                    sendDateTime = Array.Empty<string>(),
                    iys = "0",
                    message = new { text = m.Body, receipents = new { number = new[] { m.To } } },
                },
            },
        };
        try
        {
            using var res = await http.CreateClient("sms").PostAsJsonAsync("https://api.iletimerkezi.com/v1/send-sms/json", payload, ct);
            var body = await res.Content.ReadAsStringAsync(ct);
            var json = GupshupWhatsAppSender.TryParse(body);
            var code = json?["response"]?["status"]?["code"]?.ToString();
            return code == "200"
                ? SendResult.Ok(EmailSender.Text(json?["response"]?["order"]?["id"]?.ToString(), 120))
                : SendResult.Fail(EmailSender.Text($"İleti Merkezi {code}: {json?["response"]?["status"]?["message"]?.ToString() ?? body}", 400)!);
        }
        catch (Exception ex) when (ex is not OperationCanceledException || !ct.IsCancellationRequested)
        {
            return SendResult.Fail(EmailSender.Text("İleti Merkezi bağlantı hatası: " + ex.Message, 400)!);
        }
    }
}
