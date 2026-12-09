using System.Text;
using Microsoft.AnalysisServices.AdomdClient;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;

namespace Plastchim.Api.Olap;

/// <summary>
/// Робота з SSAS (Multidimensional) через ADOMD.NET: метадані кубів, елементи вимірів, MDX-запити для зведеної таблиці.
/// Сервер і база — тільки з конфігу. Підключення — від Windows-облікового запису процесу (на IIS — пул застосунку).
///
/// Безпека MDX: усі назви кубів/полів/показників/елементів, що потрапляють у запит, спершу перевіряються
/// за метаданими куба (тобто беруться з сервера, а не з тексту користувача).
/// Обов'язкові фільтри (Компанія/Завод = 2200) додаються до кожного запиту на бекенді.
/// </summary>
public class OlapService(IOptions<OlapOptions> options, IMemoryCache cache, ILogger<OlapService> log)
{
    private static readonly TimeSpan CacheTtl = TimeSpan.FromMinutes(10);
    private OlapOptions Opt => options.Value;

    /// <summary>Повні метадані куба (разом із прихованими полями обов'язкових фільтрів).</summary>
    private sealed record CubeMeta(CubeFields Public, string[] FixedMembers);

    public OlapConfigResponse GetConfig() => new(Opt.Server, Opt.Catalog);

    // ---------- Підключення ----------

    private AdomdConnection Open()
    {
        AdomdConnection conn = new($"Data Source={Opt.Server};Catalog={Opt.Catalog};Connect Timeout=15;");
        conn.Open();
        return conn;
    }

    public CubeInfo[] GetCubes()
    {
        return cache.GetOrCreate("olap:cubes", e =>
        {
            e.AbsoluteExpirationRelativeToNow = CacheTtl;
            using AdomdConnection conn = Open();
            return conn.Cubes.Cast<CubeDef>()
                .Where(c => c.Type == CubeType.Cube)
                .Select(c => new CubeInfo(c.Name, string.IsNullOrWhiteSpace(c.Description) ? null : c.Description, c.LastProcessed))
                .OrderBy(c => c.Name)
                .ToArray();
        })!;
    }

    // ---------- Метадані ----------

    public CubeFields GetFields(string cube) => GetMeta(cube).Public;

    private CubeMeta GetMeta(string cube)
    {
        // Назву куба перевіряємо за списком із сервера (і вона ж — ключ кешу).
        string name = GetCubes().FirstOrDefault(c => c.Name == cube)?.Name ?? throw new OlapException($"Куб «{cube}» не знайдено");
        return cache.GetOrCreate($"olap:meta:{name}", e =>
        {
            e.AbsoluteExpirationRelativeToNow = CacheTtl;
            using AdomdConnection conn = Open();
            CubeDef def = conn.Cubes.Find(name) ?? throw new OlapException($"Куб «{name}» не знайдено");

            MeasureField[] measures = def.Measures.Cast<Measure>()
                .Where(m => IsTrue(m.Properties.Find("MEASURE_IS_VISIBLE")?.Value))
                .Select(m => new MeasureField(
                    m.UniqueName,
                    m.Caption,
                    m.Properties.Find("MEASUREGROUP_NAME")?.Value as string ?? "Показники",
                    m.DisplayFolder ?? "",
                    m.Properties.Find("DEFAULT_FORMAT_STRING")?.Value as string))
                .ToArray();

            Hierarchy[] hierarchies = def.Dimensions.Cast<Dimension>()
                .Where(d => d.DimensionType != DimensionTypeEnum.Measure)
                .SelectMany(d => d.Hierarchies.Cast<Hierarchy>())
                .ToArray();

            // Обов'язкові фільтри, що стосуються цього куба. Елемент має існувати — інакше відмовляємо
            // (краще помилка, ніж дані всіх компаній).
            List<FixedFilterInfo> fixedInfo = [];
            List<string> fixedMembers = [];
            HashSet<string> fixedHierarchies = new(StringComparer.OrdinalIgnoreCase);
            foreach (OlapFixedFilter f in Opt.FixedFilters)
            {
                Hierarchy? h = hierarchies.FirstOrDefault(x => x.UniqueName.Equals(f.Hierarchy, StringComparison.OrdinalIgnoreCase));
                if (h is null) continue;
                string memberName = $"{h.UniqueName}.&[{f.Key.Replace("]", "]]")}]";
                Member member = FindMember(def, memberName)
                    ?? throw new OlapException($"Обов'язковий фільтр: елемент {memberName} не знайдено в кубі «{name}». Перевірте Olap:FixedFilters.");
                fixedHierarchies.Add(h.UniqueName);
                fixedMembers.Add(member.UniqueName);
                fixedInfo.Add(new FixedFilterInfo(h.Caption, member.Caption));
            }

