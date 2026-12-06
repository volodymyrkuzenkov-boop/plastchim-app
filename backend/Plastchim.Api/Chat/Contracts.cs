using System.Text.Json.Serialization;
using Plastchim.Api.Data;

namespace Plastchim.Api.Chat;

// DTO 1:1 з типами фронтенду (lib/chat/types.ts). JSON — camelCase.

public record MemberDto(string UserId, string Role);

public record UserDto(string Id, string Name, string Department)
{
    public static UserDto From(User u) => new(u.Id, u.Name, u.Department);
}

public record ProjectDto(string Id, string Name, string OwnerId, List<MemberDto> Members, long CreatedAt)
{
    public static ProjectDto From(Project p) =>
        new(p.Id, p.Name, p.OwnerId, p.Members.Select(m => new MemberDto(m.UserId, m.Role)).ToList(), p.CreatedAt);
}

public record ChatDto(
    string Id, string Title, string OwnerId, string? ProjectId,
    List<MemberDto> Shares, string Model, long CreatedAt, long UpdatedAt)
{
    public static ChatDto From(Data.Chat c) =>
        new(c.Id, c.Title, c.OwnerId, c.ProjectId,
            c.Shares.Select(s => new MemberDto(s.UserId, s.Role)).ToList(), c.Model, c.CreatedAt, c.UpdatedAt);
}

public record MessageDto(string Id, string ChatId, string Role, string AuthorId, string? Model, string Text, long CreatedAt)
{
    public static MessageDto From(Message m) => new(m.Id, m.ChatId, m.Role, m.AuthorId, m.Model, m.Text, m.CreatedAt);
}

public record ChatDataDto(List<UserDto> Users, List<ProjectDto> Projects, List<ChatDto> Chats, List<MessageDto> Messages);

/// <summary>
/// Події — ті самі, що ChatEvent у lib/chat/events.ts. Поле "type" — дискримінатор.
/// </summary>
[JsonPolymorphic(TypeDiscriminatorPropertyName = "type")]
[JsonDerivedType(typeof(ChatCreated), "chat/created")]
[JsonDerivedType(typeof(ChatRenamed), "chat/renamed")]
[JsonDerivedType(typeof(ChatMoved), "chat/moved")]
[JsonDerivedType(typeof(ChatModelChanged), "chat/modelChanged")]
[JsonDerivedType(typeof(ChatShareSet), "chat/shareSet")]
[JsonDerivedType(typeof(ChatDeleted), "chat/deleted")]
[JsonDerivedType(typeof(MessageAdded), "message/added")]
[JsonDerivedType(typeof(ProjectCreated), "project/created")]
[JsonDerivedType(typeof(ProjectRenamed), "project/renamed")]
[JsonDerivedType(typeof(ProjectMemberSet), "project/memberSet")]
[JsonDerivedType(typeof(ProjectDeleted), "project/deleted")]
public abstract record ChatEvent;

public record ChatCreated(ChatDto Chat) : ChatEvent;
public record ChatRenamed(string ChatId, string Title) : ChatEvent;
public record ChatMoved(string ChatId, string? ProjectId) : ChatEvent;
public record ChatModelChanged(string ChatId, string Model) : ChatEvent;
public record ChatShareSet(string ChatId, string UserId, string? Role) : ChatEvent;
public record ChatDeleted(string ChatId) : ChatEvent;
public record MessageAdded(MessageDto Message) : ChatEvent;
public record ProjectCreated(ProjectDto Project) : ChatEvent;
public record ProjectRenamed(string ProjectId, string Name) : ChatEvent;
public record ProjectMemberSet(string ProjectId, string UserId, string? Role) : ChatEvent;
public record ProjectDeleted(string ProjectId) : ChatEvent;
