using ClosedXML.Excel;
using QRCoder;
using Toplanti.Application;
using Toplanti.Domain;

namespace Toplanti.Infrastructure.Files;

public class QrService : IQrService
{
    public byte[] Png(string text, int pixelsPerModule = 10)
    {
        using var gen = new QRCodeGenerator();
        using var data = gen.CreateQrCode(text, QRCodeGenerator.ECCLevel.M);
        return new PngByteQRCode(data).GetGraphic(Math.Clamp(pixelsPerModule, 2, 40));
    }
}

public class ExcelService : IExcelService
{
    private enum Col { FullName, FirstName, LastName, Title, Organization, Email, Phone, Category, Notes }

    private static readonly Dictionary<string, Col> Headers = new()
    {
        ["ad soyad"] = Col.FullName, ["adi soyadi"] = Col.FullName, ["ad-soyad"] = Col.FullName, ["adsoyad"] = Col.FullName, ["isim soyisim"] = Col.FullName,
        ["isim"] = Col.FullName, ["katilimci"] = Col.FullName, ["name"] = Col.FullName, ["full name"] = Col.FullName, ["fullname"] = Col.FullName,
        ["ad"] = Col.FirstName, ["adi"] = Col.FirstName, ["first name"] = Col.FirstName,
        ["soyad"] = Col.LastName, ["soyadi"] = Col.LastName, ["soyisim"] = Col.LastName, ["last name"] = Col.LastName, ["surname"] = Col.LastName,
        ["unvan"] = Col.Title, ["unvani"] = Col.Title, ["gorev"] = Col.Title, ["gorevi"] = Col.Title, ["pozisyon"] = Col.Title, ["title"] = Col.Title,
        ["kurum"] = Col.Organization, ["kurumu"] = Col.Organization, ["firma"] = Col.Organization, ["sirket"] = Col.Organization,
        ["kurum/firma"] = Col.Organization, ["organization"] = Col.Organization, ["company"] = Col.Organization,
        ["e-posta"] = Col.Email, ["eposta"] = Col.Email, ["e-mail"] = Col.Email, ["email"] = Col.Email, ["mail"] = Col.Email, ["e posta"] = Col.Email,
        ["telefon"] = Col.Phone, ["tel"] = Col.Phone, ["gsm"] = Col.Phone, ["cep"] = Col.Phone, ["cep telefonu"] = Col.Phone, ["telefon no"] = Col.Phone,
        ["phone"] = Col.Phone, ["mobile"] = Col.Phone,
        ["kategori"] = Col.Category, ["grup"] = Col.Category, ["tip"] = Col.Category, ["katilimci tipi"] = Col.Category, ["category"] = Col.Category,
        ["not"] = Col.Notes, ["notlar"] = Col.Notes, ["aciklama"] = Col.Notes, ["notes"] = Col.Notes,
    };

    public IReadOnlyList<ImportRow> ReadParticipants(Stream stream)
    {
        using var wb = new XLWorkbook(stream);
        var ws = wb.Worksheets.First();
        var used = ws.RangeUsed() ?? throw new BadRequestException("Excel dosyası boş.");
        var headerRow = used.FirstRow();
        var map = new Dictionary<Col, int>();
        foreach (var cell in headerRow.Cells())
        {
            var key = SearchNormalizer.Normalize(cell.GetString()).Replace("  ", " ");
            if (Headers.TryGetValue(key, out var col) && !map.ContainsKey(col)) map[col] = cell.Address.ColumnNumber;
        }
        if (!map.ContainsKey(Col.FullName) && !map.ContainsKey(Col.FirstName))
            throw new BadRequestException("İlk satırda \"Ad Soyad\" (veya \"Ad\" ve \"Soyad\") sütunu bulunamadı. Örnek şablonu indirip kullanabilirsiniz.");

        string? Get(IXLRow row, Col c) => map.TryGetValue(c, out var i) ? row.Cell(i).GetFormattedString()?.Trim() : null;

        var rows = new List<ImportRow>();
        var first = headerRow.RowNumber() + 1;
        var last = used.LastRow().RowNumber();
        for (var r = first; r <= last; r++)
        {
            var row = ws.Row(r);
            var full = Get(row, Col.FullName);
            if (string.IsNullOrWhiteSpace(full)) full = string.Join(' ', new[] { Get(row, Col.FirstName), Get(row, Col.LastName) }.Where(s => !string.IsNullOrWhiteSpace(s)));
            rows.Add(new ImportRow(r, full, Get(row, Col.Title), Get(row, Col.Organization), Get(row, Col.Email), Get(row, Col.Phone), Get(row, Col.Category), Get(row, Col.Notes)));
        }
        return rows;
    }

