# Архітектура бекенду Plastchim Portal

> **Статус: чернетка для обговорення.** Код ще не перенесено в цю структуру.
> Після погодження: перенесення (розділ 10) → короткі правила в `CLAUDE.md`.

## 1. Мета

Портал буде рости: звіти OLAP, AI-асистент, SAP (дебітори тощо), згодом сервіси й обрахунки для «Планування».
Потрібна структура, у якій:

- нову область можна додати, не чіпаючи інших (крім одного рядка в `Program.cs`);
- усе, що стосується однієї області, лежить в одній теці, як модуль у NestJS;
- спільні речі (вхід, права, меню, помилки, конфіги) зроблені один раз і однаково для всіх.

## 2. Підхід: модульний моноліт

**Один застосунок `Plastchim.Api`**, поділений на **модулі за предметними областями** (вертикальні зрізи),
а не на технічні шари.

```
❌ Шари по всьому проєкту              ✅ Модулі (як у NestJS)
Controllers/OlapController.cs          Modules/Olap/OlapEndpoints.cs
Services/OlapService.cs                Modules/Olap/OlapService.cs
Models/OlapModels.cs                   Modules/Olap/Contracts/…
                                       Modules/Olap/OlapModule.cs
```

**Чому не Clean Architecture** (окремі проєкти Domain / Application / Infrastructure / Api): на нашому масштабі
кожна дрібна фіча зачіпає 4 проєкти, а користі від цієї ізоляції мало. Модуль, який виросте, потім легко
винести в окремий проєкт (`Plastchim.Modules.Sap.csproj`): межі вже будуть проведені.

### NestJS → ASP.NET Core

| NestJS | У нас |
|---|---|
| `@Module({ providers, controllers })` | `XxxModule.cs`: `AddXxx(builder)` реєструє сервіси, `MapXxx(app)` реєструє маршрути |
| `@Controller('olap')` | `app.MapGroup("/api/olap")` (Minimal API) у `XxxEndpoints.cs` |
| `@Injectable()` service | звичайний клас, зареєстрований у DI (`AddScoped` / `AddSingleton`) |
| DTO + `class-validator` | `record` + DataAnnotations; вбудована валідація Minimal API в .NET 10 (`AddValidation()`) |
| Guard | `RequireAuthorization("політика")` |
| `ConfigModule` / `ConfigService` | `IOptions<T>` + `ValidateOnStart()` |
| Exception filter | спільний обробник помилок → `ProblemDetails` (`Core/Errors`) |
| Interceptor / middleware | middleware або endpoint filter |

## 3. Структура тек

```
backend/Plastchim.Api/
├── Program.cs                  ← тільки збирає Core і модулі (див. розділ 5)
├── appsettings.json            ← без секретів
│
├── Core/                       ← спільне для всіх модулів, без бізнес-логіки
│   ├── CoreModule.cs           ← AddCore() / MapCore()
│   ├── Auth/                   ← LDAP, JWT, cookie, /api/auth/*
│   ├── Access/                 ← ролі, політики, перевірка прав на розділи
│   ├── Menu/                   ← меню порталу з урахуванням прав (/api/menu)
│   ├── Errors/                 ← ProblemDetails, обробка винятків, AppException
│   ├── Data/                   ← PortalDbContext (БД порталу), спільні конвенції EF
│   │   └── Entities/           ← сутності самого Core (User, UserSettings…)
│   ├── Options/                ← хелпери для конфігів (AddOptionsWithValidation)
│   └── ApiDocs/                ← OpenAPI + Swagger (лише Development)
│
└── Modules/
    ├── Olap/                   ← звіти з кубів SSAS
    ├── Chat/                   ← чати, проєкти, SignalR-хаб
    ├── Ai/                     ← Claude: роутер моделей, виклики, черга відповідей
    └── Sap/                    ← (майбутнє) RFC-клієнт, дебітори, …
```

**Core не залежить від модулів.** Модулі можуть використовувати Core, але **не лізуть у внутрішні класи
один одного**. Якщо модулю A щось потрібне від модуля B, B відкриває це через публічний інтерфейс
(див. розділ 8).

