using Anthropic;
using Microsoft.EntityFrameworkCore;
using Plastchim.Api;
using Plastchim.Api.Assistant;
using Plastchim.Api.Auth;
using Plastchim.Api.Chat;
using Plastchim.Api.Core.Access;
using Plastchim.Api.Core.Data;
using Plastchim.Api.Data;
using Plastchim.Api.Modules.Reports;
using Plastchim.Api.Olap;

var builder = WebApplication.CreateBuilder(args);

// Основна БД порталу — SQL Server (plastchim_app): хто може заходити, налаштування користувачів.
// Підключення — Windows-автентифікація (локально — ваш обліковий запис, на IIS — пул), без пароля в конфігу.
var portalConnection = builder.Configuration.GetConnectionString("Portal");
if (string.IsNullOrWhiteSpace(portalConnection))
    throw new InvalidOperationException("Не задано ConnectionStrings:Portal (SQL Server, база plastchim_app).");
builder.Services.AddDbContext<PortalDbContext>(o => o.UseSqlServer(portalConnection));
builder.Services.AddScoped<PortalAccess>();
builder.Services.AddScoped<ReportsService>();

// Історія чатів поки — SQLite (файл); далі переїде в PostgreSQL (див. docs/ARCHITECTURE.md).
builder.Services.AddDbContext<ChatDbContext>(o =>
    o.UseSqlite(builder.Configuration.GetConnectionString("Chat") ?? "Data Source=plastchim-chat.db"));

builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddMemoryCache();
builder.Services.AddScoped<Access>();
builder.Services.AddScoped<ChatService>();
builder.Services.AddSingleton<ChatBroadcaster>();
builder.Services.AddSingleton<AssistantQueue>();
builder.Services.AddHostedService<AssistantWorker>();

// Асистент: вибір моделі + виклики Claude. Ключ — змінна середовища ANTHROPIC_API_KEY
// (не в appsettings і не в git). Клієнт створюється лише при першому використанні.
builder.Services.Configure<AssistantOptions>(builder.Configuration.GetSection("Assistant"));
builder.Services.AddSingleton(_ => new AnthropicClient());
builder.Services.AddScoped<ModelRouter>();
builder.Services.AddScoped<ClaudeChat>();

// Автентифікація: корпоративний логін/пароль (AD через LDAP) → JWT у HttpOnly-cookie або Bearer.
builder.Services.Configure<LdapOptions>(builder.Configuration.GetSection("Ldap"));
builder.Services.AddSingleton<LdapAuthenticator>();
builder.Services.AddJwtAuth(builder.Configuration, builder.Environment);
builder.Services.AddAuthorization();

// OLAP (SSAS) для звітів: вхід — Windows-обліковий запис процесу; сервер, база й обов'язкові фільтри — з appsettings.
builder.Services.AddOptions<OlapOptions>()
    .Bind(builder.Configuration.GetSection(OlapOptions.Section))
    .ValidateDataAnnotations()
    .ValidateOnStart();
builder.Services.AddSingleton<OlapService>();

// OpenAPI-документ (/openapi/v1.json) + Swagger UI (/swagger) — лише в Development.
builder.Services.AddApiDocs();

builder.Services.AddSignalR()
    .AddJsonProtocol(o => o.PayloadSerializerOptions.AllowOutOfOrderMetadataProperties = true);

// CORS потрібен лише при прямих запитах з браузера на бекенд. Фронтенд ходить через проксі Next.js
// (той самий сайт), тому cookie працює і на телефоні (Safari блокує cookie між різними сайтами).
var origins = builder.Configuration.GetSection("Cors:Origins").Get<string[]>() ?? ["http://localhost:3000"];
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p
    .WithOrigins(origins)
    .AllowAnyHeader()
    .AllowAnyMethod()
    .AllowCredentials())); // SignalR потребує credentials

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    // Development: таблиці основної БД створюються/оновлюються міграціями при старті.
    // На сервері — вручну SQL-скриптом (README, «Основна БД»), без автоматичних змін схеми.
    if (app.Environment.IsDevelopment())
        scope.ServiceProvider.GetRequiredService<PortalDbContext>().Database.Migrate();

    var db = scope.ServiceProvider.GetRequiredService<ChatDbContext>();
    // Для старту — EnsureCreated. Перед SQL Server перейти на міграції (dotnet ef migrations).
    db.Database.EnsureCreated();
}

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();

if (app.Environment.IsDevelopment()) app.MapApiDocs();

app.MapGet("/health", () => Results.Ok(new { status = "ok" })).WithTags("Service");
app.MapAuthEndpoints();
app.MapOlapEndpoints();
app.MapReportsEndpoints();
app.MapHub<ChatHub>("/hubs/chat");

app.Run();
