namespace Plastchim.Api.Modules.Reports.Entities;

/// <summary>Папка особистих звітів користувача (таблиця report_folders). Папки можна вкладати.</summary>
public class ReportFolder
{
    public int Id { get; set; }

    /// <summary>Власник (users.id). Папки бачить тільки він.</summary>
    public int OwnerId { get; set; }

    /// <summary>Батьківська папка; null — корінь.</summary>
    public int? ParentId { get; set; }

    public string Name { get; set; } = "";
    public int SortOrder { get; set; }
    public DateTime CreatedAt { get; set; }

    public ReportFolder? Parent { get; set; }
}
