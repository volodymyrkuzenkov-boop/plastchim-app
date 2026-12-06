namespace Plastchim.Api.Data;

/// <summary>Демо-дані (ті самі, що й у фронтенді). Заповнюються, лише якщо БД порожня.</summary>
public static class Seed
{
    public static void Run(ChatDbContext db)
    {
        if (db.Users.Any()) return;

        var t = new DateTimeOffset(2026, 12, 5, 9, 0, 0, TimeSpan.Zero).ToUnixTimeMilliseconds();

        db.Users.AddRange(
            new User { Id = "u1", Name = "Олена Коваль", Department = "Планування" },
            new User { Id = "u2", Name = "Андрій Шевчук", Department = "Виробництво" },
            new User { Id = "u3", Name = "Ірина Бондар", Department = "Продажі" },
            new User { Id = "u4", Name = "Дмитро Ткач", Department = "IT" });

        db.Projects.Add(new Project
        {
            Id = "p1",
            Name = "Виробничий план Q1",
            OwnerId = "u1",
            CreatedAt = t,
            Members =
            [
                new ProjectMember { ProjectId = "p1", UserId = "u2", Role = Roles.Editor },
                new ProjectMember { ProjectId = "p1", UserId = "u4", Role = Roles.Viewer },
            ],
        });

        db.Chats.AddRange(
            new Chat { Id = "c1", Title = "Завантаження екструдерів", OwnerId = "u1", ProjectId = "p1", Model = "auto", CreatedAt = t, UpdatedAt = t + 60_000 },
            new Chat
            {
                Id = "c2", Title = "Залишки плівки ПЕ 50 мкм", OwnerId = "u1", Model = "claude-sonnet-5-5", CreatedAt = t, UpdatedAt = t + 30_000,
                Shares = [new ChatShare { ChatId = "c2", UserId = "u3", Role = Roles.Viewer }],
            },
            new Chat { Id = "c3", Title = "Чернетка листа клієнту", OwnerId = "u3", Model = "auto", CreatedAt = t, UpdatedAt = t });

        db.Messages.AddRange(
            new Message { Id = "m1", ChatId = "c1", Role = "user", AuthorId = "u1", Text = "Яке завантаження екструдерів на наступний тиждень?", CreatedAt = t },
            new Message { Id = "m2", ChatId = "c1", Role = "assistant", AuthorId = "u1", Model = "claude-sonnet-5-5", Text = "Демо-відповідь: лінія 1 — 92%, лінія 2 — 78%, лінія 3 — на обслуговуванні.", CreatedAt = t + 5_000 },
            new Message { Id = "m3", ChatId = "c1", Role = "user", AuthorId = "u2", Text = "Лінію 3 повертаємо в середу, врахуйте.", CreatedAt = t + 60_000 },
            new Message { Id = "m4", ChatId = "c2", Role = "user", AuthorId = "u1", Text = "Скільки плівки ПЕ 50 мкм на складі?", CreatedAt = t + 20_000 },
            new Message { Id = "m5", ChatId = "c2", Role = "assistant", AuthorId = "u1", Model = "claude-sonnet-5-5", Text = "Демо-відповідь. Коли підключимо SAP, тут будуть реальні залишки.", CreatedAt = t + 30_000 });

        db.SaveChanges();
    }
}