            // Поки що лише атрибутні ієрархії з рівнем «(All)»: один рівень = одне поле.
            // Поля обов'язкових фільтрів не показуємо: вони завжди зафіксовані.
            DimensionField[] dims = def.Dimensions.Cast<Dimension>()
                .Where(d => d.DimensionType != DimensionTypeEnum.Measure)
                .SelectMany(d => d.Hierarchies.Cast<Hierarchy>()
                    .Where(h => h.HierarchyOrigin == HierarchyOrigin.AttributeHierarchy
                                && IsTrue(h.Properties.Find("HIERARCHY_IS_VISIBLE")?.Value ?? true)
                                && h.Levels.Count == 2
                                && h.Levels[0].LevelType == LevelTypeEnum.All
                                && !fixedHierarchies.Contains(h.UniqueName))
                    .Select(h => new DimensionField(h.Levels[1].UniqueName, h.UniqueName, h.Caption, d.Caption, h.DisplayFolder ?? "")))
                .ToArray();

            return new CubeMeta(new CubeFields(def.Name, measures, dims, fixedInfo.ToArray()), fixedMembers.ToArray());
        })!;
    }

    private Member? FindMember(CubeDef def, string uniqueName)
    {
        try
        {
            return def.GetSchemaObject(SchemaObjectType.ObjectTypeMember, uniqueName) as Member;
        }
        catch (AdomdException ex)
        {
            log.LogWarning(ex, "OLAP: елемент {Member} не знайдено", uniqueName);
            return null;
        }
    }

    private static bool IsTrue(object? v) => v is null || v is true || (v is string s && bool.TryParse(s, out bool b) && b);

    public MembersResponse GetMembers(string cube, string field)
    {
        CubeFields fields = GetFields(cube);
        DimensionField dim = fields.Dimensions.FirstOrDefault(d => d.Key == field) ?? throw new OlapException($"Поле «{field}» не знайдено в кубі");
        return cache.GetOrCreate($"olap:members:{fields.Cube}:{field}", e =>
        {
            e.AbsoluteExpirationRelativeToNow = CacheTtl;
            using AdomdConnection conn = Open();
            CubeDef def = conn.Cubes.Find(fields.Cube)!;
            Level level = def.Dimensions.Cast<Dimension>()
                .SelectMany(d => d.Hierarchies.Cast<Hierarchy>())
                .First(h => h.UniqueName == dim.Hierarchy)
                .Levels[1];
            MemberCollection list = level.GetMembers(0, Opt.MaxMembers + 1);
            MemberItem[] items = list.Cast<Member>().Take(Opt.MaxMembers).Select(m => new MemberItem(m.UniqueName, m.Caption)).ToArray();
            return new MembersResponse(items, list.Count > Opt.MaxMembers);
        })!;
    }

    // ---------- Запит ----------

    public QueryResponse Query(QueryRequest req)
    {
        CubeMeta meta = GetMeta(req.Cube);
        CubeFields fields = meta.Public;
        Dictionary<string, DimensionField> dimByKey = fields.Dimensions.ToDictionary(d => d.Key);
        HashSet<string> measureKeys = fields.Measures.Select(m => m.Key).ToHashSet();

        string[] rows = req.Rows.Distinct().ToArray();
        string[] cols = req.Cols.Where(c => !rows.Contains(c)).Distinct().ToArray();
        string[] dims = rows.Concat(cols).ToArray();
        string[] measures = req.Measures.Distinct().ToArray();

        foreach (string f in dims)
            if (!dimByKey.ContainsKey(f)) throw new OlapException($"Поле «{f}» не знайдено в кубі");
        foreach (string m in measures)
            if (!measureKeys.Contains(m)) throw new OlapException($"Показник «{m}» не знайдено в кубі");
        if (measures.Length == 0) throw new OlapException("Додайте хоча б один показник в область «Значення»");
        if (measures.Length > 20) throw new OlapException("Забагато показників (максимум 20)");
        if (dims.Length > 6) throw new OlapException("Забагато полів у рядках і стовпцях (максимум 6)");

        // Фільтри користувача: поле і кожен елемент мають існувати в кубі (поля обов'язкових фільтрів сюди не потрапляють).
        List<string[]> filters = [];
        foreach (QueryFilter f in req.Filters ?? [])
        {
            if (f.Members.Length == 0) continue;
            if (!dimByKey.ContainsKey(f.Field)) throw new OlapException($"Поле фільтра «{f.Field}» не знайдено");
            HashSet<string> known = GetMembers(fields.Cube, f.Field).Members.Select(m => m.Key).ToHashSet();
            string? bad = f.Members.FirstOrDefault(m => !known.Contains(m));
            if (bad is not null) throw new OlapException($"Елемент фільтра не знайдено: {bad}");
            filters.Add(f.Members.Distinct().ToArray());
        }

        string mdx = BuildMdx(fields.Cube, rows.Select(k => dimByKey[k]).ToArray(), cols.Select(k => dimByKey[k]).ToArray(), measures, meta.FixedMembers, filters);

        using AdomdConnection conn = Open();
        using AdomdCommand cmd = new(mdx, conn) { CommandTimeout = Opt.CommandTimeoutSeconds };
        DateTime started = DateTime.UtcNow;
        CellSet cs = cmd.ExecuteCellSet();
        log.LogInformation("OLAP {Cube}: {Dims} полів, {Measures} показників, {Ms} мс", fields.Cube, dims.Length, measures.Length, (DateTime.UtcNow - started).TotalMilliseconds);

        Dictionary<string, string> captions = [];
        List<QueryCell> cells = [];
        bool truncated = false;

        if (dims.Length == 0)
        {
            cells.Add(new QueryCell([], measures.Select((_, i) => ToNumber(cs.Cells[i].Value)).ToArray()));
        }
        else if (cs.Axes.Count > 1)
        {
            TupleCollection tuples = cs.Axes[1].Set.Tuples;
            int count = tuples.Count;
            if (count > Opt.MaxRows)
            {
                count = Opt.MaxRows;
                truncated = true;
            }
            for (int r = 0; r < count; r++)
            {
                Microsoft.AnalysisServices.AdomdClient.Tuple t = tuples[r];
                string?[] keys = new string?[dims.Length];
                for (int i = 0; i < dims.Length; i++)
                {
                    Member m = t.Members[i];
                    if (m.LevelDepth == 0) continue; // (All) — підсумок
                    keys[i] = m.UniqueName;
                    captions.TryAdd(m.UniqueName, m.Caption);
                }
                double?[] values = new double?[measures.Length];
                for (int c = 0; c < measures.Length; c++) values[c] = ToNumber(cs.Cells[c, r].Value);
                cells.Add(new QueryCell(keys, values));
            }
        }

        return new QueryResponse(dims, measures, cells.ToArray(), captions, truncated, mdx);
    }

    private static double? ToNumber(object? v) => v switch
    {
        null => null,
        double d => d,
        float f => f,
        decimal m => (double)m,
        int i => i,
        long l => l,
        short s => s,
        byte b => b,
        _ => null, // дати, рядки тощо — поки не показуємо
    };

    private static string Bracket(string name) => "[" + name.Replace("]", "]]") + "]";

    /// <summary>
    /// Будує MDX так, щоб SSAS сам порахував усі проміжні підсумки (як Excel):
    /// для кожного префікса полів рядків — листові елементи + «(All)» для решти; стовпці — або всі «(All)», або всі листові.
    /// Фільтри — вкладені підзапити (subselect), тож підсумки враховують фільтр. Обов'язкові фільтри — найглибше.
    /// </summary>
    private static string BuildMdx(string cube, DimensionField[] rows, DimensionField[] cols, string[] measures, string[] fixedMembers, List<string[]> filters)
    {
        string Leaf(DimensionField d) => $"{d.Key}.Members";
        string All(DimensionField d) => $"{d.Hierarchy}.Levels(0).Members";

        string from = Bracket(cube);
        foreach (string member in fixedMembers)
            from = $"(SELECT {{{member}}} ON 0 FROM {from})";
        foreach (string[] members in filters)
            from = $"(SELECT {{{string.Join(", ", members)}}} ON 0 FROM {from})";

        StringBuilder sb = new();
        sb.Append("SELECT {").Append(string.Join(", ", measures)).Append("} ON COLUMNS");

        if (rows.Length + cols.Length > 0)
        {
            List<string> sets = [];
            bool[] colModes = cols.Length > 0 ? [false, true] : [false];
            for (int depth = rows.Length; depth >= 0; depth--)
            {
                foreach (bool leafCols in colModes)
                {
                    List<string> parts = [];
                    for (int i = 0; i < rows.Length; i++) parts.Add(i < depth ? Leaf(rows[i]) : All(rows[i]));
                    foreach (DimensionField c in cols) parts.Add(leafCols ? Leaf(c) : All(c));
                    sets.Add(string.Join(" * ", parts));
                }
            }
            sb.Append(",\n  NON EMPTY {\n    ").Append(string.Join(",\n    ", sets)).Append("\n  } ON ROWS");
        }

        sb.Append("\nFROM ").Append(from);
        return sb.ToString();
    }
}
