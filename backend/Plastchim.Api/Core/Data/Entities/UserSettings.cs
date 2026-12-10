namespace Plastchim.Api.Core.Data.Entities;

/// <summary>Особисті налаштування користувача (таблиця user_settings, 1:1 з users).</summary>
public class UserSettings
{
    public int UserId { get; set; }

    /// <summary>Тема: system, light, dark.</summary>
    public string Theme { get; set; } = "system";

    /// <summary>Мова інтерфейсу: uk, en.</summary>
    public string Language { get; set; } = "uk";

    public string TimeZone { get; set; } = "Europe/Kyiv";

    /// <summary>Сторінка після входу, напр. "/reports". null — головна.</summary>
    public string? StartPage { get; set; }

    public bool SidebarCollapsed { get; set; }

    /// <summary>Скільки рядків на сторінці в таблицях.</summary>
    public int PageSize { get; set; } = 50;

    public bool NotificationsEnabled { get; set; } = true;

    /// <summary>Бажана модель AI (null — автоматичний вибір).</summary>
    public string? AiModel { get; set; }

    /// <summary>Інші налаштування модулів (JSON), поки для них немає окремих колонок.</summary>
    public string? Extra { get; set; }

    public DateTime UpdatedAt { get; set; }
}
