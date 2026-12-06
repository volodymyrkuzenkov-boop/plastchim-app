using Microsoft.EntityFrameworkCore;
using Plastchim.Api.Assistant;
using Plastchim.Api.Data;

namespace Plastchim.Api.Chat;

public class ChatRuleException(string message) : Exception(message);

/// <summary>Результат застосування події: кому розіслати її і кому перезавантажити дані.</summary>
public record ApplyResult(ChatEvent Event, HashSet<string> Notify, HashSet<string> Resync, MessageDto? AskAssistant = null);

public class ChatService(ChatDbContext db, Access access, TimeProvider clock)
{
    long Now => clock.GetUtcNow().ToUnixTimeMilliseconds();

    /// <summary>Усе, що бачить користувач.</summary>
    public async Task<ChatDataDto> Snapshot(string userId)
    {
        var projects = await db.Projects.Include(p => p.Members)
            .Where(p => p.OwnerId == userId || p.Members.Any(m => m.UserId == userId))
            .ToListAsync();
        var projectIds = projects.Select(p => p.Id).ToList();

        var chats = await db.Chats.Include(c => c.Shares)
            .Where(c => c.OwnerId == userId
                        || c.Shares.Any(s => s.UserId == userId)
                        || (c.ProjectId != null && projectIds.Contains(c.ProjectId)))
            .ToListAsync();
        var chatIds = chats.Select(c => c.Id).ToList();

        var messages = await db.Messages.Where(m => chatIds.Contains(m.ChatId))
            .OrderBy(m => m.CreatedAt).ToListAsync();
        var users = await db.Users.OrderBy(u => u.Name).ToListAsync();

        return new ChatDataDto(
            users.Select(UserDto.From).ToList(),
            projects.Select(ProjectDto.From).ToList(),
            chats.Select(ChatDto.From).ToList(),
            messages.Select(MessageDto.From).ToList());
    }

    public async Task<ApplyResult> Apply(string me, ChatEvent e)
    {
        var result = e switch
        {
            ChatCreated x => await CreateChat(me, x),
            ChatRenamed x => await WithOwnedChat(me, x.ChatId, (c, _) =>
            {
                c.Title = Required(x.Title, 200);
                return x with { Title = c.Title };
            }),
            ChatModelChanged x => await WithChat(me, x.ChatId, write: true, (c, _) =>
            {
                if (!AiModels.IsSelectable(x.Model)) throw new ChatRuleException("Ця модель недоступна");
                c.Model = x.Model;
                return x;
            }),
            ChatMoved x => await MoveChat(me, x),
            ChatShareSet x => await ShareChat(me, x),
            ChatDeleted x => await DeleteChat(me, x),
            MessageAdded x => await AddMessage(me, x),
            ProjectCreated x => await CreateProject(me, x),
            ProjectRenamed x => await WithOwnedProject(me, x.ProjectId, p =>
            {
                p.Name = Required(x.Name, 200);
                return x with { Name = p.Name };
            }),
            ProjectMemberSet x => await SetProjectMember(me, x),
            ProjectDeleted x => await DeleteProject(me, x),
            _ => throw new ChatRuleException("Невідома подія"),
        };
        await db.SaveChangesAsync();
        return result;
    }

    // ---------- Чати ----------

    async Task<ApplyResult> CreateChat(string me, ChatCreated x)
    {
        var project = await access.LoadProject(x.Chat.ProjectId);
        if (x.Chat.ProjectId is not null)
        {
            if (project is null) throw new ChatRuleException("Проєкт не знайдено");
            if (!Access.CanWrite(Access.ProjectRole(project, me)))
                throw new ChatRuleException("Немає прав створювати чати в проєкті");
        }
        if (await db.Chats.AnyAsync(c => c.Id == x.Chat.Id)) throw new ChatRuleException("Чат уже існує");

        var now = Now;
        var chat = new Data.Chat
        {
            Id = Id(x.Chat.Id),
            Title = Required(x.Chat.Title, 200),
            OwnerId = me, // власник — завжди той, хто створює
            ProjectId = project?.Id,
            Model = AiModels.IsSelectable(x.Chat.Model) ? x.Chat.Model : AiModels.Auto,
            CreatedAt = now,
            UpdatedAt = now,
        };
        db.Chats.Add(chat);
        return new(new ChatCreated(ChatDto.From(chat)), Access.ChatViewers(chat, project), []);
    }

