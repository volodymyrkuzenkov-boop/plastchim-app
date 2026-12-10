using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Plastchim.Api.Core.Data;
using Plastchim.Api.Core.Data.Entities;
using Plastchim.Api.Modules.Reports.Contracts;
using Plastchim.Api.Modules.Reports.Entities;

namespace Plastchim.Api.Modules.Reports;

/// <summary>Помилка, яку можна показати користувачу (статус + текст без внутрішніх деталей).</summary>
public class ReportsException(int status, string message) : Exception(message)
{
    public int Status { get; } = status;
}

/// <summary>
/// Логіка звітів і права доступу.
/// Правила: «Особисті» (папки, звіти) бачить тільки автор; спільний звіт бачать ті, кому його надано
/// (користувач або його відділ); структуру, назву й доступ змінює тільки автор; фільтри — у кожного свої.
/// Звіт живе або в «Особистих», або в «Спільних» — не в обох. Перенесення змінює розділ того самого звіту,
/// копіювання створює незалежну копію (без синхронізації з оригіналом).
/// </summary>
public class ReportsService(PortalDbContext db, TimeProvider time)
{
    private const int MaxJsonLength = 64 * 1024;
    private const int MaxSheets = 30;

    /// <summary>Поточний користувач порталу (з таблиці users).</summary>
    public record Me(int Id, string Login, string? Department);

    public async Task<Me> GetMeAsync(string login, CancellationToken ct)
    {
        Me? me = await db.Users.AsNoTracking()
            .Where(u => u.Login == login && u.IsActive)
            .Select(u => new Me(u.Id, u.Login, u.Department))
            .FirstOrDefaultAsync(ct);
        return me ?? throw new ReportsException(StatusCodes.Status403Forbidden, "Доступ до порталу не надано");
    }

    // ───────── Списки ─────────

    public async Task<PersonalTreeDto> GetPersonalAsync(Me me, CancellationToken ct)
    {
        List<FolderDto> folders = await db.ReportFolders.AsNoTracking()
            .Where(f => f.OwnerId == me.Id)
            .OrderBy(f => f.SortOrder).ThenBy(f => f.Name)
            .Select(f => new FolderDto(f.Id, f.ParentId, f.Name, f.SortOrder))
            .ToListAsync(ct);

        List<ReportListItemDto> reports = await ListItems(db.Reports.Where(r => r.OwnerId == me.Id && !r.IsShared), me, ct);
        return new PersonalTreeDto(folders, reports);
    }

    /// <summary>«Спільні»: надані мені (особисто чи відділу) + мої спільні.</summary>
    public Task<List<ReportListItemDto>> GetSharedAsync(Me me, CancellationToken ct) =>
        ListItems(VisibleShared(me), me, ct);

    private IQueryable<Report> VisibleShared(Me me) =>
        db.Reports.Where(r => r.IsShared && (
            r.OwnerId == me.Id ||
            r.Shares.Any(s =>
                (s.Kind == ShareKinds.User && s.Target == me.Login) ||
                (s.Kind == ShareKinds.Department && me.Department != null && s.Target == me.Department))));

    private Task<List<ReportListItemDto>> ListItems(IQueryable<Report> query, Me me, CancellationToken ct) =>
        query.AsNoTracking()
            .Join(db.Users, r => r.OwnerId, u => u.Id, (r, u) => new { r, u })
            .OrderBy(x => x.r.Name)
            .Select(x => new ReportListItemDto(
                x.r.Id, x.r.OwnerId == me.Id ? x.r.FolderId : null, x.r.Name, x.r.Description, x.r.IsShared,
                x.u.Login, x.u.DisplayName, x.r.OwnerId == me.Id, x.r.UpdatedAt))
            .ToListAsync(ct);

    // ───────── Папки ─────────

