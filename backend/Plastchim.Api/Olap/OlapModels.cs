namespace Plastchim.Api.Olap;

/// <summary>Налаштування OLAP (секція "Olap" в appsettings). Секретів немає: вхід — Windows-обліковий запис процесу.</summary>
public class OlapOptions
{
    /// <summary>Сервери SSAS, до яких дозволено підключатися з UI (інші — відхиляються).</summary>
    /// <remarks>Без значення за замовчуванням: конфіг-біндер дописує масив до наявного, а не замінює.</remarks>
    public string[] Servers { get; set; } = [];
    public string DefaultServer { get; set; } = "teruasrv6";
    public string DefaultCatalog { get; set; } = "main";
    public int CommandTimeoutSeconds { get; set; } = 120;
    /// <summary>Скільки рядків (кортежів) максимум повертати в одному запиті.</summary>
    public int MaxRows { get; set; } = 50_000;
    /// <summary>Скільки елементів максимум віддавати для списку у фільтрі.</summary>
    public int MaxMembers { get; set; } = 5_000;
}

public record OlapConfigResponse(string[] Servers, string DefaultServer, string DefaultCatalog);

public record CubeInfo(string Name, string? Description, DateTime? LastProcessed);

public record MeasureField(string Key, string Title, string Group, string Folder, string? Format);

/// <summary>Поле-вимір = атрибутна ієрархія; Key — унікальне ім'я її рівня (без All).</summary>
public record DimensionField(string Key, string Hierarchy, string Title, string Dimension, string Folder);

public record CubeFields(string Cube, MeasureField[] Measures, DimensionField[] Dimensions);

public record MemberItem(string Key, string Caption);

public record MembersResponse(MemberItem[] Members, bool Truncated);

public record QueryFilter(string Field, string[] Members);

public record QueryRequest(
    string Server,
    string Catalog,
    string Cube,
    string[] Rows,
    string[] Cols,
    string[] Measures,
    QueryFilter[]? Filters);

/// <summary>
/// Рядок результату: K — ключі елементів у порядку Dims (null = «усі», тобто підсумок), V — значення показників.
/// </summary>
public record QueryCell(string?[] K, double?[] V);

public record QueryResponse(
    string[] Dims,
    string[] Measures,
    QueryCell[] Cells,
    Dictionary<string, string> Captions,
    bool Truncated,
    string Mdx);

public class OlapException(string message) : Exception(message);
