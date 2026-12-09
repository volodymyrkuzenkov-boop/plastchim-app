using System.Text;
using Microsoft.AnalysisServices.AdomdClient;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;

namespace Plastchim.Api.Olap;

/// <summary>
/// Робота з SSAS (Multidimensional) через ADOMD.NET: метадані кубів, елементи вимірів, MDX-запити для зведеної таблиці.
/// Підключення — від Windows-облікового запису процесу (на IIS — пул застосунку), без паролів у конфігу.
///
/// Безпека MDX: усі назви кубів/полів/показників/елементів, що потрапляють у запит, спершу перевіряються
/// за метаданими куба (тобто беруться з сервера, а не з тексту користувача).
/// </summary>
public class OlapService(IOptions<OlapOptions> options, IMemoryCache cache, ILogger<OlapService> log)
{
    private static readonly TimeSpan CacheTtl = TimeSpan.FromMinutes(10);
    private OlapOptions Opt => options.Value;

    private string[] Servers => Opt.Servers.Length > 0 ? Opt.Servers : [Opt.DefaultServer];

    public OlapConfigResponse GetConfig() => new(Servers, Opt.DefaultServer, Opt.DefaultCatalog);

    // ---------- Підключення ----------

    private string CheckServer(string server)
    {
        var match = Servers.FirstOrDefault(s => s.Equals(server?.Trim(), StringComparison.OrdinalIgnoreCase));
        return match ?? throw new OlapException($"Сервер «{server}» не дозволено. Дозволені: {string.Join(", ", Servers)}");
    }

    private AdomdConnection Open(string server, string? catalog = null)
    {
        server = CheckServer(server);
        var cs = $"Data Source={server};Connect Timeout=15;";
        if (catalog is not null)
        {
            // Каталог — лише з переліку на сервері (не довільний текст у рядку підключення).
            if (!GetCatalogs(server).Contains(catalog, StringComparer.OrdinalIgnoreCase))
                throw new OlapException($"База «{catalog}» не знайдена на сервері {server}");
            cs += $"Catalog={catalog};";
        }
        var conn = new AdomdConnection(cs);
        conn.Open();
        return conn;
    }

    public string[] GetCatalogs(string server)
    {
        server = CheckServer(server);
        return cache.GetOrCreate($"olap:catalogs:{server.ToLowerInvariant()}", e =>
        {
            e.AbsoluteExpirationRelativeToNow = CacheTtl;
            using var conn = Open(server);
            var ds = conn.GetSchemaDataSet(AdomdSchemaGuid.Catalogs, null);
            return ds.Tables[0].Rows.Cast<System.Data.DataRow>()
                .Select(r => (string)r["CATALOG_NAME"])
                .OrderBy(n => n)
                .ToArray();
        })!;
    }

    public CubeInfo[] GetCubes(string server, string catalog)
    {
        using var conn = Open(server, catalog);
        return conn.Cubes.Cast<CubeDef>()
            .Where(c => c.Type == CubeType.Cube)
            .Select(c => new CubeInfo(c.Name, string.IsNullOrWhiteSpace(c.Description) ? null : c.Description, c.LastProcessed))
            .OrderBy(c => c.Name)
            .ToArray();
    }

    // ---------- Метадані ----------