    public async Task<FolderDto> CreateFolderAsync(Me me, CreateFolderRequest req, CancellationToken ct)
    {
        string name = CleanName(req.Name, 200, "Назва папки");
        if (req.ParentId is int parentId) await OwnFolder(me, parentId, ct);

        ReportFolder folder = new() { OwnerId = me.Id, ParentId = req.ParentId, Name = name, CreatedAt = Now };
        db.ReportFolders.Add(folder);
        await db.SaveChangesAsync(ct);
        return new FolderDto(folder.Id, folder.ParentId, folder.Name, folder.SortOrder);
    }

    public async Task<FolderDto> UpdateFolderAsync(Me me, int id, UpdateFolderRequest req, CancellationToken ct)
    {
        ReportFolder folder = await OwnFolder(me, id, ct);
        if (req.Name is not null) folder.Name = CleanName(req.Name, 200, "Назва папки");

        if (req.MoveToRoot)
        {
            folder.ParentId = null;
        }
        else if (req.ParentId is int parentId && parentId != folder.ParentId)
        {
            await OwnFolder(me, parentId, ct);
            // Не можна перенести папку саму в себе чи у свою підпапку.
            Dictionary<int, int?> parents = await db.ReportFolders.AsNoTracking()
                .Where(f => f.OwnerId == me.Id)
                .ToDictionaryAsync(f => f.Id, f => f.ParentId, ct);
            for (int? cur = parentId; cur is int c; cur = parents.GetValueOrDefault(c))
            {
                if (c == folder.Id) throw new ReportsException(StatusCodes.Status400BadRequest, "Не можна перенести папку у власну підпапку");
            }
            folder.ParentId = parentId;
        }

        await db.SaveChangesAsync(ct);
        return new FolderDto(folder.Id, folder.ParentId, folder.Name, folder.SortOrder);
    }

    /// <summary>Видаляє папку; її підпапки й звіти переходять у батьківську папку (нічого не губиться).</summary>
    public async Task DeleteFolderAsync(Me me, int id, CancellationToken ct)
    {
        ReportFolder folder = await OwnFolder(me, id, ct);
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        await db.ReportFolders.Where(f => f.OwnerId == me.Id && f.ParentId == id)
            .ExecuteUpdateAsync(s => s.SetProperty(f => f.ParentId, folder.ParentId), ct);
        await db.Reports.Where(r => r.OwnerId == me.Id && r.FolderId == id)
            .ExecuteUpdateAsync(s => s.SetProperty(r => r.FolderId, folder.ParentId), ct);
        db.ReportFolders.Remove(folder);
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
    }

    // ───────── Звіти ─────────

    public async Task<ReportDto> CreateReportAsync(Me me, CreateReportRequest req, CancellationToken ct)
    {
        string name = CleanName(req.Name, 200, "Назва звіту");
        if (req.FolderId is int folderId) await OwnFolder(me, folderId, ct);

        DateTime now = Now;
        Report report = new()
        {
            OwnerId = me.Id,
            FolderId = req.FolderId,
            Name = name,
            CreatedAt = now,
            UpdatedAt = now,
            Sheets = [new ReportSheet { Name = "Аркуш 1", UpdatedAt = now }],
        };
        db.Reports.Add(report);
        await db.SaveChangesAsync(ct);
        return await GetReportAsync(me, report.Id, ct);
    }

    public async Task<ReportDto> GetReportAsync(Me me, int id, CancellationToken ct)
    {
        Report report = await db.Reports.AsNoTracking()
            .Include(r => r.Sheets)
            .Include(r => r.Shares)
            .FirstOrDefaultAsync(r => r.Id == id, ct) ?? throw NotFound();

        bool mine = report.OwnerId == me.Id;
        if (!mine && !await VisibleShared(me).AnyAsync(r => r.Id == id, ct)) throw NotFound();

        AppUser owner = await db.Users.AsNoTracking().FirstAsync(u => u.Id == report.OwnerId, ct);
        List<int> sheetIds = report.Sheets.Select(s => s.Id).ToList();
        Dictionary<int, string?> states = await db.ReportSheetStates.AsNoTracking()
            .Where(s => s.UserId == me.Id && sheetIds.Contains(s.SheetId))
            .ToDictionaryAsync(s => s.SheetId, s => s.Filters, ct);

        List<SheetDto> sheets = report.Sheets
            .OrderBy(s => s.SortOrder).ThenBy(s => s.Id)
            .Select(s => new SheetDto(s.Id, s.Name, s.SortOrder, s.Cube, ParseJson(s.Layout), ParseJson(states.GetValueOrDefault(s.Id)), s.Kind, ParseJson(s.Chart)))
            .ToList();

        return new ReportDto(
            report.Id, report.Name, report.Description, report.IsShared, owner.Login, owner.DisplayName,
            CanEdit: mine,
            Shares: mine ? report.Shares.OrderBy(s => s.Kind).ThenBy(s => s.Target).Select(s => new ShareDto(s.Kind, s.Target)).ToList() : null,
            Sheets: sheets);
    }

