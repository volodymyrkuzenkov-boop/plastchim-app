using System.ComponentModel.DataAnnotations;

namespace Plastchim.Api.Olap;

/// <summary>Налаштування OLAP (секція "Olap" в appsettings). Секретів немає: вхід — Windows-обліковий запис процесу.</summary>
public class OlapOptions
{
    public const string Section = "Olap";

    /// <summary>Сервер SSAS (ім'я або IP). Користувач його не вибирає — тільки з конфігу.</summary>
    [Required(AllowEmptyStrings = false)]
    public string Server { get; set; } = "";

    /// <summary>База (каталог) SSAS. Інші бази з UI недоступні.</summary>
    [Required(AllowEmptyStrings = false)]
    public string Catalog { get; set; } = "main";

    /// <summary>
    /// Обов'язкові фільтри: діють у кожному кубі, де є ця ієрархія (наприклад, Компанія = 2200).
    /// Поле з такою ієрархією не показується в панелі полів, а обійти фільтр із браузера не можна.
    /// </summary>
    /// <remarks>Без значення за замовчуванням: конфіг-біндер дописує масив до наявного, а не замінює.</remarks>
    public OlapFixedFilter[] FixedFilters { get; set; } = [];

    [Range(5, 3600)]
    public int CommandTimeoutSeconds { get; set; } = 120;

    /// <summary>Скільки рядків (кортежів) максимум повертати в одному запиті.</summary>
    [Range(100, 1_000_000)]
    public int MaxRows { get; set; } = 50_000;

    /// <summary>Скільки елементів максимум віддавати для списку у фільтрі.</summary>
    [Range(10, 100_000)]
    public int MaxMembers { get; set; } = 5_000;
}

/// <summary>Обов'язковий фільтр: ієрархія (наприклад, "[Вимір Компанії].[Компанія]") і ключ елемента ("2200").</summary>
public class OlapFixedFilter
{
    [Required(AllowEmptyStrings = false)]
    public string Hierarchy { get; set; } = "";

    [Required(AllowEmptyStrings = false)]
    public string Key { get; set; } = "";
}

public record OlapConfigResponse(string Server, string Catalog);

public record CubeInfo(string Name, string? Description, DateTime? LastProcessed);

public record MeasureField(string Key, string Title, string Group, string Folder, string? Format);

/// <summary>Поле-вимір = атрибутна ієрархія; Key — унікальне ім'я її рівня (без All).</summary>
public record DimensionField(string Key, string Hierarchy, string Title, string Dimension, string Folder);

/// <summary>Обов'язковий фільтр, що діє в цьому кубі (для показу в UI).</summary>
public record FixedFilterInfo(string Title, string Caption);

public record CubeFields(string Cube, MeasureField[] Measures, DimensionField[] Dimensions, FixedFilterInfo[] Fixed);

public record MemberItem(string Key, string Caption);

public record MembersResponse(MemberItem[] Members, bool Truncated);

public record QueryFilter(string Field, string[] Members);

public record QueryRequest(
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
