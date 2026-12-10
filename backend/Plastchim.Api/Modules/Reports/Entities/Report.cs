namespace Plastchim.Api.Modules.Reports.Entities;

/// <summary>
/// Звіт (таблиця reports) — як книга Excel: набір аркушів (<see cref="ReportSheet"/>), кожен зі своїм кубом.
/// Структура (аркуші, поля, макет) спільна для всіх, хто бачить звіт; фільтри — у кожного свої (<see cref="ReportSheetState"/>).
/// </summary>
public class Report
{
    public int Id { get; set; }

    /// <summary>Автор (users.id). Тільки він змінює структуру, назву й доступ.</summary>
    public int OwnerId { get; set; }

    /// <summary>Папка автора в «Особистих»; null — корінь.</summary>
    public int? FolderId { get; set; }

    public string Name { get; set; } = "";
    public string? Description { get; set; }

    /// <summary>true — звіт видно в «Спільних» тим, кому надано доступ (<see cref="ReportShare"/>).</summary>
    public bool IsShared { get; set; }

    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }

    public ReportFolder? Folder { get; set; }
    public List<ReportSheet> Sheets { get; set; } = [];
    public List<ReportShare> Shares { get; set; } = [];
}
