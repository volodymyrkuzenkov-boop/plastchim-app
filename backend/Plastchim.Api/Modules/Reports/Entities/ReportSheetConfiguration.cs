using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Plastchim.Api.Modules.Reports.Entities;

public class ReportSheetConfiguration : IEntityTypeConfiguration<ReportSheet>
{
    public void Configure(EntityTypeBuilder<ReportSheet> b)
    {
        b.ToTable("report_sheets", t =>
        {
            t.HasCheckConstraint("ck_report_sheets_layout", "layout IS NULL OR ISJSON(layout) = 1");
            t.HasCheckConstraint("ck_report_sheets_kind", "kind IN ('pivot', 'chart')");
            t.HasCheckConstraint("ck_report_sheets_chart", "chart IS NULL OR ISJSON(chart) = 1");
        });
        b.HasKey(x => x.Id);
        b.Property(x => x.Id).HasColumnName("id");
        b.Property(x => x.ReportId).HasColumnName("report_id");
        b.Property(x => x.Name).HasColumnName("name").HasMaxLength(100).IsRequired();
        b.Property(x => x.SortOrder).HasColumnName("sort_order").HasDefaultValue(0);
        b.Property(x => x.Cube).HasColumnName("cube").HasMaxLength(256);
        b.Property(x => x.Layout).HasColumnName("layout");
        b.Property(x => x.Kind).HasColumnName("kind").HasMaxLength(20).HasDefaultValue(SheetKinds.Pivot).HasSentinel(SheetKinds.Pivot);
        b.Property(x => x.Chart).HasColumnName("chart");
        b.Property(x => x.UpdatedAt).HasColumnName("updated_at").HasDefaultValueSql("SYSUTCDATETIME()");

        b.HasIndex(x => new { x.ReportId, x.SortOrder }).HasDatabaseName("ix_report_sheets_report");
        b.HasOne(x => x.Report).WithMany(r => r.Sheets).HasForeignKey(x => x.ReportId).OnDelete(DeleteBehavior.Cascade);
    }
}