## 4. Анатомія модуля

```
Modules/Olap/
├── OlapModule.cs           ← точка входу модуля: DI + маршрути
├── OlapEndpoints.cs        ← HTTP: тільки прийняти запит → викликати сервіс → повернути відповідь
├── OlapService.cs          ← логіка модуля
├── OlapOptions.cs          ← секція "Olap" з appsettings
├── Contracts/              ← DTO API (запити й відповіді), record'и
│   ├── QueryRequest.cs
│   └── QueryResponse.cs
├── Entities/               ← (якщо модуль зберігає дані в БД порталу)
│   ├── SavedReport.cs
│   └── SavedReportConfiguration.cs
└── Internal/               ← (за потреби) допоміжні класи, що не потрібні нікому ззовні
    └── MdxBuilder.cs
```

Великий модуль ділиться на підтеки за фічами (`Modules/Sap/Debtors/`, `Modules/Sap/Orders/`), кожна з тим самим
набором: Endpoints, Service, Contracts.

### Приклад: `OlapModule.cs`

```csharp
namespace Plastchim.Api.Modules.Olap;

/// <summary>Модуль звітів з OLAP-кубів (SSAS).</summary>
public static class OlapModule
{
    public static WebApplicationBuilder AddOlap(this WebApplicationBuilder builder)
    {
        builder.Services.AddOptions<OlapOptions>()
            .Bind(builder.Configuration.GetSection(OlapOptions.Section))
            .ValidateDataAnnotations()
            .ValidateOnStart();          // помилка в конфігу видно при старті, а не на першому запиті

        builder.Services.AddSingleton<OlapService>();
        return builder;
    }

    public static IEndpointRouteBuilder MapOlap(this IEndpointRouteBuilder app)
    {
        RouteGroupBuilder group = app.MapGroup("/api/olap")
            .RequireAuthorization(Policies.Reports)   // права на розділ «Звіти»
            .WithTags("OLAP");

        group.MapGet("/fields", OlapEndpoints.GetFields);
        group.MapPost("/query", OlapEndpoints.Query);
        return app;
    }
}
```

### Приклад: endpoint без логіки

```csharp
internal static class OlapEndpoints
{
    public static async Task<Ok<QueryResponse>> Query(QueryRequest request, OlapService olap, CancellationToken ct)
    {
        QueryResponse result = await olap.QueryAsync(request, ct);
        return TypedResults.Ok(result);
    }
}
```

- Валідація `QueryRequest` (DataAnnotations) і перетворення винятків на `ProblemDetails` робляться
  **централізовано**, тому в endpoint'ах немає `try/catch`.
- Ідентифікатор користувача беремо з claims (`ClaimsPrincipal` → `sub`), **ніколи** з тіла запиту.

## 5. `Program.cs`: тільки збирання

```csharp
WebApplicationBuilder builder = WebApplication.CreateBuilder(args);

builder.AddCore();      // auth, права, меню, помилки, БД порталу, OpenAPI, CORS
builder.AddChat();
builder.AddAi();
builder.AddOlap();

WebApplication app = builder.Build();

app.UseCore();          // помилки → CORS → автентифікація → авторизація

app.MapCore();          // /health, /api/auth, /api/menu, swagger (dev)
app.MapChat();
app.MapOlap();

app.Run();
```

Новий модуль — це два рядки тут. Більше нічого спільного не змінюється.

## 6. Дані

### 6.1 Правило: один DbContext на одну фізичну БД

Не по DbContext'у на модуль, а **по одному на кожну базу даних**:

| БД | Контекст | Підхід |
|---|---|---|
| БД порталу (зараз SQLite, далі SQL Server) | `Core/Data/PortalDbContext` | EF Core, **міграції** |
| SSAS-куби | — | ADOMD.NET у модулі `Olap` |
| SAP | — | RFC-клієнт у модулі `Sap` |
| `manufplan_2200` (Планування) | **поки не чіпаємо** | окреме рішення пізніше |

Зараз контекст називається `ChatDbContext`, хоча в ньому лежить і `User`. Його варто перейменувати на `PortalDbContext`:
це БД порталу, а не чату.

