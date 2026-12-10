namespace Plastchim.Api.Modules.Reports.Entities;

/// <summary>Аркуш звіту (таблиця report_sheets) — вкладка внизу, як в Excel. Свій куб і свій макет зведеної таблиці.</summary>
public class ReportSheet
{
    public int Id { get; set; }
    public int ReportId { get; set; }
    public string Name { get; set; } = "";
    public int SortOrder { get; set; }

    /// <summary>Куб SSAS; null — ще не підключено. Сервер і база — з конфігу бекенду, тут не зберігаються.</summary>
    public string? Cube { get; set; }

    /// <summary>Макет (JSON: filters / cols / rows / values) — спільна структура; і для таблиці, і для діаграми.</summary>
    public string? Layout { get; set; }

    /// <summary>Що показує аркуш: <see cref="SheetKinds.Pivot"/> (зведена таблиця) або <see cref="SheetKinds.Chart"/>.</summary>
    public string Kind { get; set; } = SheetKinds.Pivot;

    /// <summary>Налаштування діаграми (JSON: тип, легенда, підписи…); для таблиці — null.</summary>
    public string? Chart { get; set; }

    public DateTime UpdatedAt { get; set; }

    public Report? Report { get; set; }
}

/// <summary>Значення колонки report_sheets.kind.</summary>
public static class SheetKinds
{
    public const string Pivot = "pivot";
    public const string Chart = "chart";
}