    public CubeFields GetFields(string server, string catalog, string cube)
    {
        var key = $"olap:fields:{server.ToLowerInvariant()}:{catalog.ToLowerInvariant()}:{cube}";
        return cache.GetOrCreate(key, e =>
        {
            e.AbsoluteExpirationRelativeToNow = CacheTtl;
            using var conn = Open(server, catalog);
            var def = conn.Cubes.Find(cube) ?? throw new OlapException($"Куб «{cube}» не знайдено");

            var measures = def.Measures.Cast<Measure>()
                .Where(m => IsTrue(m.Properties.Find("MEASURE_IS_VISIBLE")?.Value))
                .Select(m => new MeasureField(
                    m.UniqueName,
                    m.Caption,
                    m.Properties.Find("MEASUREGROUP_NAME")?.Value as string ?? "Показники",
                    m.DisplayFolder ?? "",
                    m.Properties.Find("DEFAULT_FORMAT_STRING")?.Value as string))
                .ToArray();

            // Поки що лише атрибутні ієрархії з рівнем «(All)»: один рівень = одне поле.
            // Користувацькі ієрархії (Рік → Місяць → День) — наступний крок.
            var dims = def.Dimensions.Cast<Dimension>()
                .Where(d => d.DimensionType != DimensionTypeEnum.Measure)
                .SelectMany(d => d.Hierarchies.Cast<Hierarchy>()
                    .Where(h => h.HierarchyOrigin == HierarchyOrigin.AttributeHierarchy
                                && IsTrue(h.Properties.Find("HIERARCHY_IS_VISIBLE")?.Value ?? true)
                                && h.Levels.Count == 2
                                && h.Levels[0].LevelType == LevelTypeEnum.All)
                    .Select(h => new DimensionField(h.Levels[1].UniqueName, h.UniqueName, h.Caption, d.Caption, h.DisplayFolder ?? "")))
                .ToArray();

            return new CubeFields(def.Name, measures, dims);
        })!;
    }

    private static bool IsTrue(object? v) => v is null || v is true || (v is string s && bool.TryParse(s, out var b) && b);

    public MembersResponse GetMembers(string server, string catalog, string cube, string field)
    {
        var fields = GetFields(server, catalog, cube);
        var dim = fields.Dimensions.FirstOrDefault(d => d.Key == field) ?? throw new OlapException($"Поле «{field}» не знайдено в кубі");
        var key = $"olap:members:{server.ToLowerInvariant()}:{catalog.ToLowerInvariant()}:{cube}:{field}";
        return cache.GetOrCreate(key, e =>
        {
            e.AbsoluteExpirationRelativeToNow = CacheTtl;
            using var conn = Open(server, catalog);
            var def = conn.Cubes.Find(cube)!;
            var level = def.Dimensions.Cast<Dimension>()
                .SelectMany(d => d.Hierarchies.Cast<Hierarchy>())
                .First(h => h.UniqueName == dim.Hierarchy)
                .Levels[1];
            var list = level.GetMembers(0, Opt.MaxMembers + 1);
            var items = list.Cast<Member>().Take(Opt.MaxMembers).Select(m => new MemberItem(m.UniqueName, m.Caption)).ToArray();
            return new MembersResponse(items, list.Count > Opt.MaxMembers);
        })!;
    }

    // ---------- Запит ----------

