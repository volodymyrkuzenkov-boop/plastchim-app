namespace Plastchim.Api.Auth;

/// <summary>Корпоративний домен AD (секція "Ldap" в appsettings).</summary>
public class LdapOptions
{
    /// <summary>NetBIOS-ім'я домену, як у WpfPlanning (LoginDomainDefault).</summary>
    public string Domain { get; set; } = "CHEMOSVIT";

    /// <summary>Контролер домену або DNS-ім'я домену. Порожньо — використовується Domain.</summary>
    public string Server { get; set; } = "";

    public int Port { get; set; } = 389;

    public int TimeoutSeconds { get; set; } = 10;
}

/// <summary>Параметри JWT (секція "Jwt"). Ключ — НЕ в appsettings: змінна середовища Jwt__Key або user-secrets.</summary>
public class JwtOptions
{
    /// <summary>Секрет для підпису HMAC-SHA256, щонайменше 32 символи.</summary>
    public string Key { get; set; } = "";

    public string Issuer { get; set; } = "plastchim-api";
    public string Audience { get; set; } = "plastchim-app";
    public int LifetimeHours { get; set; } = 12;

    /// <summary>Назва HttpOnly-cookie з токеном.</summary>
    public string CookieName { get; set; } = "plastchim_auth";

    /// <summary>Прапорець Secure для cookie: null — за протоколом запиту (HTTPS → Secure).</summary>
    public bool? SecureCookie { get; set; }
}