    async Task<ApplyResult> MoveChat(string me, ChatMoved x)
    {
        var chat = await access.LoadChat(x.ChatId) ?? throw new ChatRuleException("Чат не знайдено");
        if (chat.OwnerId != me) throw new ChatRuleException("Переносити чат може лише власник");

        var before = Access.ChatViewers(chat, await access.LoadProject(chat.ProjectId));
        var target = await access.LoadProject(x.ProjectId);
        if (x.ProjectId is not null)
        {
            if (target is null) throw new ChatRuleException("Проєкт не знайдено");
            if (!Access.CanWrite(Access.ProjectRole(target, me)))
                throw new ChatRuleException("Немає прав додавати чати в цей проєкт");
        }
        chat.ProjectId = target?.Id;
        chat.UpdatedAt = Now;
        return Diff(x, before, Access.ChatViewers(chat, target));
    }

    async Task<ApplyResult> ShareChat(string me, ChatShareSet x)
    {
        var chat = await access.LoadChat(x.ChatId) ?? throw new ChatRuleException("Чат не знайдено");
        if (chat.OwnerId != me) throw new ChatRuleException("Ділитися чатом може лише власник");
        if (x.UserId == me) throw new ChatRuleException("Не можна змінити доступ власника");
        if (x.Role is not null && !Roles.IsValid(x.Role)) throw new ChatRuleException("Невідома роль");
        if (!await db.Users.AnyAsync(u => u.Id == x.UserId)) throw new ChatRuleException("Користувача не знайдено");

        var project = await access.LoadProject(chat.ProjectId);
        var before = Access.ChatViewers(chat, project);

        var existing = chat.Shares.FirstOrDefault(s => s.UserId == x.UserId);
        if (x.Role is null) { if (existing is not null) chat.Shares.Remove(existing); }
        else if (existing is not null) existing.Role = x.Role;
        else chat.Shares.Add(new ChatShare { ChatId = chat.Id, UserId = x.UserId, Role = x.Role });

        var result = Diff(x, before, Access.ChatViewers(chat, project));
        result.Notify.Add(x.UserId); // зміна ролі без зміни видимості теж має дійти
        return result;
    }

    async Task<ApplyResult> DeleteChat(string me, ChatDeleted x)
    {
        var chat = await access.LoadChat(x.ChatId) ?? throw new ChatRuleException("Чат не знайдено");
        if (chat.OwnerId != me) throw new ChatRuleException("Видаляти чат може лише власник");
        var viewers = Access.ChatViewers(chat, await access.LoadProject(chat.ProjectId));
        db.Chats.Remove(chat); // повідомлення й доступи видаляються каскадно
        return new(x, viewers, []);
    }

    async Task<ApplyResult> AddMessage(string me, MessageAdded x)
    {
        var chat = await access.LoadChat(x.Message.ChatId) ?? throw new ChatRuleException("Чат не знайдено");
        var project = await access.LoadProject(chat.ProjectId);
        if (!Access.CanWrite(Access.ChatRole(chat, project, me)))
            throw new ChatRuleException("Немає прав писати в цей чат");
        if (await db.Messages.AnyAsync(m => m.Id == x.Message.Id)) throw new ChatRuleException("Повідомлення вже існує");

        var msg = new Message
        {
            Id = Id(x.Message.Id),
            ChatId = chat.Id,
            Role = "user", // відповіді моделі створює лише сервер
            AuthorId = me,
            Text = Required(x.Message.Text, 20_000),
            CreatedAt = Now,
        };
        db.Messages.Add(msg);
        chat.UpdatedAt = msg.CreatedAt;

        var dto = MessageDto.From(msg);
        return new(new MessageAdded(dto), Access.ChatViewers(chat, project), [], AskAssistant: dto);
    }

    // ---------- Проєкти ----------

    async Task<ApplyResult> CreateProject(string me, ProjectCreated x)
    {
        if (await db.Projects.AnyAsync(p => p.Id == x.Project.Id)) throw new ChatRuleException("Проєкт уже існує");
        var p = new Project { Id = Id(x.Project.Id), Name = Required(x.Project.Name, 200), OwnerId = me, CreatedAt = Now };
        db.Projects.Add(p);
        return new(new ProjectCreated(ProjectDto.From(p)), [me], []);
    }