    public QueryResponse Query(QueryRequest req)
    {
        var fields = GetFields(req.Server, req.Catalog, req.Cube);
        var dimByKey = fields.Dimensions.ToDictionary(d => d.Key);
        var measureKeys = fields.Measures.Select(m => m.Key).ToHashSet();

        var rows = req.Rows.Distinct().ToArray();
        var cols = req.Cols.Where(c => !rows.Contains(c)).Distinct().ToArray();
        var dims = rows.Concat(cols).ToArray();
        var measures = req.Measures.Distinct().ToArray();

        foreach (var f in dims)
            if (!dimByKey.ContainsKey(f)) throw new OlapException($"Поле «{f}» не знайдено в кубі");
        foreach (var m in measures)
            if (!measureKeys.Contains(m)) throw new OlapException($"Показник «{m}» не знайдено в кубі");
        if (measures.Length == 0) throw new OlapException("Додайте хоча б один показник в область «Значення»");
        if (measures.Length > 20) throw new OlapException("Забагато показників (максимум 20)");
        if (dims.Length > 6) throw new OlapException("Забагато полів у рядках і стовпцях (максимум 6)");

        // Фільтри: поле і кожен елемент мають існувати в кубі.
        var filters = new List<(DimensionField Dim, string[] Members)>();
        foreach (var f in req.Filters ?? [])
        {
            if (f.Members.Length == 0) continue;
            if (!dimByKey.TryGetValue(f.Field, out var dim)) throw new OlapException($"Поле фільтра «{f.Field}» не знайдено");
            var known = GetMembers(req.Server, req.Catalog, req.Cube, f.Field).Members.Select(m => m.Key).ToHashSet();
            var bad = f.Members.FirstOrDefault(m => !known.Contains(m));
            if (bad is not null) throw new OlapException($"Елемент фільтра не знайдено: {bad}");
            filters.Add((dim, f.Members.Distinct().ToArray()));
        }

        var mdx = BuildMdx(req.Cube, rows.Select(k => dimByKey[k]).ToArray(), cols.Select(k => dimByKey[k]).ToArray(), measures, filters);

        using var conn = Open(req.Server, req.Catalog);
        using var cmd = new AdomdCommand(mdx, conn) { CommandTimeout = Opt.CommandTimeoutSeconds };
        var started = DateTime.UtcNow;
        var cs = cmd.ExecuteCellSet();
        log.LogInformation("OLAP {Cube}: {Dims} полів, {Measures} показників, {Ms} мс", req.Cube, dims.Length, measures.Length, (DateTime.UtcNow - started).TotalMilliseconds);

        var captions = new Dictionary<string, string>();
        var cells = new List<QueryCell>();
        var truncated = false;

        if (dims.Length == 0)
        {
            cells.Add(new QueryCell([], measures.Select((_, i) => ToNumber(cs.Cells[i].Value)).ToArray()));
        }
        else if (cs.Axes.Count > 1)
        {
            var tuples = cs.Axes[1].Set.Tuples;
            var count = tuples.Count;
            if (count > Opt.MaxRows)
            {
                count = Opt.MaxRows;
                truncated = true;
            }
            for (var r = 0; r < count; r++)
            {
                var t = tuples[r];
                var keys = new string?[dims.Length];
                for (var i = 0; i < dims.Length; i++)
                {
                    var m = t.Members[i];
                    if (m.LevelDepth == 0) continue; // (All) — підсумок
                    keys[i] = m.UniqueName;
                    captions.TryAdd(m.UniqueName, m.Caption);
                }
                var values = new double?[measures.Length];
                for (var c = 0; c < measures.Length; c++) values[c] = ToNumber(cs.Cells[c, r].Value);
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
    /// Фільтри — вкладені підзапити (subselect), тож підсумки враховують фільтр.
    /// </summary>
    private static string BuildMdx(string cube, DimensionField[] rows, DimensionField[] cols, string[] measures, List<(DimensionField Dim, string[] Members)> filters)
    {
        string Leaf(DimensionField d) => $"{d.Key}.Members";
        string All(DimensionField d) => $"{d.Hierarchy}.Levels(0).Members";

        var from = Bracket(cube);
        foreach (var (dim, members) in filters)
            from = $"(SELECT {{{string.Join(", ", members)}}} ON 0 FROM {from})";

        var sb = new StringBuilder();
        sb.Append("SELECT {").Append(string.Join(", ", measures)).Append("} ON COLUMNS");

        if (rows.Length + cols.Length > 0)
        {
            var sets = new List<string>();
            var colModes = cols.Length > 0 ? new[] { false, true } : new[] { false };
            for (var depth = rows.Length; depth >= 0; depth--)
            {
                foreach (var leafCols in colModes)
                {
                    var parts = new List<string>();
                    for (var i = 0; i < rows.Length; i++) parts.Add(i < depth ? Leaf(rows[i]) : All(rows[i]));
                    foreach (var c in cols) parts.Add(leafCols ? Leaf(c) : All(c));
                    sets.Add(string.Join(" * ", parts));
                }
            }
            sb.Append(",\n  NON EMPTY {\n    ").Append(string.Join(",\n    ", sets)).Append("\n  } ON ROWS");
        }

        sb.Append("\nFROM ").Append(from);
        return sb.ToString();
    }
}
