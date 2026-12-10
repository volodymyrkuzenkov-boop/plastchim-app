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
│   ├── Data/                   ← PortalDbContext — основна БД (SQL Server, внутрішній сервер)
│   │   └── Entities/           ← сутності самого Core (User, UserSettings…)
│   ├── Options/                ← хелпери для конфігів (AddOptionsWithValidation)
│   └── ApiDocs/                ← OpenAPI + Swagger (лише Development)
│
└── Modules/
    ├── Olap/                   ← звіти з кубів SSAS
    ├── Chat/                   ← чати, проєкти, SignalR-хаб; Data/ChatDbContext — історія AI (PostgreSQL, хмара)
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

### 6.1 Дві бази порталу

| БД | Де | Що там | Контекст |
|---|---|---|---|
| **SQL Server** (основна) | внутрішній сервер | користувачі, яким дозволено вхід, ролі, права, налаштування, меню, збережені звіти | `Core/Data/PortalDbContext` |
| **PostgreSQL** | хмара | історія AI: проєкти, чати, повідомлення, кому чат розшарено | `Modules/Chat/Data/ChatDbContext` |

Інші джерела — не БД порталу, у них своє підключення:

| Джерело | Підхід |
|---|---|
| SSAS-куби | ADOMD.NET у модулі `Olap` |
| SAP | RFC-клієнт у модулі `Sap` |
| `manufplan_2200` (Планування) | **поки не чіпаємо**, окреме рішення пізніше |

**Правило: один DbContext на одну фізичну БД.** Не по контексту на модуль, а по одному на кожну базу.
Модуль, якому треба зберігати дані, кладе сутності в ту БД, якій вони належать за змістом:
спільні дані компанії — у SQL Server, особиста історія AI — у Postgres.

Пакети EF (обидва офіційні й поширені): `Microsoft.EntityFrameworkCore.SqlServer`, `Npgsql.EntityFrameworkCore.PostgreSQL`.

### 6.2 Між базами немає зв'язків

SQL Server і Postgres — різні сервери, тому:

- **Немає зовнішніх ключів між базами.** У Postgres користувач зберігається як рядок `UserId` = claim `sub`
  (логін AD), без навігації на `User`. Таблиці `Users` у Postgres немає.
- **Немає спільних транзакцій.** Операцію, що зачіпає обидві бази, робимо так, щоб її можна було повторити
  (наприклад, видалення користувача: спершу вимкнути вхід у SQL Server, потім фонове завдання чистить його чати в Postgres).
- **Імена людей для розшарених чатів** беремо з SQL Server через інтерфейс `IUserDirectory` (Core), а не копіюємо в Postgres.
  Якщо треба показати автора повідомлення без запиту в основну БД, можна зберігати знімок імені (`AuthorName`)
  у самому повідомленні.

### 6.3 Хто бачить історію AI

Окрема база **не захищає** від того, що один користувач побачить чужий чат. Захищає бекенд:

1. **Кожен запит до `ChatDbContext` фільтрується за власником.** `UserId` беремо тільки з claims (`sub`),
   ніколи з тіла запиту чи URL. Доступ до чужого чату — тільки через явне розшарювання (`ChatShare`, `ProjectMember`),
   і перевіряється в сервісі модуля (як зараз `Chat/Access.cs`).
2. **Глобальний фільтр EF** (`HasQueryFilter(c => c.OwnerId == currentUser)`) як страховка, щоб забутий `Where`
   не віддав чужі дані. Доступ до розшареного — окремими запитами з явним обходом фільтра.
3. **За бажанням — Row-Level Security у Postgres** (друга лінія захисту на рівні самої БД). Вирішимо, коли буде
   зрозуміло, як бекенд підключається до хмарної БД.

### 6.4 Хмарна БД: вимоги безпеки

Історія AI — це дані компанії (у чатах можуть бути ціни, клієнти, плани), і вони залишають внутрішню мережу.
Тому:

- **Погодження**: зберігання в хмарі — тільки після згоди відповідальних за інформаційну безпеку (регіон зберігання,
  провайдер, термін зберігання історії).
- **Шифрування в дорозі**: `SSL Mode=VerifyFull` у рядку підключення (не `Disable` і не «довіряти будь-якому сертифікату»).
- **Мережа**: доступ до Postgres дозволений лише з IP сервера порталу (allowlist у провайдера), не «з усього інтернету».
- **Окремий користувач БД з мінімальними правами** для застосунку: читання/запис таблиць чату; міграції — іншим
  користувачем, вручну.
