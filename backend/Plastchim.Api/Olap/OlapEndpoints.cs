using Microsoft.AnalysisServices.AdomdClient;

namespace Plastchim.Api.Olap;

/// <summary>API для звітів з OLAP-кубів (SSAS). Усе — лише для користувачів, що увійшли. Сервер і база — з конфігу.</summary>
public static class OlapEndpoints
{
    public static void MapOlapEndpoints(this IEndpointRouteBuilder app)
    {
        RouteGroupBuilder g = app.MapGroup("/api/olap").RequireAuthorization().WithTags("OLAP");

        g.MapGet("/config", (OlapService olap) => Results.Ok(olap.GetConfig()));

        g.MapGet("/cubes", (OlapService olap, ILogger<OlapService> log) =>
            Run(log, olap.GetCubes));

        g.MapGet("/fields", (string cube, OlapService olap, ILogger<OlapService> log) =>
            Run(log, () => olap.GetFields(cube)));

        g.MapGet("/members", (string cube, string field, OlapService olap, ILogger<OlapService> log) =>
            Run(log, () => olap.GetMembers(cube, field)));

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
