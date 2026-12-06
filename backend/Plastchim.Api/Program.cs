using Anthropic;
using Microsoft.AspNetCore.Authentication;
using Plastchim.Api.Assistant;
using Microsoft.EntityFrameworkCore;
using Plastchim.Api.Auth;
using Plastchim.Api.Chat;
using Plastchim.Api.Data;

var builder = WebApplication.CreateBuilder(args);

// БД: зараз SQLite (файл). Для SQL Server — UseSqlServer(...) і рядок підключення в appsettings.
builder.Services.AddDbContext<ChatDbContext>(o =>
    o.UseSqlite(builder.Configuration.GetConnectionString("Chat") ?? "Data Source=plastchim-chat.db"));

builder.Services.AddSingleton(TimeProvider.System);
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

// Автентифікація: зараз демо (userId у query). Пізніше — Windows/AD або JWT.
builder.Services.AddAuthentication(DemoUserAuthHandler.SchemeName)
    .AddScheme<AuthenticationSchemeOptions, DemoUserAuthHandler>(DemoUserAuthHandler.SchemeName, null);
builder.Services.AddAuthorization();

builder.Services.AddSignalR()
    .AddJsonProtocol(o => o.PayloadSerializerOptions.AllowOutOfOrderMetadataProperties = true);

var origins = builder.Configuration.GetSection("Cors:Origins").Get<string[]>() ?? ["http://localhost:3000"];
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p
    .WithOrigins(origins)
    .AllowAnyHeader()
    .AllowAnyMethod()
    .AllowCredentials())); // SignalR потребує credentials

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<ChatDbContext>();
    // Для старту — EnsureCreated. Перед SQL Server перейти на міграції (dotnet ef migrations).
    db.Database.EnsureCreated();
    Seed.Run(db);
}

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/health", () => Results.Ok(new { status = "ok" }));
app.MapHub<ChatHub>("/hubs/chat");

app.Run();

