namespace Plastchim.Api.Data;

// Ролі доступу: "viewer" — бачить історію, "editor" — може писати.
public static class Roles
{
    public const string Viewer = "viewer";
    public const string Editor = "editor";
    public static bool IsValid(string? r) => r is Viewer or Editor;
}

public class User
{
    public required string Id { get; set; }
    public required string Name { get; set; }
    public string Department { get; set; } = "";
}

public class Project
{
    public required string Id { get; set; }
    public required string Name { get; set; }
    public required string OwnerId { get; set; }
    public long CreatedAt { get; set; }
    public List<ProjectMember> Members { get; set; } = [];
}

public class ProjectMember
{
    public required string ProjectId { get; set; }
    public required string UserId { get; set; }
    public required string Role { get; set; }
}

public class Chat
{
    public required string Id { get; set; }
    public required string Title { get; set; }
    public required string OwnerId { get; set; }
    public string? ProjectId { get; set; }
    public string Model { get; set; } = "Claude";
    public long CreatedAt { get; set; }
    public long UpdatedAt { get; set; }
    public List<ChatShare> Shares { get; set; } = [];
}

public class ChatShare
{
    public required string ChatId { get; set; }
    public required string UserId { get; set; }
    public required string Role { get; set; }
}

public class Message
{
    public required string Id { get; set; }
    public required string ChatId { get; set; }
    /// <summary>"user" або "assistant".</summary>
    public required string Role { get; set; }
    public required string AuthorId { get; set; }
    public string? Model { get; set; }
    public required string Text { get; set; }
    public long CreatedAt { get; set; }
}
