namespace Plastchim.Api.Modules.Reports.Entities;

/// <summary>
/// Особистий стан аркуша (таблиця report_sheet_states): фільтри кожного користувача свої
/// і не змінюють звіт для інших.
/// </summary>
public class ReportSheetState
{
    public int SheetId { get; set; }
    public int UserId { get; set; }

    /// <summary>Фільтри полів (JSON, як у фронтенді: include / label / value / sort).</summary>
    public string? Filters { get; set; }

    public DateTime UpdatedAt { get; set; }
}
