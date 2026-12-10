using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Plastchim.Api.Core.Data.Entities;

public class AppUserConfiguration : IEntityTypeConfiguration<AppUser>
{
    public void Configure(EntityTypeBuilder<AppUser> e)
    {
        e.ToTable("users", t => t.HasCheckConstraint("ck_users_role", "role IN ('user', 'admin')"));
        e.HasKey(u => u.Id);
        e.Property(u => u.Id).HasColumnName("id");
        e.Property(u => u.Login).HasColumnName("login").HasMaxLength(64).IsRequired();
        e.HasIndex(u => u.Login).IsUnique().HasDatabaseName("ux_users_login");
        e.Property(u => u.DisplayName).HasColumnName("display_name").HasMaxLength(200);
        e.Property(u => u.Department).HasColumnName("department").HasMaxLength(200);
        e.Property(u => u.Email).HasColumnName("email").HasMaxLength(256);
        e.Property(u => u.Role).HasColumnName("role").HasMaxLength(20).IsRequired().HasDefaultValue(AppRoles.User);
        // Sentinel = true: інакше EF вважав би false «не заданим» і вставляв би дефолт БД (true).
        e.Property(u => u.IsActive).HasColumnName("is_active").HasDefaultValue(true).HasSentinel(true);
        e.Property(u => u.Note).HasColumnName("note").HasMaxLength(500);
        e.Property(u => u.CreatedAt).HasColumnName("created_at").HasDefaultValueSql("SYSUTCDATETIME()");
        e.Property(u => u.LastLoginAt).HasColumnName("last_login_at");

        e.HasOne(u => u.Settings)
            .WithOne()
            .HasForeignKey<UserSettings>(s => s.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
