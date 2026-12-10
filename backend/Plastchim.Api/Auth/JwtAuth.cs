using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.SignalR;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using Plastchim.Api.Core.Access;

namespace Plastchim.Api.Auth;

/// <summary>Назви claims у токені (без мапінгу на довгі ClaimTypes.*).</summary>
public static class AuthClaims
{
    public const string UserId = JwtRegisteredClaimNames.Sub;
    public const string Name = JwtRegisteredClaimNames.Name;
    public const string Department = "department";
}

/// <summary>Випуск JWT.</summary>
public class TokenService(JwtOptions options, SymmetricSecurityKey key, TimeProvider clock)
{
    public (string Token, DateTimeOffset ExpiresAt) Issue(Data.User user)
    {
        var now = clock.GetUtcNow();
        var expires = now.AddHours(options.LifetimeHours);
        var token = new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
        {
            Issuer = options.Issuer,
            Audience = options.Audience,
            IssuedAt = now.UtcDateTime,
            NotBefore = now.UtcDateTime,
            Expires = expires.UtcDateTime,
            SigningCredentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256),
            Subject = new ClaimsIdentity(
            [
                new Claim(AuthClaims.UserId, user.Id),
                new Claim(AuthClaims.Name, user.Name),
                new Claim(AuthClaims.Department, user.Department),
            ]),
        });
        return (token, expires);
    }
}

/// <summary>SignalR: Context.UserIdentifier = claim "sub".</summary>
public class SubUserIdProvider : IUserIdProvider
{
    public string? GetUserId(HubConnectionContext connection) => connection.User?.FindFirst(AuthClaims.UserId)?.Value;
}

public static class JwtAuthSetup
{
    /// <summary>
    /// JWT-автентифікація: токен береться із заголовка Authorization: Bearer (Swagger, мобільний застосунок),
    /// інакше — з HttpOnly-cookie (сайт), для SignalR також із ?access_token=.
    /// </summary>
    public static IServiceCollection AddJwtAuth(this IServiceCollection services, IConfiguration config, IHostEnvironment env)
    {
        var options = config.GetSection("Jwt").Get<JwtOptions>() ?? new JwtOptions();
        options.Key = ResolveKey(options.Key, env);
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(options.Key));

        services.AddSingleton(options);
        services.AddSingleton(key);
        services.AddSingleton<TokenService>();
        services.AddSingleton<IUserIdProvider, SubUserIdProvider>();

        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(o =>
            {
                o.MapInboundClaims = false;
                o.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidIssuer = options.Issuer,
                    ValidAudience = options.Audience,
                    IssuerSigningKey = key,
                    NameClaimType = AuthClaims.Name,
                    ClockSkew = TimeSpan.FromMinutes(1),
                };
                o.Events = new JwtBearerEvents
                {
                    OnMessageReceived = ctx =>
                    {
                        var request = ctx.Request;
                        if (request.Headers.Authorization.Count > 0) return Task.CompletedTask; // Bearer — стандартна обробка

                        if (request.Cookies.TryGetValue(options.CookieName, out var cookie) && !string.IsNullOrEmpty(cookie))
                            ctx.Token = cookie;
                        else if (request.Path.StartsWithSegments("/hubs") && request.Query.TryGetValue("access_token", out var qs))
                            ctx.Token = qs.ToString();

                        return Task.CompletedTask;
                    },
                    // Токен дійсний, але користувача прибрали зі списку або вимкнули — доступ закрито одразу,
                    // а не після закінчення строку дії токена (перевірка з кешем на 1 хв).
                    OnTokenValidated = async ctx =>
                    {
                        var login = ctx.Principal?.FindFirstValue(AuthClaims.UserId);
                        var access = ctx.HttpContext.RequestServices.GetRequiredService<PortalAccess>();
                        if (login is null || !await access.IsActiveAsync(login, ctx.HttpContext.RequestAborted))
                            ctx.Fail("Доступ до порталу відкликано");
                    },
                };
            });

        return services;
    }

    static string ResolveKey(string key, IHostEnvironment env)
    {
        if (key.Length >= 32) return key;

        if (env.IsDevelopment())
        {
            // Розробка без налаштованого ключа: випадковий ключ — після перезапуску бекенду треба увійти знову.
            Console.WriteLine("warn: Jwt:Key не задано — використовується тимчасовий ключ (лише Development).");
            return Convert.ToBase64String(RandomNumberGenerator.GetBytes(48));
        }

        throw new InvalidOperationException(
            "Jwt:Key не задано або коротший за 32 символи. Задайте змінну середовища Jwt__Key.");
    }
}