    public async Task<ReportListItemDto> UpdateReportAsync(Me me, int id, UpdateReportRequest req, CancellationToken ct)
    {
        Report report = await OwnReport(me, id, ct);
        if (req.Name is not null) report.Name = CleanName(req.Name, 200, "Назва звіту");
        if (req.Description is not null) report.Description = req.Description.Trim() is { Length: > 0 } d ? Limit(d, 1000, "Опис") : null;
        if (req.IsShared is bool shared && shared != report.IsShared)
        {
            // Перенесення між «Особистими» і «Спільними»: у «Спільних» папок немає, в «Особисті» — у корінь.
            report.IsShared = shared;
            report.FolderId = null;
        }

        if (req.MoveToRoot) report.FolderId = null;
        else if (req.FolderId is int folderId)
        {
            if (report.IsShared) throw new ReportsException(StatusCodes.Status400BadRequest, "Спільний звіт не лежить у папках");
            await OwnFolder(me, folderId, ct);
            report.FolderId = folderId;
        }

        report.UpdatedAt = Now;
        await db.SaveChangesAsync(ct);
        AppUser owner = await db.Users.AsNoTracking().FirstAsync(u => u.Id == me.Id, ct);
        return new ReportListItemDto(report.Id, report.FolderId, report.Name, report.Description, report.IsShared,
            owner.Login, owner.DisplayName, true, report.UpdatedAt);
    }

    /// <summary>
    /// Незалежна копія звіту (аркуші, куби, макети + мої фільтри) у «Особисті» або «Спільні».
    /// В особисті може скопіювати будь-хто, хто бачить звіт (стає автором копії); у спільні — тільки автор.
    /// Отримувачів копія не успадковує — їх задають окремо.
    /// </summary>
    public async Task<ReportDto> CopyReportAsync(Me me, int id, CopyReportRequest req, CancellationToken ct)
    {
        bool toShared = req.Target?.Trim().ToLowerInvariant() switch
        {
            "shared" => true,
            "personal" => false,
            _ => throw new ReportsException(StatusCodes.Status400BadRequest, "Куди копіювати: personal або shared"),
        };

        Report source = await db.Reports.AsNoTracking().Include(r => r.Sheets).FirstOrDefaultAsync(r => r.Id == id, ct) ?? throw NotFound();
        bool mine = source.OwnerId == me.Id;
        if (!mine && !await VisibleShared(me).AnyAsync(r => r.Id == id, ct)) throw NotFound();
        if (toShared && !mine) throw new ReportsException(StatusCodes.Status403Forbidden, "Скопіювати в спільні може тільки автор");

        string name = string.IsNullOrWhiteSpace(req.Name) ? Limit($"{source.Name} (копія)", 200, "Назва звіту") : CleanName(req.Name, 200, "Назва звіту");
        DateTime now = Now;
        List<ReportSheet> ordered = source.Sheets.OrderBy(s => s.SortOrder).ThenBy(s => s.Id).ToList();
        Report copy = new()
        {
            OwnerId = me.Id,
            Name = name,
            Description = source.Description,
            IsShared = toShared,
            CreatedAt = now,
            UpdatedAt = now,
            Sheets = ordered.Select(s => new ReportSheet { Name = s.Name, SortOrder = s.SortOrder, Cube = s.Cube, Layout = s.Layout, Kind = s.Kind, Chart = s.Chart, UpdatedAt = now }).ToList(),
        };

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        db.Reports.Add(copy);
        await db.SaveChangesAsync(ct);

        // Мої фільтри переносимо на відповідні аркуші копії.
        List<int> sourceIds = ordered.Select(s => s.Id).ToList();
        Dictionary<int, string?> myFilters = await db.ReportSheetStates.AsNoTracking()
            .Where(s => s.UserId == me.Id && sourceIds.Contains(s.SheetId))
            .ToDictionaryAsync(s => s.SheetId, s => s.Filters, ct);
        for (int i = 0; i < ordered.Count; i++)
        {
            if (myFilters.TryGetValue(ordered[i].Id, out string? filters) && filters is not null)
                db.ReportSheetStates.Add(new ReportSheetState { SheetId = copy.Sheets[i].Id, UserId = me.Id, Filters = filters, UpdatedAt = now });
        }
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return await GetReportAsync(me, copy.Id, ct);
    }

