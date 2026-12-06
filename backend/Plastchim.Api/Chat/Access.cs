using Microsoft.EntityFrameworkCore;
using Plastchim.Api.Data;

namespace Plastchim.Api.Chat;

/// <summary>Права доступу. Логіка дзеркальна до lib/chat/permissions.ts.</summary>
public class Access(ChatDbContext db)
{
    public const string Owner = "owner";

    public static string? ProjectRole(Project p, string userId) =>
        p.OwnerId == userId ? Owner : p.Members.FirstOrDefault(m => m.UserId == userId)?.Role;

    public static string? ChatRole(Data.Chat chat, Project? project, string userId)
    {
        if (chat.OwnerId == userId) return Owner;
        var roles = new List<string?> { chat.Shares.FirstOrDefault(s => s.UserId == userId)?.Role };
        if (project is not null)
        {
            var r = ProjectRole(project, userId);
            roles.Add(r == Owner ? Roles.Editor : r);
        }
        if (roles.Contains(Roles.Editor)) return Roles.Editor;
        if (roles.Contains(Roles.Viewer)) return Roles.Viewer;
        return null;
    }

    public static bool CanWrite(string? role) => role is Owner or Roles.Editor;

    public Task<Project?> LoadProject(string? id) =>
        id is null
            ? Task.FromResult<Project?>(null)
            : db.Projects.Include(p => p.Members).FirstOrDefaultAsync(p => p.Id == id);

    public Task<Data.Chat?> LoadChat(string id) =>
        db.Chats.Include(c => c.Shares).FirstOrDefaultAsync(c => c.Id == id);

    /// <summary>Усі користувачі, які зараз бачать чат.</summary>
    public static HashSet<string> ChatViewers(Data.Chat chat, Project? project)
    {
        var set = new HashSet<string> { chat.OwnerId };
        foreach (var s in chat.Shares) set.Add(s.UserId);
        if (project is not null)
        {
            set.Add(project.OwnerId);
            foreach (var m in project.Members) set.Add(m.UserId);
        }
        return set;
    }

    public static HashSet<string> ProjectMembers(Project p) =>
        [p.OwnerId, .. p.Members.Select(m => m.UserId)];
}
