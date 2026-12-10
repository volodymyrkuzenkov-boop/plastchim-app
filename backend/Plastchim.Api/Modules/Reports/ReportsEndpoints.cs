using System.Security.Claims;
using Plastchim.Api.Auth;
using Plastchim.Api.Modules.Reports.Contracts;

namespace Plastchim.Api.Modules.Reports;

/// <summary>
/// API модуля «Звіти»: особисті папки й звіти, спільні звіти, аркуші (вкладки) і особисті фільтри.
/// Користувач — завжди з claims (sub), права перевіряє <see cref="ReportsService"/>.
/// </summary>
public static class ReportsEndpoints
{
    public static IEndpointRouteBuilder MapReportsEndpoints(this IEndpointRouteBuilder app)
    {
        RouteGroupBuilder g = app.MapGroup("/api/reports").RequireAuthorization().WithTags("Reports");

        g.MapGet("/personal", (ClaimsPrincipal u, ReportsService s, CancellationToken ct) =>
            Run(u, s, ct, me => s.GetPersonalAsync(me, ct)));
        g.MapGet("/shared", (ClaimsPrincipal u, ReportsService s, CancellationToken ct) =>
            Run(u, s, ct, me => s.GetSharedAsync(me, ct)));
        g.MapGet("/share-targets", (ClaimsPrincipal u, ReportsService s, CancellationToken ct) =>
            Run(u, s, ct, _ => s.GetShareTargetsAsync(ct)));

        // Папки (тільки свої)
        g.MapPost("/folders", (CreateFolderRequest req, ClaimsPrincipal u, ReportsService s, CancellationToken ct) =>
            Run(u, s, ct, me => s.CreateFolderAsync(me, req, ct)));
        g.MapPatch("/folders/{id:int}", (int id, UpdateFolderRequest req, ClaimsPrincipal u, ReportsService s, CancellationToken ct) =>
            Run(u, s, ct, me => s.UpdateFolderAsync(me, id, req, ct)));
        g.MapDelete("/folders/{id:int}", (int id, ClaimsPrincipal u, ReportsService s, CancellationToken ct) =>
            Run(u, s, ct, me => s.DeleteFolderAsync(me, id, ct)));

        // Звіти
        g.MapPost("/", (CreateReportRequest req, ClaimsPrincipal u, ReportsService s, CancellationToken ct) =>
            Run(u, s, ct, me => s.CreateReportAsync(me, req, ct)));
        g.MapGet("/{id:int}", (int id, ClaimsPrincipal u, ReportsService s, CancellationToken ct) =>
            Run(u, s, ct, me => s.GetReportAsync(me, id, ct)));
        g.MapPatch("/{id:int}", (int id, UpdateReportRequest req, ClaimsPrincipal u, ReportsService s, CancellationToken ct) =>
            Run(u, s, ct, me => s.UpdateReportAsync(me, id, req, ct)));
        g.MapDelete("/{id:int}", (int id, ClaimsPrincipal u, ReportsService s, CancellationToken ct) =>
            Run(u, s, ct, me => s.DeleteReportAsync(me, id, ct)));
        g.MapPost("/{id:int}/copy", (int id, CopyReportRequest req, ClaimsPrincipal u, ReportsService s, CancellationToken ct) =>
            Run(u, s, ct, me => s.CopyReportAsync(me, id, req, ct)));
        g.MapPut("/{id:int}/shares", (int id, SetSharesRequest req, ClaimsPrincipal u, ReportsService s, CancellationToken ct) =>
            Run(u, s, ct, me => s.SetSharesAsync(me, id, req, ct)));

        // Аркуші (вкладки внизу звіту)
        g.MapPost("/{id:int}/sheets", (int id, CreateSheetRequest req, ClaimsPrincipal u, ReportsService s, CancellationToken ct) =>
            Run(u, s, ct, me => s.CreateSheetAsync(me, id, req, ct)));
        g.MapPut("/{id:int}/sheets/order", (int id, ReorderSheetsRequest req, ClaimsPrincipal u, ReportsService s, CancellationToken ct) =>
            Run(u, s, ct, me => s.ReorderSheetsAsync(me, id, req, ct)));
        g.MapPatch("/sheets/{sheetId:int}", (int sheetId, UpdateSheetRequest req, ClaimsPrincipal u, ReportsService s, CancellationToken ct) =>
            Run(u, s, ct, me => s.UpdateSheetAsync(me, sheetId, req, ct)));
        g.MapDelete("/sheets/{sheetId:int}", (int sheetId, ClaimsPrincipal u, ReportsService s, CancellationToken ct) =>
            Run(u, s, ct, me => s.DeleteSheetAsync(me, sheetId, ct)));
        g.MapPut("/sheets/{sheetId:int}/state", (int sheetId, SaveSheetStateRequest req, ClaimsPrincipal u, ReportsService s, CancellationToken ct) =>
            Run(u, s, ct, me => s.SaveSheetStateAsync(me, sheetId, req, ct)));

        return app;
    }

    private static async Task<IResult> Run<T>(ClaimsPrincipal user, ReportsService s, CancellationToken ct, Func<ReportsService.Me, Task<T>> action)
    {
        try
        {
            ReportsService.Me me = await s.GetMeAsync(Login(user), ct);
            return Results.Ok(await action(me));
        }
        catch (ReportsException ex)
        {
            return Results.Problem(ex.Message, statusCode: ex.Status);
        }
    }

    private static async Task<IResult> Run(ClaimsPrincipal user, ReportsService s, CancellationToken ct, Func<ReportsService.Me, Task> action)
    {
        try
        {
            ReportsService.Me me = await s.GetMeAsync(Login(user), ct);
            await action(me);
            return Results.NoContent();
        }
        catch (ReportsException ex)
        {
            return Results.Problem(ex.Message, statusCode: ex.Status);
        }
    }

    private static string Login(ClaimsPrincipal user) =>
        user.FindFirstValue(AuthClaims.UserId) ?? throw new ReportsException(StatusCodes.Status401Unauthorized, "Не виконано вхід");
}
