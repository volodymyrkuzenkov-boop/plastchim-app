using Microsoft.EntityFrameworkCore;
using Plastchim.Api.Core.Data.Entities;
using Plastchim.Api.Modules.Reports.Entities;

namespace Plastchim.Api.Core.Data;

/// <summary>
/// Основна БД порталу (SQL Server, внутрішній сервер, база plastchim_app):
/// хто може заходити, налаштування користувачів, звіти тощо. Історії AI тут немає.
/// </summary>
public class PortalDbContext(DbContextOptions<PortalDbContext> options) : DbContext(options)
{
    /// <summary>Простори імен, чиї сутності живуть у цій БД (Core + модулі, що зберігають дані тут).</summary>
    private static readonly string[] EntityNamespaces =
    [
        typeof(AppUser).Namespace!,
        typeof(Report).Namespace!,
    ];

    public DbSet<AppUser> Users => Set<AppUser>();
    public DbSet<UserSettings> UserSettings => Set<UserSettings>();

    // Модуль «Звіти»
    public DbSet<ReportFolder> ReportFolders => Set<ReportFolder>();
    public DbSet<Report> Reports => Set<Report>();
    public DbSet<ReportSheet> ReportSheets => Set<ReportSheet>();
    public DbSet<ReportShare> ReportShares => Set<ReportShare>();
    public DbSet<ReportSheetState> ReportSheetStates => Set<ReportSheetState>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // Конфігурації сутностей лежать поруч із сутностями (IEntityTypeConfiguration<T>).
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(PortalDbContext).Assembly,
            t => EntityNamespaces.Contains(t.Namespace));
    }
}
