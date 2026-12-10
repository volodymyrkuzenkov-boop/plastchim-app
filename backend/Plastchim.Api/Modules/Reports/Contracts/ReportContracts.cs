using System.Text.Json;

namespace Plastchim.Api.Modules.Reports.Contracts;

// DTO модуля «Звіти». Сутності БД назовні не віддаються.

public record FolderDto(int Id, int? ParentId, string Name, int SortOrder);

public record ReportListItemDto(
    int Id,
    int? FolderId,
    string Name,
    string? Description,
    bool IsShared,
    string OwnerLogin,
    string? OwnerName,
    bool IsMine,
    DateTime UpdatedAt);

/// <summary>«Особисті»: папки й звіти поточного користувача.</summary>
public record PersonalTreeDto(List<FolderDto> Folders, List<ReportListItemDto> Reports);

public record ShareDto(string Kind, string Target);

public record SheetDto(int Id, string Name, int SortOrder, string? Cube, JsonElement? Layout, JsonElement? Filters, string Kind, JsonElement? Chart);

public record ReportDto(
    int Id,
    string Name,
    string? Description,
    bool IsShared,
    string OwnerLogin,
    string? OwnerName,
    // true — поточний користувач може змінювати структуру (зараз — тільки автор)
    bool CanEdit,
    // кому надано доступ (тільки для автора)
    List<ShareDto>? Shares,
    List<SheetDto> Sheets);

/// <summary>Кандидати для «Надати доступ»: користувачі порталу й відділи.</summary>
public record ShareTargetsDto(List<ShareUserDto> Users, List<string> Departments);
public record ShareUserDto(string Login, string? Name, string? Department);

// Запити

public record CreateFolderRequest(string Name, int? ParentId);
public record UpdateFolderRequest(string? Name, int? ParentId, bool MoveToRoot = false);

public record CreateReportRequest(string Name, int? FolderId);
public record UpdateReportRequest(string? Name, string? Description, int? FolderId, bool MoveToRoot = false, bool? IsShared = null);

/// <summary>Target: "personal" або "shared".</summary>
public record CopyReportRequest(string Target, string? Name);

/// <summary>Kind: "pivot" (зведена таблиця) або "chart"; Chart — налаштування діаграми.</summary>
public record CreateSheetRequest(string? Name, string? Kind = null, JsonElement? Chart = null);
public record UpdateSheetRequest(string? Name, string? Cube, bool ClearCube = false, JsonElement? Layout = null, string? Kind = null, JsonElement? Chart = null);
public record ReorderSheetsRequest(List<int> SheetIds);

public record SaveSheetStateRequest(JsonElement? Filters);
public record SetSharesRequest(List<ShareDto> Shares);