    public async Task DeleteReportAsync(Me me, int id, CancellationToken ct)
    {
        Report report = await OwnReport(me, id, ct);
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        // Особисті фільтри інших людей теж ідуть разом з аркушами (каскад report_sheets → report_sheet_states).
        db.Reports.Remove(report);
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
    }

    public async Task<List<ShareDto>> SetSharesAsync(Me me, int id, SetSharesRequest req, CancellationToken ct)
    {
        Report report = await OwnReport(me, id, ct, includeShares: true);
        if (req.Shares.Count > 500) throw new ReportsException(StatusCodes.Status400BadRequest, "Забагато отримувачів");

        HashSet<(string Kind, string Target)> wanted = [];
        foreach (ShareDto s in req.Shares)
        {
            string kind = s.Kind?.Trim().ToLowerInvariant() ?? "";
            if (kind is not (ShareKinds.User or ShareKinds.Department))
                throw new ReportsException(StatusCodes.Status400BadRequest, "Невідомий тип отримувача");
            string target = (s.Target ?? "").Trim();
            if (kind == ShareKinds.User) target = target.ToLowerInvariant();
            if (target.Length is 0 or > 200) throw new ReportsException(StatusCodes.Status400BadRequest, "Некоректний отримувач");
            if (kind == ShareKinds.User && target == me.Login) continue; // собі — не треба
            wanted.Add((kind, target));
        }

        report.Shares.RemoveAll(s => !wanted.Contains((s.Kind, s.Target)));
        DateTime now = Now;
        foreach ((string kind, string target) in wanted)
        {
            if (!report.Shares.Any(s => s.Kind == kind && s.Target == target))
                report.Shares.Add(new ReportShare { Kind = kind, Target = target, CreatedAt = now });
        }
        report.UpdatedAt = now;
        await db.SaveChangesAsync(ct);
        return report.Shares.OrderBy(s => s.Kind).ThenBy(s => s.Target).Select(s => new ShareDto(s.Kind, s.Target)).ToList();
    }

    public async Task<ShareTargetsDto> GetShareTargetsAsync(CancellationToken ct)
    {
        List<ShareUserDto> users = await db.Users.AsNoTracking()
            .Where(u => u.IsActive)
            .OrderBy(u => u.DisplayName ?? u.Login)
            .Select(u => new ShareUserDto(u.Login, u.DisplayName, u.Department))
            .ToListAsync(ct);
        List<string> departments = users
            .Select(u => u.Department)
            .Where(d => !string.IsNullOrWhiteSpace(d))
            .Select(d => d!)
            .Distinct()
            .Order()
            .ToList();
        return new ShareTargetsDto(users, departments);
    }

    // ───────── Аркуші ─────────

