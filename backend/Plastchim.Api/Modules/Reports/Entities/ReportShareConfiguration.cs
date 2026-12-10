using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Plastchim.Api.Modules.Reports.Entities;

public class ReportShareConfiguration : IEntityTypeConfiguration<ReportShare>
{
    public void Configure(EntityTypeBuilder<ReportShare> b)
    {
        b.ToTable("report_shares", t => t.HasCheckConstraint("ck_report_shares_kind", "kind IN ('user', 'department')"));
        b.HasKey(x => new { x.ReportId, x.Kind, x.Target });
        b.Property(x => x.ReportId).HasColumnName("report_id");
        b.Property(x => x.Kind).HasColumnName("kind").HasMaxLength(20);
        b.Property(x => x.Target).HasColumnName("target").HasMaxLength(200);
        b.Property(x => x.CreatedAt).HasColumnName("created_at").HasDefaultValueSql("SYSUTCDATETIME()");

        // Пошук «що надано мені»: за логіном або відділом.
        b.HasIndex(x => new { x.Kind, x.Target }).HasDatabaseName("ix_report_shares_target");
        b.HasOne(x => x.Report).WithMany(r => r.Shares).HasForeignKey(x => x.ReportId).OnDelete(DeleteBehavior.Cascade);
    }
}
