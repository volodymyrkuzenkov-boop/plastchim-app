using System.Security.Claims;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Plastchim.Api.Data;

namespace Plastchim.Api.Auth;

/// <summary>
/// ДЕМО-автентифікація: користувач береться з ?userId=… (або заголовка X-User-Id)
/// і перевіряється по БД. Ніякого пароля — лише для розробки.
/// Для продакшену замінити схему на Windows/AD (Negotiate) або JWT;
/// хаб і решта коду беруть користувача з Context.UserIdentifier і не зміняться.
/// </summary>
public class DemoUserAuthHandler(
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger,
    UrlEncoder encoder,
    ChatDbContext db) : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string SchemeName = "DemoUser";

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var userId = Request.Query["userId"].ToString();
        if (string.IsNullOrEmpty(userId)) userId = Request.Headers["X-User-Id"].ToString();
        if (string.IsNullOrEmpty(userId)) return AuthenticateResult.NoResult();

        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
        if (user is null) return AuthenticateResult.Fail("Unknown user");

        var identity = new ClaimsIdentity(
            [new Claim(ClaimTypes.NameIdentifier, user.Id), new Claim(ClaimTypes.Name, user.Name)],
            SchemeName);
        return AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), SchemeName));
    }
}

