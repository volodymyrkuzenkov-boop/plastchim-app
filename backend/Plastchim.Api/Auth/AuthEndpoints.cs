using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Plastchim.Api.Core.Access;
using Plastchim.Api.Data;

namespace Plastchim.Api.Auth;

/// <param name="Login">Корпоративний логін: ivanov, CHEMOSVIT\ivanov або ivanov@домен.</param>
/// <param name="Password">Пароль від Windows.</param>
/// <param name="ReturnToken">true — повернути токен у відповіді (Swagger, мобільний застосунок). Сайту не потрібен: йому вистачає cookie.</param>
public record LoginRequest(string Login, string Password, bool ReturnToken = false);

public record AuthUserDto(string Id, string Name, string Department);

public record LoginResponse(AuthUserDto User, DateTimeOffset ExpiresAt, string? Token);

public static class AuthEndpoints
{
    public static void MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/auth").WithTags("Auth");

        group.MapPost("/login", Login)
            .AllowAnonymous()
            .WithSummary("Вхід корпоративним логіном і паролем (AD)")
            .WithDescription("Ставить HttpOnly-cookie з JWT. З returnToken=true також повертає токен для заголовка Authorization: Bearer.");

        group.MapPost("/logout", Logout)
            .AllowAnonymous()
            .WithSummary("Вихід: видаляє cookie");

        group.MapGet("/me", Me)
            .RequireAuthorization()
            .WithSummary("Поточний користувач");
    }

    static async Task<IResult> Login(
        LoginRequest body,
        HttpContext http,
        LdapAuthenticator ldap,
        TokenService tokens,
        JwtOptions jwt,
        PortalAccess access,
        ChatDbContext db,
        ILogger<LdapAuthenticator> log,
        CancellationToken ct)
    {
        DirectoryUser? found;
        try
        {
            // LDAP-клієнт синхронний — не блокуємо потік запиту.
            found = await Task.Run(() => ldap.Authenticate(body.Login ?? "", body.Password ?? ""));
        }
        catch (DirectoryUnavailableException ex)
        {
            return Results.Problem(ex.Message, statusCode: StatusCodes.Status503ServiceUnavailable);
        }

        if (found is null)
            return Results.Problem("Невірний логін або пароль", statusCode: StatusCodes.Status401Unauthorized);

        // Пароль вірний, але пускаємо лише тих, хто є в списку users основної БД (і активний).
        // Перевірка — після AD, щоб без пароля не можна було дізнатися, які логіни є в списку.
        if (await access.SignInAsync(found.Login, found.Name, found.Department, ct) is null)
        {
            log.LogInformation("Вхід відхилено: {Login} немає в списку користувачів порталу", found.Login);
            return Results.Problem("Доступ до порталу не надано. Зверніться до адміністратора.", statusCode: StatusCodes.Status403Forbidden);
        }

        // Користувач з'являється в БД при першому вході; ПІБ і відділ оновлюються з AD при кожному.
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == found.Login);
        if (user is null)
        {
            user = new User { Id = found.Login, Name = found.Name, Department = found.Department };
            db.Users.Add(user);
        }
        else
        {
            user.Name = found.Name;
            user.Department = found.Department;
        }
        await db.SaveChangesAsync();

        var (token, expiresAt) = tokens.Issue(user);
        http.Response.Cookies.Append(jwt.CookieName, token, CookieOptions(http, jwt, expiresAt));

        return Results.Ok(new LoginResponse(ToDto(user), expiresAt, body.ReturnToken ? token : null));
    }

    static IResult Logout(HttpContext http, JwtOptions jwt)
    {
        http.Response.Cookies.Delete(jwt.CookieName, CookieOptions(http, jwt, null));
        return Results.NoContent();
    }

    static async Task<IResult> Me(ClaimsPrincipal principal, ChatDbContext db)
    {
        var id = principal.FindFirstValue(AuthClaims.UserId);
        var user = id is null ? null : await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id);
        // Токен дійсний, але користувача в БД немає (наприклад, БД перестворили) — треба увійти знову.
        return user is null ? Results.Unauthorized() : Results.Ok(ToDto(user));
    }

    static AuthUserDto ToDto(User u) => new(u.Id, u.Name, u.Department);

    static CookieOptions CookieOptions(HttpContext http, JwtOptions jwt, DateTimeOffset? expires) => new()
    {
        HttpOnly = true,
        // Lax: cookie йде з переходами по посиланнях на сайт, але не з чужих форм / iframe.
        SameSite = SameSiteMode.Lax,
        Secure = jwt.SecureCookie ?? http.Request.IsHttps,
        Path = "/",
        Expires = expires,
        IsEssential = true,
    };
}
