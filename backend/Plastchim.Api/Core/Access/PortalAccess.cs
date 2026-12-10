using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Plastchim.Api.Core.Data;
using Plastchim.Api.Core.Data.Entities;

namespace Plastchim.Api.Core.Access;

/// <summary>
/// Хто може заходити в портал: список users в основній БД (SQL Server).
/// AD перевіряє пароль, а цей список — чи пускати.
/// </summary>
public class PortalAccess(PortalDbContext db, IMemoryCache cache, TimeProvider clock)
{
    /// <summary>Як довго пам'ятаємо результат перевірки токена: видалений зі списку втрачає доступ не пізніше ніж за цей час.</summary>
    private static readonly TimeSpan CheckTtl = TimeSpan.FromMinutes(1);

    private static string CacheKey(string login) => $"portal:active:{login}";

    /// <summary>
    /// Вхід після успішної перевірки пароля в AD: користувач має бути в списку й активний.
    /// Оновлює дані з AD, час входу і створює налаштування за замовчуванням.
    /// </summary>
    /// <returns>Користувач або null, якщо доступ до порталу не надано.</returns>
    public async Task<AppUser?> SignInAsync(string login, string? displayName, string? department, CancellationToken ct = default)
    {
        AppUser? user = await db.Users.Include(u => u.Settings).FirstOrDefaultAsync(u => u.Login == login, ct);
        if (user is null || !user.IsActive)
        {
            cache.Remove(CacheKey(login));
            return null;
        }

        DateTime now = clock.GetUtcNow().UtcDateTime;
        user.DisplayName = displayName;
        user.Department = department;
        user.LastLoginAt = now;
        user.Settings ??= new UserSettings { UserId = user.Id, UpdatedAt = now };
        await db.SaveChangesAsync(ct);

        cache.Set(CacheKey(login), true, CheckTtl);
        return user;
    }

    /// <summary>Перевірка для кожного запиту з токеном (з коротким кешем, щоб не ходити в БД щоразу).</summary>
    public async Task<bool> IsActiveAsync(string login, CancellationToken ct = default)
    {
        if (cache.TryGetValue(CacheKey(login), out bool active)) return active;
        active = await db.Users.AsNoTracking().AnyAsync(u => u.Login == login && u.IsActive, ct);
        cache.Set(CacheKey(login), active, CheckTtl);
        return active;
    }
}
