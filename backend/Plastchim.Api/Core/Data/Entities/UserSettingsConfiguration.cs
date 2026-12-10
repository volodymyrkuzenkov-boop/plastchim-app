using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Plastchim.Api.Core.Data.Entities;

public class UserSettingsConfiguration : IEntityTypeConfiguration<UserSettings>
{
    public void Configure(EntityTypeBuilder<UserSettings> e)
    {
        e.ToTable("user_settings", t =>
        {
            t.HasCheckConstraint("ck_user_settings_theme", "theme IN ('system', 'light', 'dark')");
            t.HasCheckConstraint("ck_user_settings_page_size", "page_size BETWEEN 10 AND 1000");
            t.HasCheckConstraint("ck_user_settings_extra_json", "extra IS NULL OR ISJSON(extra) = 1");
        });
        e.HasKey(s => s.UserId);
        e.Property(s => s.UserId).HasColumnName("user_id").ValueGeneratedNever();
        e.Property(s => s.Theme).HasColumnName("theme").HasMaxLength(10).IsRequired().HasDefaultValue("system");
        e.Property(s => s.Language).HasColumnName("language").HasMaxLength(5).IsRequired().HasDefaultValue("uk");
        e.Property(s => s.TimeZone).HasColumnName("time_zone").HasMaxLength(64).IsRequired().HasDefaultValue("Europe/Kyiv");
        e.Property(s => s.StartPage).HasColumnName("start_page").HasMaxLength(200);
        e.Property(s => s.SidebarCollapsed).HasColumnName("sidebar_collapsed").HasDefaultValue(false);
        e.Property(s => s.PageSize).HasColumnName("page_size").HasDefaultValue(50);
        e.Property(s => s.NotificationsEnabled).HasColumnName("notifications_enabled").HasDefaultValue(true).HasSentinel(true);
        e.Property(s => s.AiModel).HasColumnName("ai_model").HasMaxLength(100);
        e.Property(s => s.Extra).HasColumnName("extra");
        e.Property(s => s.UpdatedAt).HasColumnName("updated_at").HasDefaultValueSql("SYSUTCDATETIME()");
    }
}
