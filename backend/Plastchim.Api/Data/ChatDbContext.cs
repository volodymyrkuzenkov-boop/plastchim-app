using Microsoft.EntityFrameworkCore;

namespace Plastchim.Api.Data;

public class ChatDbContext(DbContextOptions<ChatDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Project> Projects => Set<Project>();
    public DbSet<ProjectMember> ProjectMembers => Set<ProjectMember>();
    public DbSet<Chat> Chats => Set<Chat>();
    public DbSet<ChatShare> ChatShares => Set<ChatShare>();
    public DbSet<Message> Messages => Set<Message>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<ProjectMember>().HasKey(m => new { m.ProjectId, m.UserId });
        b.Entity<Project>()
            .HasMany(p => p.Members)
            .WithOne()
            .HasForeignKey(m => m.ProjectId)
            .OnDelete(DeleteBehavior.Cascade);

        b.Entity<ChatShare>().HasKey(s => new { s.ChatId, s.UserId });
        b.Entity<Chat>()
            .HasMany(c => c.Shares)
            .WithOne()
            .HasForeignKey(s => s.ChatId)
            .OnDelete(DeleteBehavior.Cascade);
        b.Entity<Chat>().HasIndex(c => c.ProjectId);
        b.Entity<Chat>().HasIndex(c => c.OwnerId);

        b.Entity<Message>()
            .HasOne<Chat>()
            .WithMany()
            .HasForeignKey(m => m.ChatId)
            .OnDelete(DeleteBehavior.Cascade);
        b.Entity<Message>().HasIndex(m => new { m.ChatId, m.CreatedAt });
    }
}