    public byte[] ParticipantTemplate()
    {
        using var wb = new XLWorkbook();
        var ws = wb.AddWorksheet("Katılımcılar");
        string[] headers = ["Ad Soyad", "Unvan", "Kurum", "E-posta", "Telefon", "Kategori", "Not"];
        for (var i = 0; i < headers.Length; i++) ws.Cell(1, i + 1).Value = headers[i];
        object[][] samples =
        [
            ["Ayşe Yılmaz", "Genel Müdür", "Örnek A.Ş.", "ayse@ornek.com", "0532 111 22 33", "VIP", ""],
            ["Mehmet Demir", "Satış Müdürü", "Demir Ltd.", "mehmet@demir.com.tr", "5321234567", "Katılımcı", "Vejetaryen menü"],
            ["Zeynep Kaya", "Konuşmacı", "Üniversite", "zeynep@uni.edu.tr", "+90 533 765 43 21", "Konuşmacı", ""],
        ];
        for (var r = 0; r < samples.Length; r++)
            for (var c = 0; c < samples[r].Length; c++) ws.Cell(r + 2, c + 1).Value = samples[r][c].ToString();
        StyleHeader(ws.Range(1, 1, 1, headers.Length));
        ws.Column(5).Style.NumberFormat.Format = "@";
        ws.Columns().AdjustToContents();
        ws.SheetView.FreezeRows(1);
        return Save(wb);
    }

