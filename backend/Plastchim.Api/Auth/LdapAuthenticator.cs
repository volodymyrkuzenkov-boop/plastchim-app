using System.DirectoryServices.Protocols;
using System.Net;
using System.Text;
using Microsoft.Extensions.Options;

namespace Plastchim.Api.Auth;

/// <summary>Дані користувача з AD.</summary>
public record DirectoryUser(string Login, string Name, string Department);

/// <summary>AD недоступний (мережа, контролер домену) — це не те саме, що невірний пароль.</summary>
public class DirectoryUnavailableException(string message, Exception inner) : Exception(message, inner);

/// <summary>
/// Перевірка корпоративного логіна й пароля через LDAP bind до домену —
/// той самий підхід, що й AdHelper у WpfPlanning, але на сервері.
/// </summary>
public class LdapAuthenticator(IOptions<LdapOptions> options, ILogger<LdapAuthenticator> log)
{
    const int InvalidCredentials = 49;

    /// <summary>"CHEMOSVIT\ivanov", "ivanov@chemosvit.local" → "ivanov".</summary>
    public static string NormalizeLogin(string login)
    {
        var s = login.Trim();
        var slash = s.LastIndexOf('\\');
        if (slash >= 0) s = s[(slash + 1)..];
        var at = s.IndexOf('@');
        if (at >= 0) s = s[..at];
        return s.ToLowerInvariant();
    }

    /// <returns>Користувач або null, якщо логін/пароль невірні.</returns>
    /// <exception cref="DirectoryUnavailableException">AD не відповідає.</exception>
    public DirectoryUser? Authenticate(string login, string password)
    {
        // Порожній пароль LDAP може сприйняти як анонімний вхід — відсікаємо одразу.
        if (string.IsNullOrWhiteSpace(login) || string.IsNullOrEmpty(password)) return null;

        var o = options.Value;
        var sam = NormalizeLogin(login);
        var server = string.IsNullOrWhiteSpace(o.Server) ? o.Domain : o.Server;

        try
        {
            using var connection = new LdapConnection(new LdapDirectoryIdentifier(server, o.Port))
            {
                AuthType = AuthType.Negotiate,
                Timeout = TimeSpan.FromSeconds(o.TimeoutSeconds),
            };
            connection.SessionOptions.ProtocolVersion = 3;
            connection.SessionOptions.ReferralChasing = ReferralChasingOptions.None;

            try
            {
                connection.Bind(new NetworkCredential(sam, password, o.Domain));
            }
            catch (LdapException ex) when (ex.ErrorCode == InvalidCredentials)
            {
                // Невірний пароль, заблокований / вимкнений обліковий запис тощо.
                log.LogInformation("AD login rejected for {Login}: {Message}", sam, ex.ServerErrorMessage ?? ex.Message);
                return null;
            }

            return FindUser(connection, sam) ?? new DirectoryUser(sam, sam, "");
        }
        catch (Exception ex) when (ex is LdapException or DirectoryOperationException)
        {
            log.LogError(ex, "AD is unavailable ({Server}:{Port})", server, o.Port);
            throw new DirectoryUnavailableException("Сервер домену недоступний. Спробуйте пізніше.", ex);
        }
    }

    /// <summary>ПІБ і відділ з AD. Якщо пошук не вдався, вхід усе одно дозволено (bind уже пройшов).</summary>
    DirectoryUser? FindUser(LdapConnection connection, string sam)
    {
        try
        {
            var rootDse = (SearchResponse)connection.SendRequest(
                new SearchRequest(null, "(objectClass=*)", SearchScope.Base, "defaultNamingContext"));
            var baseDn = rootDse.Entries[0].Attributes["defaultNamingContext"]?[0] as string;
            if (string.IsNullOrEmpty(baseDn)) return null;

            var filter = $"(&(objectCategory=person)(objectClass=user)(sAMAccountName={EscapeFilter(sam)}))";
            var response = (SearchResponse)connection.SendRequest(
                new SearchRequest(baseDn, filter, SearchScope.Subtree, "displayName", "department"));
            if (response.Entries.Count == 0) return null;

            var entry = response.Entries[0];
            var name = entry.Attributes["displayName"]?[0] as string;
            var department = entry.Attributes["department"]?[0] as string;
            return new DirectoryUser(sam, string.IsNullOrWhiteSpace(name) ? sam : name, department ?? "");
        }
        catch (Exception ex) when (ex is LdapException or DirectoryOperationException)
        {
            log.LogWarning(ex, "AD search failed for {Login}", sam);
            return null;
        }
    }

    /// <summary>Екранування спецсимволів у LDAP-фільтрі (RFC 4515).</summary>
    static string EscapeFilter(string value)
    {
        var sb = new StringBuilder(value.Length);
        foreach (var c in value)
        {
            sb.Append(c switch
            {
                '\\' => @"\5c",
                '*' => @"\2a",
                '(' => @"\28",
                ')' => @"\29",
                '\0' => @"\00",
                _ => c.ToString(),
            });
        }
        return sb.ToString();
    }
}