### 6.2 Сутності живуть у своєму модулі

Кожна сутність — **окремий файл у теці `Entities/` свого модуля**, поруч з її конфігурацією EF:

```
Modules/Chat/Entities/
├── Chat.cs
├── ChatConfiguration.cs       ← IEntityTypeConfiguration<Chat>: таблиця, ключі, індекси, зв'язки
├── Message.cs
└── MessageConfiguration.cs
Core/Data/Entities/
├── User.cs
└── UserConfiguration.cs
```

**Чому не одна загальна тека «всі моделі»:** з часом там опиняються сотні файлів, і вже не видно, якому модулю
що належить. Коли сутність лежить у модулі, видалення чи перенесення модуля — це одна тека.

`PortalDbContext` сам збирає всі конфігурації з проєкту, тому новий модуль не править контекст:

```csharp
public class PortalDbContext(DbContextOptions<PortalDbContext> options) : DbContext(options)
{
    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // Підхоплює всі IEntityTypeConfiguration<T> з Core і модулів.
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(PortalDbContext).Assembly);
    }
}
```

Доступ до таблиць — через `db.Set<Chat>()` у сервісі модуля. Можна зробити й `DbSet` у контексті, але тоді
контекст доведеться правити для кожного модуля.

### 6.3 Сутність ≠ DTO

- **Entity** (`Entities/`) — як дані лежать у БД. Назовні через API **не віддається**.
- **Contract / DTO** (`Contracts/`) — що бачить фронтенд. `record`, тільки потрібні поля.
- Перетворення пишемо руками (`chat.ToDto()` або проєкція `Select(c => new ChatDto(...))`). AutoMapper не потрібен.

### 6.4 Міграції

- Зараз — `EnsureCreated()`. Перед переходом на SQL Server: перейти на `dotnet ef migrations` і більше
  `EnsureCreated` не використовувати.
- Міграції — в `Core/Data/Migrations/` (одна історія на одну БД).

## 7. Core: що там і навіщо

### 7.1 Auth (вже є)
LDAP-вхід, JWT у HttpOnly-cookie, `/api/auth/login|logout|me`. Переноситься як є з `Auth/`.

### 7.2 Access: ролі й права
- Ролі (`admin`, `planner`, `manager`, …) — з груп AD або з таблиці порталу (вирішимо окремо).
- Права на розділи — **іменовані політики** (`Policies.Reports`, `Policies.Sap`, `Policies.Admin`), які модулі
  вішають на свої групи маршрутів.
- Права на конкретний ресурс (чат, проєкт) перевіряються в сервісі модуля (як зараз `Chat/Access.cs`).

### 7.3 Menu: меню порталу
Зараз меню захардкоджене у фронтенді (`lib/nav.ts`). Пропоную:
- кожен модуль описує свої пункти меню (назва, шлях, іконка, потрібна політика);
- `GET /api/menu` віддає тільки ті пункти, на які в користувача є права;
- фронтенд малює меню з цієї відповіді.

Приховане меню — це зручність, а не захист: доступ однаково перевіряє бекенд на кожному маршруті.

### 7.4 Errors
- Сервіси кидають `AppException` (наприклад, `NotFound`, `Forbidden`, `Validation` з повідомленням українською).
- Один обробник перетворює його на `ProblemDetails` з правильним HTTP-кодом.
- Непередбачені помилки йдуть у лог з деталями, а клієнт отримує загальне повідомлення без stack trace (Production).

### 7.5 Options
Кожен модуль має свою секцію в `appsettings.json` і свій клас `XxxOptions` з `const string Section`.
Обов'язкові поля позначені `[Required]`, тож помилку в конфігу видно при старті.
Секрети (ключі, паролі) — тільки в user-secrets / змінних пулу IIS (див. `CLAUDE.md`).

## 8. Взаємодія між модулями

- Модуль **не використовує** внутрішні класи іншого модуля (`Internal/`, сервіси, сутності).
- Якщо модулю потрібне щось від іншого, той відкриває **публічний інтерфейс** у своїй теці, наприклад
  `Modules/Sap/ISapDebtors.cs`, і реєструє його в DI.
  - Приклад: AI-асистенту потрібні дані про дебітора → він бере `ISapDebtors`, а не лізе в RFC.