    public byte[] AttendanceReport(AttendanceExport data)
    {
        using var wb = new XLWorkbook();
        var r = data.Report;
        var m = data.Meeting;

        var s = wb.AddWorksheet("Özet");
        s.Cell(1, 1).Value = m.Title;
        s.Cell(1, 1).Style.Font.SetBold().Font.SetFontSize(16);
        var rows = new (string, object)[]
        {
            ("Tarih", TemplateText.Istanbul(m.StartsAt).ToString("dd.MM.yyyy HH:mm")),
            ("Yer", m.Venue ?? ""),
            ("Davetli", r.Invited),
            ("Katılan", r.Attended),
            ("Katılmayan", r.NotAttended),
            ("Katılım oranı (%)", r.Rate),
            ("Toplam okutma", r.TotalScans),
            ("Tekrar okutma", r.Duplicates),
            ("Geçersiz kart", r.Unknown + r.WrongMeeting),
            ("Elle giriş", r.ManualCheckIns),
            ("Salon dışı konumdan giriş", r.OutsideGeofence),
            ("Rapor saati", TemplateText.Istanbul(r.GeneratedAt).ToString("dd.MM.yyyy HH:mm")),
        };
        for (var i = 0; i < rows.Length; i++)
        {
            s.Cell(i + 3, 1).Value = rows[i].Item1;
            s.Cell(i + 3, 1).Style.Font.SetBold();
            s.Cell(i + 3, 2).Value = XLCellValue.FromObject(rows[i].Item2);
        }
        var cRow = rows.Length + 5;
        string[] ch = ["Kategori", "Davetli", "Katılan", "Oran (%)"];
        for (var i = 0; i < ch.Length; i++) s.Cell(cRow, i + 1).Value = ch[i];
        StyleHeader(s.Range(cRow, 1, cRow, ch.Length));
        foreach (var (c, i) in r.ByCategory.Select((c, i) => (c, i)))
        {
            s.Cell(cRow + 1 + i, 1).Value = c.Name;
            s.Cell(cRow + 1 + i, 2).Value = c.Invited;
            s.Cell(cRow + 1 + i, 3).Value = c.Attended;
            s.Cell(cRow + 1 + i, 4).Value = c.Invited == 0 ? 0 : Math.Round(c.Attended * 100.0 / c.Invited, 1);
        }
        s.Columns().AdjustToContents();

        var p = wb.AddWorksheet("Katılımcılar");
        string[] ph = ["Ad Soyad", "Unvan", "Kurum", "Kategori", "E-posta", "Telefon", "Durum", "Giriş saati", "Not"];
        for (var i = 0; i < ph.Length; i++) p.Cell(1, i + 1).Value = ph[i];
        StyleHeader(p.Range(1, 1, 1, ph.Length));
        for (var i = 0; i < data.Participants.Count; i++)
        {
            var x = data.Participants[i];
            var row = i + 2;
            p.Cell(row, 1).Value = x.FullName;
            p.Cell(row, 2).Value = x.Title ?? "";
            p.Cell(row, 3).Value = x.Organization ?? "";
            p.Cell(row, 4).Value = x.CategoryName ?? "";
            p.Cell(row, 5).Value = x.Email ?? "";
            p.Cell(row, 6).Value = x.Phone ?? "";
            p.Cell(row, 7).Value = x.CheckedInAt is null ? "Gelmedi" : "Geldi";
            p.Cell(row, 7).Style.Font.FontColor = x.CheckedInAt is null ? XLColor.FromHtml("#C62828") : XLColor.FromHtml("#2E7D32");
            p.Cell(row, 8).Value = x.CheckedInAt is { } t ? TemplateText.Istanbul(t).ToString("dd.MM.yyyy HH:mm:ss") : "";
            p.Cell(row, 9).Value = x.Notes ?? "";
        }
        if (data.Participants.Count > 0) p.Range(1, 1, data.Participants.Count + 1, ph.Length).SetAutoFilter();
        p.Columns().AdjustToContents();
        p.SheetView.FreezeRows(1);

        var k = wb.AddWorksheet("Okutmalar");
        string[] kh = ["Zaman", "Sonuç", "Yöntem", "Katılımcı", "Kurum", "Görevli", "Kapı", "Enlem", "Boylam", "Doğruluk (m)", "Salona uzaklık (m)", "Konum dışı", "Okunan kod"];
        for (var i = 0; i < kh.Length; i++) k.Cell(1, i + 1).Value = kh[i];
        StyleHeader(k.Range(1, 1, 1, kh.Length));
        for (var i = 0; i < data.CheckIns.Count; i++)
        {
            var x = data.CheckIns[i];
            var row = i + 2;
            k.Cell(row, 1).Value = TemplateText.Istanbul(x.CreatedAt).ToString("dd.MM.yyyy HH:mm:ss");
            k.Cell(row, 2).Value = x.Result switch
            {
                CheckInResult.Accepted => "Kabul", CheckInResult.Duplicate => "Tekrar", CheckInResult.Unknown => "Geçersiz kart", _ => "Başka toplantı",
            };
            k.Cell(row, 3).Value = x.Method == CheckInMethod.Qr ? "QR" : "Elle";
            k.Cell(row, 4).Value = x.ParticipantName ?? "";
            k.Cell(row, 5).Value = x.Organization ?? "";
            k.Cell(row, 6).Value = x.StaffName;
            k.Cell(row, 7).Value = x.Gate ?? "";
            if (x.Latitude is { } lat) k.Cell(row, 8).Value = lat;
            if (x.Longitude is { } lng) k.Cell(row, 9).Value = lng;
            if (x.AccuracyMeters is { } acc) k.Cell(row, 10).Value = acc;
            if (x.DistanceMeters is { } d) k.Cell(row, 11).Value = d;
            k.Cell(row, 12).Value = x.OutsideGeofence ? "Evet" : "";
            k.Cell(row, 13).Value = x.RawCode ?? "";
        }
        if (data.CheckIns.Count > 0) k.Range(1, 1, data.CheckIns.Count + 1, kh.Length).SetAutoFilter();
        k.Columns().AdjustToContents();
        k.SheetView.FreezeRows(1);

        return Save(wb);
    }

    private static void StyleHeader(IXLRange range)
    {
        range.Style.Font.SetBold().Font.SetFontColor(XLColor.White);
        range.Style.Fill.SetBackgroundColor(XLColor.FromHtml("#1F3A93"));
    }

    private static byte[] Save(XLWorkbook wb)
    {
        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return ms.ToArray();
    }
}