    async Task<ApplyResult> SetProjectMember(string me, ProjectMemberSet x)
    {
        var p = await access.LoadProject(x.ProjectId) ?? throw new ChatRuleException("Проєкт не знайдено");
        if (p.OwnerId != me) throw new ChatRuleException("Учасників змінює лише власник проєкту");
        if (x.UserId == me) throw new ChatRuleException("Не можна змінити роль власника");
        if (x.Role is not null && !Roles.IsValid(x.Role)) throw new ChatRuleException("Невідома роль");
        if (!await db.Users.AnyAsync(u => u.Id == x.UserId)) throw new ChatRuleException("Користувача не знайдено");

        var before = Access.ProjectMembers(p);
        var existing = p.Members.FirstOrDefault(m => m.UserId == x.UserId);
        if (x.Role is null) { if (existing is not null) p.Members.Remove(existing); }
        else if (existing is not null) existing.Role = x.Role;
        else p.Members.Add(new ProjectMember { ProjectId = p.Id, UserId = x.UserId, Role = x.Role });

        // Учасник отримує/втрачає доступ до всіх чатів проєкту — йому простіше перезавантажити дані.
        var result = Diff(x, before, Access.ProjectMembers(p));
        result.Resync.Add(x.UserId);
        result.Notify.Remove(x.UserId);
        return result;
    }

    async Task<ApplyResult> DeleteProject(string me, ProjectDeleted x)
    {
        var p = await access.LoadProject(x.ProjectId) ?? throw new ChatRuleException("Проєкт не знайдено");
        if (p.OwnerId != me) throw new ChatRuleException("Видаляти проєкт може лише власник");

        var affected = Access.ProjectMembers(p);
        var chats = await db.Chats.Include(c => c.Shares).Where(c => c.ProjectId == p.Id).ToListAsync();
        foreach (var c in chats)
        {
            affected.UnionWith(Access.ChatViewers(c, p));
            c.ProjectId = null; // чати повертаються в особисті власників
        }
        db.Projects.Remove(p);
        // Доступи змінюються в багатьох — усім причетним перезавантажити дані.
        return new(x, [], affected);
    }

    // ---------- Допоміжне ----------

    async Task<ApplyResult> WithChat(string me, string chatId, bool write, Func<Data.Chat, Project?, ChatEvent> change)
    {
        var chat = await access.LoadChat(chatId) ?? throw new ChatRuleException("Чат не знайдено");
        var project = await access.LoadProject(chat.ProjectId);
        var role = Access.ChatRole(chat, project, me);
        if (write ? !Access.CanWrite(role) : role != Access.Owner)
            throw new ChatRuleException("Немає прав на цю дію");
        var ev = change(chat, project);
        chat.UpdatedAt = Now;
        return new(ev, Access.ChatViewers(chat, project), []);
    }

    Task<ApplyResult> WithOwnedChat(string me, string chatId, Func<Data.Chat, Project?, ChatEvent> change) =>
        WithChat(me, chatId, write: false, change);

    async Task<ApplyResult> WithOwnedProject(string me, string projectId, Func<Project, ChatEvent> change)
    {
        var p = await access.LoadProject(projectId) ?? throw new ChatRuleException("Проєкт не знайдено");
        if (p.OwnerId != me) throw new ChatRuleException("Немає прав на цю дію");
        return new(change(p), Access.ProjectMembers(p), []);
    }

    /// <summary>Хто бачив і бачить далі — отримує подію; у кого видимість змінилась — перезавантажує дані.</summary>
    static ApplyResult Diff(ChatEvent e, HashSet<string> before, HashSet<string> after)
    {
        var changed = new HashSet<string>(before);
        changed.SymmetricExceptWith(after);
        var stay = new HashSet<string>(before);
        stay.IntersectWith(after);
        return new(e, stay, changed);
    }

    static string Required(string? value, int max)
    {
        var v = value?.Trim();
        if (string.IsNullOrEmpty(v)) throw new ChatRuleException("Порожнє значення");
        return v.Length > max ? v[..max] : v;
    }

    static string Id(string? id) =>
        !string.IsNullOrWhiteSpace(id) && id.Length <= 64 ? id : throw new ChatRuleException("Некоректний id");
}