    public async Task<SheetDto> CreateSheetAsync(Me me, int reportId, CreateSheetRequest req, CancellationToken ct)
    {
        Report report = await OwnReport(me, reportId, ct, includeSheets: true);
        if (report.Sheets.Count >= MaxSheets) throw new ReportsException(StatusCodes.Status400BadRequest, $"У звіті може бути не більше {MaxSheets} аркушів");

        string name = string.IsNullOrWhiteSpace(req.Name) ? $"Аркуш {report.Sheets.Count + 1}" : CleanName(req.Name, 100, "Назва аркуша");
        DateTime now = Now;
        ReportSheet sheet = new()
        {
            Name = name,
            SortOrder = report.Sheets.Count == 0 ? 0 : report.Sheets.Max(s => s.SortOrder) + 1,
            Kind = CleanKind(req.Kind),
            Chart = req.Chart is JsonElement chart ? SerializeJson(chart, "Діаграма") : null,
            UpdatedAt = now,
        };
        report.Sheets.Add(sheet);
        report.UpdatedAt = now;
        await db.SaveChangesAsync(ct);
        return new SheetDto(sheet.Id, sheet.Name, sheet.SortOrder, null, null, null, sheet.Kind, ParseJson(sheet.Chart));
    }

    public async Task<SheetDto> UpdateSheetAsync(Me me, int sheetId, UpdateSheetRequest req, CancellationToken ct)
    {
        ReportSheet sheet = await OwnSheet(me, sheetId, ct);
        if (req.Name is not null) sheet.Name = CleanName(req.Name, 100, "Назва аркуша");
        if (req.ClearCube) sheet.Cube = null;
        else if (req.Cube is not null) sheet.Cube = CleanName(req.Cube, 256, "Куб");
        if (req.Layout is JsonElement layout) sheet.Layout = SerializeJson(layout, "Макет");
        if (req.Kind is not null) sheet.Kind = CleanKind(req.Kind);
        if (req.Chart is JsonElement chart) sheet.Chart = SerializeJson(chart, "Діаграма");

        DateTime now = Now;
        sheet.UpdatedAt = now;
        sheet.Report!.UpdatedAt = now;
        await db.SaveChangesAsync(ct);
        return new SheetDto(sheet.Id, sheet.Name, sheet.SortOrder, sheet.Cube, ParseJson(sheet.Layout), null, sheet.Kind, ParseJson(sheet.Chart));
    }

    public async Task DeleteSheetAsync(Me me, int sheetId, CancellationToken ct)
    {
        ReportSheet sheet = await OwnSheet(me, sheetId, ct);
        if (await db.ReportSheets.CountAsync(s => s.ReportId == sheet.ReportId, ct) <= 1)
            throw new ReportsException(StatusCodes.Status400BadRequest, "У звіті має лишитися хоча б один аркуш");
        sheet.Report!.UpdatedAt = Now;
        db.ReportSheets.Remove(sheet);
        await db.SaveChangesAsync(ct);
    }

    public async Task ReorderSheetsAsync(Me me, int reportId, ReorderSheetsRequest req, CancellationToken ct)
    {
        Report report = await OwnReport(me, reportId, ct, includeSheets: true);
        if (req.SheetIds.Count != report.Sheets.Count || !report.Sheets.All(s => req.SheetIds.Contains(s.Id)))
            throw new ReportsException(StatusCodes.Status400BadRequest, "Список аркушів не збігається зі звітом");
        foreach (ReportSheet s in report.Sheets) s.SortOrder = req.SheetIds.IndexOf(s.Id);
        report.UpdatedAt = Now;
        await db.SaveChangesAsync(ct);
    }

