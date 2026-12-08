using Microsoft.OpenApi;

namespace Plastchim.Api;

/// <summary>OpenAPI-документ і Swagger UI з кнопкою Authorize (Bearer JWT).</summary>
public static class ApiDocs
{
    const string Bearer = "Bearer";

    public static IServiceCollection AddApiDocs(this IServiceCollection services) =>
        services.AddOpenApi(o => o.AddDocumentTransformer((doc, _, _) =>
        {
            doc.Info.Title = "Plastchim API";
            doc.Info.Description =
                "Вхід: POST /api/auth/login. Swagger UI відкритий на тому ж сайті, тож cookie після входу " +
                "підхоплюється автоматично. Для Bearer — увійдіть з returnToken=true і вставте токен в Authorize.";

            doc.Components ??= new OpenApiComponents();
            doc.Components.SecuritySchemes ??= new Dictionary<string, IOpenApiSecurityScheme>();
            doc.Components.SecuritySchemes[Bearer] = new OpenApiSecurityScheme
            {
                Type = SecuritySchemeType.Http,
                Scheme = "bearer",
                BearerFormat = "JWT",
                Description = "JWT з POST /api/auth/login (returnToken=true)",
            };
            doc.Security = [new OpenApiSecurityRequirement { [new OpenApiSecuritySchemeReference(Bearer, doc)] = [] }];
            return Task.CompletedTask;
        }));

    public static void MapApiDocs(this WebApplication app)
    {
        app.MapOpenApi();
        app.UseSwaggerUI(o =>
        {
            o.SwaggerEndpoint("/openapi/v1.json", "Plastchim API v1");
            o.DocumentTitle = "Plastchim API";
        });
    }
}
