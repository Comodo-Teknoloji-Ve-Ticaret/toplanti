using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace Toplanti.Domain;

public static class Phone
{
    /// <summary>Türkiye numaralarını 90XXXXXXXXXX biçimine getirir; geçersizse null.</summary>
    public static string? Normalize(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        var digits = new string(raw.Where(char.IsDigit).ToArray());
        if (digits.StartsWith("00")) digits = digits[2..];
        if (digits.Length == 10 && digits[0] == '5') digits = "90" + digits;
        else if (digits.Length == 11 && digits[0] == '0') digits = "9" + digits;
        // Yurt dışı numaralar: ülke kodu ile 8-15 hane kabul edilir.
        return digits.Length is >= 10 and <= 15 ? digits : null;
    }
}

public static class Geo
{
    /// <summary>İki nokta arası yaklaşık mesafe (metre, Haversine).</summary>
    public static double DistanceMeters(double lat1, double lon1, double lat2, double lon2)
    {
        const double r = 6371000;
        double ToRad(double d) => d * Math.PI / 180;
        var dLat = ToRad(lat2 - lat1);
        var dLon = ToRad(lon2 - lon1);
        var a = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) +
                Math.Cos(ToRad(lat1)) * Math.Cos(ToRad(lat2)) * Math.Sin(dLon / 2) * Math.Sin(dLon / 2);
        return 2 * r * Math.Asin(Math.Min(1, Math.Sqrt(a)));
    }

    public static bool IsValid(double? lat, double? lon) =>
        lat is >= -90 and <= 90 && lon is >= -180 and <= 180;
}

public static class BadgeCodes
{
    public const string Prefix = "TPL1-";

    /// <summary>128 bit rastgele kod (base32, okunaklı). Tahmin edilemez; QR içinde yalnız bu bulunur.</summary>
    public static string New()
    {
        const string alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        Span<byte> bytes = stackalloc byte[20];
        RandomNumberGenerator.Fill(bytes);
        var sb = new StringBuilder(Prefix, Prefix.Length + 20);
        foreach (var b in bytes) sb.Append(alphabet[b % alphabet.Length]);
        return sb.ToString();
    }

    public static string? Clean(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        var s = raw.Trim().ToUpperInvariant();
        return s.Length > 64 ? s[..64] : s;
    }
}

public static class TemplateText
{
    private static readonly CultureInfo Tr = CultureInfo.GetCultureInfo("tr-TR");

    public static Dictionary<string, string> Variables(Participant p, Meeting m) => new(StringComparer.OrdinalIgnoreCase)
    {
        ["AdSoyad"] = p.FullName,
        ["Unvan"] = p.Title ?? "",
        ["Kurum"] = p.Organization ?? "",
        ["Toplanti"] = m.Title,
        ["Tarih"] = Istanbul(m.StartsAt).ToString("d MMMM yyyy dddd", Tr),
        ["Saat"] = Istanbul(m.StartsAt).ToString("HH:mm", Tr),
        ["Yer"] = m.Venue ?? "",
        ["Adres"] = m.Address ?? "",
        ["Kod"] = p.BadgeCode,
    };

    public static string Render(string template, IReadOnlyDictionary<string, string> vars)
    {
        var sb = new StringBuilder(template.Length + 64);
        for (var i = 0; i < template.Length; i++)
        {
            if (template[i] == '{')
            {
                var end = template.IndexOf('}', i + 1);
                if (end > i && vars.TryGetValue(template[(i + 1)..end], out var v))
                {
                    sb.Append(v);
                    i = end;
                    continue;
                }
            }
            sb.Append(template[i]);
        }
        return sb.ToString();
    }

    /// <summary>Türkiye 2016'dan beri sabit UTC+3.</summary>
    public static DateTime Istanbul(DateTime utc) => DateTime.SpecifyKind(utc, DateTimeKind.Utc).AddHours(3);
}

public static class SearchNormalizer
{
    /// <summary>Türkçe büyük/küçük harf ve aksan farklarını kaldırır: "İŞÇİ Çağrı" → "isci cagri".</summary>
    public static string Normalize(string? s)
    {
        if (string.IsNullOrWhiteSpace(s)) return "";
        var sb = new StringBuilder(s.Length);
        foreach (var ch in s.Trim())
        {
            sb.Append(ch switch
            {
                'İ' or 'I' or 'ı' or 'i' => 'i',
                'Ş' or 'ş' => 's',
                'Ğ' or 'ğ' => 'g',
                'Ü' or 'ü' => 'u',
                'Ö' or 'ö' => 'o',
                'Ç' or 'ç' => 'c',
                _ => char.ToLowerInvariant(ch),
            });
        }
        var r = sb.ToString();
        return r.Length > 400 ? r[..400] : r;
    }
}