    /// <summary>Зберігає особисті фільтри аркуша. Може будь-хто, хто бачить звіт.</summary>
    public async Task SaveSheetStateAsync(Me me, int sheetId, SaveSheetStateRequest req, CancellationToken ct)
    {
        int reportId = await db.ReportSheets.Where(s => s.Id == sheetId).Select(s => (int?)s.ReportId).FirstOrDefaultAsync(ct)
            ?? throw NotFound();
        bool visible = await db.Reports.AnyAsync(r => r.Id == reportId && r.OwnerId == me.Id, ct)
            || await VisibleShared(me).AnyAsync(r => r.Id == reportId, ct);
        if (!visible) throw NotFound();

        string? filters = req.Filters is JsonElement f ? SerializeJson(f, "Фільтри") : null;
        ReportSheetState? state = await db.ReportSheetStates.FindAsync([sheetId, me.Id], ct);
        if (state is null)
        {
            db.ReportSheetStates.Add(new ReportSheetState { SheetId = sheetId, UserId = me.Id, Filters = filters, UpdatedAt = Now });
        }
        else
        {
            state.Filters = filters;
            state.UpdatedAt = Now;
        }
        await db.SaveChangesAsync(ct);
    }

    // ───────── Допоміжне ─────────

    private DateTime Now => time.GetUtcNow().UtcDateTime;

    private static ReportsException NotFound() => new(StatusCodes.Status404NotFound, "Звіт не знайдено або немає доступу");

    private async Task<ReportFolder> OwnFolder(Me me, int id, CancellationToken ct) =>
        await db.ReportFolders.FirstOrDefaultAsync(f => f.Id == id && f.OwnerId == me.Id, ct)
        ?? throw new ReportsException(StatusCodes.Status404NotFound, "Папку не знайдено");

    /// <summary>Звіт, який поточний користувач може змінювати (автор). Чужий — як «не знайдено».</summary>
    private async Task<Report> OwnReport(Me me, int id, CancellationToken ct, bool includeSheets = false, bool includeShares = false)
    {
        IQueryable<Report> q = db.Reports;
        if (includeSheets) q = q.Include(r => r.Sheets);
        if (includeShares) q = q.Include(r => r.Shares);
        Report? report = await q.FirstOrDefaultAsync(r => r.Id == id, ct);
        if (report is null) throw NotFound();
        if (report.OwnerId != me.Id) throw new ReportsException(StatusCodes.Status403Forbidden, "Змінювати звіт може тільки автор");
        return report;
    }

    private async Task<ReportSheet> OwnSheet(Me me, int sheetId, CancellationToken ct)
    {
        ReportSheet sheet = await db.ReportSheets.Include(s => s.Report).FirstOrDefaultAsync(s => s.Id == sheetId, ct) ?? throw NotFound();
        if (sheet.Report!.OwnerId != me.Id) throw new ReportsException(StatusCodes.Status403Forbidden, "Змінювати звіт може тільки автор");
        return sheet;
    }

    private static string CleanKind(string? kind) => kind?.Trim().ToLowerInvariant() switch
    {
        null or "" or SheetKinds.Pivot => SheetKinds.Pivot,
        SheetKinds.Chart => SheetKinds.Chart,
        _ => throw new ReportsException(StatusCodes.Status400BadRequest, "Невідомий тип аркуша"),
    };

    private static string CleanName(string? value, int max, string what)
    {
        string v = (value ?? "").Trim();
        if (v.Length == 0) throw new ReportsException(StatusCodes.Status400BadRequest, $"{what}: не може бути порожньою");
        return Limit(v, max, what);
    }

    private static string Limit(string v, int max, string what) =>
        v.Length <= max ? v : throw new ReportsException(StatusCodes.Status400BadRequest, $"{what}: не довше {max} символів");

    private static string? SerializeJson(JsonElement value, string what)
    {
        if (value.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined) return null;
        if (value.ValueKind != JsonValueKind.Object) throw new ReportsException(StatusCodes.Status400BadRequest, $"{what}: очікується об'єкт");
        string json = value.GetRawText();
        return json.Length <= MaxJsonLength ? json : throw new ReportsException(StatusCodes.Status400BadRequest, $"{what}: завеликий");
    }

    private static JsonElement? ParseJson(string? json)
    {
        if (string.IsNullOrEmpty(json)) return null;
        using JsonDocument doc = JsonDocument.Parse(json);
        return doc.RootElement.Clone();
    }
}