- **Секрети**: рядки підключення з паролем — тільки user-secrets (розробка) і змінні пулу IIS (сервер), не `appsettings.json`.
- **Резервні копії** й термін зберігання — налаштування провайдера; видалення чату користувачем видаляє його з БД.
- Шифрування на диску зазвичай дає провайдер. Шифрувати текст повідомлень ще й у застосунку — можливо пізніше,
  якщо цього вимагатиме політика (тоді в хмарі лежить тільки шифротекст, а ключ — на внутрішньому сервері).

### 6.5 Сутності живуть у своєму модулі

Кожна сутність — **окремий файл у теці `Entities/` свого модуля**, поруч з її конфігурацією EF:

```
Core/Data/
├── PortalDbContext.cs             ← SQL Server
├── Migrations/                    ← міграції SQL Server
└── Entities/
    ├── User.cs
    └── UserConfiguration.cs
Modules/Chat/
├── Data/
│   ├── ChatDbContext.cs           ← PostgreSQL (хмара)
│   └── Migrations/                ← міграції Postgres
└── Entities/
    ├── Chat.cs
    ├── ChatConfiguration.cs       ← IEntityTypeConfiguration<Chat>: таблиця, ключі, індекси
    ├── Message.cs
    └── MessageConfiguration.cs
```

**Чому не одна загальна тека «всі моделі»:** з часом там опиняються сотні файлів, і вже не видно, якому модулю
що належить. Коли сутність лежить у модулі, видалення чи перенесення модуля — це одна тека.

Кожен контекст підхоплює **тільки свої** конфігурації: Postgres — з `Modules.Chat`, SQL Server — усі інші.
Так новий модуль не править контекст, а сутність не потрапить випадково не в ту базу:

```csharp
public class PortalDbContext(DbContextOptions<PortalDbContext> options) : DbContext(options)
{
    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // Усі IEntityTypeConfiguration<T> проєкту, крім тих, що належать хмарній БД чату.
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(PortalDbContext).Assembly,
            t => t.Namespace?.StartsWith(ChatDbContext.EntitiesNamespace) != true);
    }
}

public class ChatDbContext(DbContextOptions<ChatDbContext> options) : DbContext(options)
{
    public const string EntitiesNamespace = "Plastchim.Api.Modules.Chat.Entities";

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(ChatDbContext).Assembly,
            t => t.Namespace == EntitiesNamespace);
    }
}
```

Доступ до таблиць — через `db.Set<Chat>()` у сервісі модуля.

### 6.6 Сутність ≠ DTO

- **Entity** (`Entities/`) — як дані лежать у БД. Назовні через API **не віддається**.
- **Contract / DTO** (`Contracts/`) — що бачить фронтенд. `record`, тільки потрібні поля.
- Перетворення пишемо руками (`chat.ToDto()` або проєкція `Select(c => new ChatDto(...))`). AutoMapper не потрібен.

### 6.7 Міграції й розробка

- `EnsureCreated()` прибираємо: для кожного контексту — свої міграції
  (`dotnet ef migrations add Init --context PortalDbContext`, `… --context ChatDbContext`).
- Міграції **не застосовуються автоматично при старті** на сервері: SQL-скрипт (`dotnet ef migrations script`)
  переглядаємо й запускаємо вручну. Локально — `dotnet ef database update`.
- Розробка: локальні SQL Server (Express / Developer) і Postgres (наприклад, у Docker), з тими самими
  провайдерами, що й на сервері. SQLite не використовуємо: міграції залежать від провайдера, і поведінка відрізняється.
- Рядки підключення: `ConnectionStrings:Portal` (SQL Server, на внутрішньому сервері — Windows-автентифікація пулу, без пароля)
  і `ConnectionStrings:Chat` (Postgres, з паролем — тільки в секретах).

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
5. Сутності (якщо є) — `Entities/` + `IEntityTypeConfiguration` у потрібній БД (розділ 6.1); міграція для свого контексту.
6. Пункт меню (коли буде `Core/Menu`).
7. Фронтенд: `app/(portal)/<розділ>/` + `_components/` (як `reports`).

## 9a. Модуль «Звіти» (заготовка)

Код: `backend/Plastchim.Api/Modules/Reports`, фронтенд — `app/(portal)/reports`. Дані — в основній БД (`plastchim_app`).