- Спільні дрібниці без бізнес-змісту (форматування, розширення) — у `Core/`.

## 9. Угоди

| Що | Як |
|---|---|
| Namespace | за текою: `Plastchim.Api.Core.Auth`, `Plastchim.Api.Modules.Olap` |
| Маршрути | `/api/<модуль>/<ресурс>`, kebab-case: `/api/sap/debtors`, `/api/olap/query` |
| Файли | один публічний тип — один файл; ім'я файлу = ім'я типу |
| DTO | `record`, суфікси `Request` / `Response` / `Dto` |
| Сервіси | `XxxService`; інтерфейс — тільки якщо потрібен іншим модулям або для підміни в тестах |
| Async | усе з I/O — `async` + `CancellationToken` до самого низу |
| Стиль | явні типи, коментарі й повідомлення українською (як у `CLAUDE.md`) |
| Безпека | кожна група маршрутів — `RequireAuthorization(...)`; SQL — тільки параметри / LINQ; MDX — тільки перевірені за метаданими імена |
| Тести | `backend/Plastchim.Api.Tests` (xUnit): чиста логіка модулів (наприклад, побудова MDX) — без БД і мережі |

### Чек-лист: новий модуль
1. Тека `Modules/<Name>/` з `<Name>Module.cs`, `<Name>Endpoints.cs`, `<Name>Service.cs`, `Contracts/`.
2. Секція в `appsettings.json` (без секретів) + `<Name>Options` з валідацією.
3. `builder.Add<Name>()` і `app.Map<Name>()` у `Program.cs`.
4. Група маршрутів з `RequireAuthorization(<політика>)`.
5. Сутності (якщо є) — `Entities/` + `IEntityTypeConfiguration`; міграція.
6. Пункт меню (коли буде `Core/Menu`).
7. Фронтенд: `app/(portal)/<розділ>/` + `_components/` (як `reports`).

## 10. Перенесення поточного коду

Поведінка й маршрути API **не змінюються**: тільки теки, namespace'и та збирання в `Program.cs`.

| Зараз | Буде |
|---|---|
| `Auth/*` | `Core/Auth/*` |
| `ApiDocs.cs` | `Core/ApiDocs/ApiDocs.cs` |
| `Data/ChatDbContext.cs` | `Core/Data/PortalDbContext.cs` (перейменування) |
| `Data/Entities.cs` (`User`, `Roles`) | `Core/Data/Entities/User.cs`, `Core/Access/Roles.cs` |
| `Data/Entities.cs` (`Project`, `ProjectMember`, `Chat`, `ChatShare`, `Message`) | `Modules/Chat/Entities/*.cs` + конфігурації з `OnModelCreating` |
| `Chat/*` | `Modules/Chat/*` + `ChatModule.cs` |
| `Assistant/*`, `Chat/Assistant.cs` | `Modules/Ai/*` + `AiModule.cs` |
| `Olap/*` | `Modules/Olap/*` + `OlapModule.cs`; DTO → `Contracts/`, побудова MDX → `Internal/MdxBuilder.cs` |
| реєстрації в `Program.cs` | `AddXxx()` / `MapXxx()` у модулях |

Порядок: Core → Chat → Ai → Olap. Після кожного кроку — `dotnet build` і перевірка входу, чату й звітів.

⚠️ Перейменування контексту й перенесення сутностей не повинні міняти **імена таблиць** у SQLite (`EnsureCreated`
уже створив БД). Імена таблиць зафіксуємо явно в конфігураціях (`ToTable("Chats")`), щоб нічого не загубилось.

## 11. Відкриті питання

1. Ролі: з груп AD чи з таблиці порталу (або комбінація: AD — хто ти, таблиця — що можеш)?
2. Меню з бекенду (`/api/menu`) робимо одразу під час перенесення чи пізніше?
3. Коли переходимо з SQLite на SQL Server для БД порталу (і який сервер / БД)?
4. `manufplan_2200` / Планування — окреме обговорення (поки не чіпаємо).
