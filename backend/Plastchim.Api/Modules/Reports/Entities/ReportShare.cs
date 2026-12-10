namespace Plastchim.Api.Modules.Reports.Entities;

/// <summary>Кому надано спільний звіт (таблиця report_shares): конкретному користувачу або цілому відділу.</summary>
public class ReportShare
{
    public int ReportId { get; set; }

    /// <summary>Тип отримувача: <see cref="ShareKinds.User"/> або <see cref="ShareKinds.Department"/>.</summary>
    public string Kind { get; set; } = ShareKinds.User;

    /// <summary>Логін (для user) або назва відділу з AD (для department).</summary>
    public string Target { get; set; } = "";

    public DateTime CreatedAt { get; set; }

    public Report? Report { get; set; }
}

/// <summary>Значення колонки report_shares.kind.</summary>
public static class ShareKinds
{
    public const string User = "user";
    public const string Department = "department";
}
