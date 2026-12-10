using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Plastchim.Api.Core.Data.Entities;

namespace Plastchim.Api.Modules.Reports.Entities;

public class ReportSheetStateConfiguration : IEntityTypeConfiguration<ReportSheetState>
{
    public void Configure(EntityTypeBuilder<ReportSheetState> b)
    {
        b.ToTable("report_sheet_states", t => t.HasCheckConstraint("ck_report_sheet_states_filters", "filters IS NULL OR ISJSON(filters) = 1"));
        b.HasKey(x => new { x.SheetId, x.UserId });
        b.Property(x => x.SheetId).HasColumnName("sheet_id");
        b.Property(x => x.UserId).HasColumnName("user_id");
        b.Property(x => x.Filters).HasColumnName("filters");
        b.Property(x => x.UpdatedAt).HasColumnName("updated_at").HasDefaultValueSql("SYSUTCDATETIME()");

        b.HasOne<ReportSheet>().WithMany().HasForeignKey(x => x.SheetId).OnDelete(DeleteBehavior.Cascade);
        // Два каскадні шляхи до однієї таблиці SQL Server не дозволяє: стан видаляється разом з аркушем,
        // а записи користувача — сервісом (користувачів не видаляємо, а деактивуємо).
        b.HasOne<AppUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.NoAction);
    }
}
