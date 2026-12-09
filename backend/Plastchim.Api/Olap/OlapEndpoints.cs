using Microsoft.AnalysisServices.AdomdClient;

namespace Plastchim.Api.Olap;

/// <summary>API для звітів з OLAP-кубів (SSAS). Усе — лише для користувачів, що увійшли.</summary>
public static class OlapEndpoints
{
    public static void MapOlapEndpoints(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/olap").RequireAuthorization().WithTags("OLAP");

        g.MapGet("/config", (OlapService olap) => Results.Ok(olap.GetConfig()));

        g.MapGet("/catalogs", (string server, OlapService olap, ILogger<OlapService> log) =>
            Run(log, () => olap.GetCatalogs(server)));

        g.MapGet("/cubes", (string server, string catalog, OlapService olap, ILogger<OlapService> log) =>
            Run(log, () => olap.GetCubes(server, catalog)));

        g.MapGet("/fields", (string server, string catalog, string cube, OlapService olap, ILogger<OlapService> log) =>
            Run(log, () => olap.GetFields(server, catalog, cube)));

        g.MapGet("/members", (string server, string catalog, string cube, string field, OlapService olap, ILogger<OlapService> log) =>
            Run(log, () => olap.GetMembers(server, catalog, cube, field)));

        g.MapPost("/query", (QueryRequest req, OlapService olap, ILogger<OlapService> log) =>
            Run(log, () => olap.Query(req)));
    }

    /// <summary>ADOMD синхронний — виконуємо у пулі потоків і перетворюємо помилки на зрозумілі відповіді.</summary>
    private static async Task<IResult> Run<T>(ILogger log, Func<T> action)
    {
        try
        {
            return Results.Ok(await Task.Run(action));
        }
        catch (OlapException ex)
        {
            return Results.BadRequest(new { error = ex.Message });
        }
        catch (AdomdConnectionException ex)
        {
            log.LogWarning(ex, "OLAP: сервер недоступний");
            return Results.Problem("Сервер OLAP недоступний або немає доступу", statusCode: 503);
        }
        catch (AdomdErrorResponseException ex)
        {
            // Помилка від SSAS (MDX, права на куб тощо) — текст корисний для налаштування звіту.
            log.LogWarning(ex, "OLAP: помилка запиту");
            return Results.BadRequest(new { error = ex.Message });
        }
    }
}
