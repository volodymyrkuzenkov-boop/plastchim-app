namespace Plastchim.Api.Core.Data.Entities;

/// <summary>
/// Користувач, якому дозволено вхід у портал (таблиця users).
/// Пароль тут не зберігається: його перевіряє AD, а цей список вирішує, чи пускати.
/// </summary>
public class AppUser
{
    public int Id { get; set; }

    /// <summary>Логін AD у нижньому регістрі, без домену: "a21313".</summary>
    public string Login { get; set; } = "";

    /// <summary>ПІБ з AD (оновлюється при кожному вході).</summary>
    public string? DisplayName { get; set; }

    /// <summary>Відділ з AD (оновлюється при кожному вході).</summary>
    public string? Department { get; set; }

    public string? Email { get; set; }

    /// <summary>Роль у порталі: user, admin (див. <see cref="AppRoles"/>).</summary>
    public string Role { get; set; } = AppRoles.User;

    /// <summary>false — вхід заборонено (запис лишається для історії).</summary>
    public bool IsActive { get; set; } = true;

    /// <summary>Довільна примітка адміністратора.</summary>
    public string? Note { get; set; }

    public DateTime CreatedAt { get; set; }
    public DateTime? LastLoginAt { get; set; }

    public UserSettings? Settings { get; set; }
}

/// <summary>Ролі порталу (значення колонки users.role).</summary>
public static class AppRoles
{
    public const string User = "user";
    public const string Admin = "admin";
}