| Поняття | Таблиця | Хто бачить / змінює |
|---|---|---|
| Папка «Особистих» (вкладені) | `report_folders` | тільки власник |
| Звіт = книга Excel | `reports` | автор; спільний — ще й ті, кому надано |
| Аркуш = вкладка внизу: свій куб, **макет** і **вигляд** — зведена таблиця або діаграма (`kind`, `chart`) | `report_sheets` | змінює тільки автор |
| Кому надано: користувач або **відділ** (з AD) | `report_shares` | керує автор |
| **Фільтри** аркуша — у кожного свої | `report_sheet_states` | кожен — свої |

- Меню: «Звіти → Особисті / Спільні». Особисті — папки, перетягування звітів і папок між ними; спільні — «Надані мені» і «Мої спільні».
- Звіт лежить **або** в «Особистих», **або** в «Спільних» (`reports.is_shared`), не в обох:
  «Перенести в спільні / особисті» змінює розділ того самого звіту; «Скопіювати в спільні / особисті» створює
  **незалежну копію** (аркуші, куби, макети + мої фільтри), без синхронізації з оригіналом.
  В особисті копіювати може кожен, хто бачить звіт; у спільні — тільки автор. Отримувачі копії не успадковуються.
- Права перевіряє тільки бекенд (`ReportsService`): чужий звіт — 404, спроба змінити чужу структуру — 403.
  Користувач — з claim `sub`, відділ — з `users.department`.
- Діаграми — Apache ECharts (`chart-view.tsx`, каталог типів — `chart-catalog.ts`). Дані ті самі, що в таблиці
  (той самий запит до куба й `PivotModel`), області макета для діаграми: Рядки → Категорії, Стовпці → Серії,
  Значення → Показники. Тож аркуш перемикається «таблиця ↔ діаграма» без втрати налаштувань.
- Видалення папки не губить вміст: підпапки й звіти переходять на рівень вище.
- Відкриті питання: права «редактор» для інших; адмін бачить усе; папки в «Спільних»; версії структури.

«Чат Бот → Особисті / Спільні» — поки заготовка в меню; спільний доступ до чатів буде своєю логікою (модуль Chat).

## 10. Перенесення поточного коду

Поведінка й маршрути API **не змінюються**: тільки теки, namespace'и та збирання в `Program.cs`.

| Зараз | Буде |
|---|---|
| `Auth/*` | `Core/Auth/*` |
| `ApiDocs.cs` | `Core/ApiDocs/ApiDocs.cs` |
| `Data/ChatDbContext.cs` (SQLite, усе разом) | `Core/Data/PortalDbContext.cs` (SQL Server: `User`) + `Modules/Chat/Data/ChatDbContext.cs` (Postgres: чати) |
| `Data/Entities.cs` (`User`, `Roles`) | `Core/Data/Entities/User.cs`, `Core/Access/Roles.cs` |
| `Data/Entities.cs` (`Project`, `ProjectMember`, `Chat`, `ChatShare`, `Message`) | `Modules/Chat/Entities/*.cs` + конфігурації з `OnModelCreating` |
| `Chat/*` | `Modules/Chat/*` + `ChatModule.cs` |
| `Assistant/*`, `Chat/Assistant.cs` | `Modules/Ai/*` + `AiModule.cs` |
| `Olap/*` | `Modules/Olap/*` + `OlapModule.cs`; DTO → `Contracts/`, побудова MDX → `Internal/MdxBuilder.cs` |
| реєстрації в `Program.cs` | `AddXxx()` / `MapXxx()` у модулях |

Порядок: Core → Chat → Ai → Olap. Після кожного кроку — `dotnet build` і перевірка входу, чату й звітів.

⚠️ Зараз усе лежить в одному файлі SQLite. Перехід на дві бази — окремий крок після перенесення тек:
нові БД створюються міграціями, а наявну історію (якщо її треба зберегти) переносимо одноразовим скриптом
SQLite → Postgres. Зв'язки чатів із `User` замінюються на `UserId` (логін AD).

## 11. Відкриті питання

1. Ролі: з груп AD чи з таблиці порталу (або комбінація: AD — хто ти, таблиця — що можеш)?
2. Меню з бекенду (`/api/menu`) робимо одразу під час перенесення чи пізніше?
3. SQL Server: який сервер і назва БД порталу? Підключення від облікового запису пулу IIS (Windows-автентифікація)?
4. Postgres: який провайдер і регіон? Чи є погодження ІБ на зберігання історії AI в хмарі, і скільки її зберігати?
5. Існуючу історію чатів із SQLite переносимо чи починаємо з чистої бази?
6. `manufplan_2200` / Планування — окреме обговорення (поки не чіпаємо).
