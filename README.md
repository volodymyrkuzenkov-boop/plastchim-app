# Plastchim Portal

Корпоративний портал: Next.js (фронтенд, корінь репозиторію) + ASP.NET Core (`backend/Plastchim.Api`).

## Запуск локально

1. Бекенд (`http://localhost:5100`):
   ```powershell
   dotnet run --project backend\Plastchim.Api
   ```
   Swagger UI (лише Development): http://localhost:5100/swagger
2. Фронтенд (`http://localhost:3000`):
   ```powershell
   npm install
   npm run dev
   ```
   Браузер працює тільки з адресою фронтенду: Next.js проксує `/api` і `/hubs` на бекенд
   (`API_URL` у `.env.local`, див. `.env.example`). ⚠️ `API_URL` підставляється під час `next build`.

## Вхід

- Корпоративний логін і пароль (як у Windows). Бекенд перевіряє їх у AD через LDAP bind
  до домену `Ldap:Domain` (за замовчуванням `CHEMOSVIT`), бере ПІБ і відділ з AD.
  Пускає лише тих, хто є в таблиці `users` основної БД і має `is_active = 1` (див. «Основна БД»);
  ПІБ, відділ і час входу оновлюються при кожному вході. Прибраний зі списку втрачає доступ протягом хвилини.
- Сесія — JWT у HttpOnly-cookie `plastchim_auth` (JavaScript його не бачить; працює й у браузері телефона,
  бо cookie належить сайту фронтенду). Для Swagger / мобільного застосунку —
  `POST /api/auth/login` з `"returnToken": true` і заголовок `Authorization: Bearer <токен>`.
- Ключ підпису JWT **не в git**: змінна середовища `Jwt__Key` (≥ 32 символи) або
  `dotnet user-secrets set Jwt:Key <ключ> --project backend\Plastchim.Api`.
  Без ключа в Development береться тимчасовий (після перезапуску бекенду треба увійти знову);
  у Production бекенд без ключа не стартує.
- У проді — HTTPS (cookie отримує прапорець `Secure`; примусово — `Jwt:SecureCookie: true`).

## Основна БД (SQL Server)

База `plastchim_app` на внутрішньому SQL Server: `users` (хто може заходити), `user_settings` (налаштування).
Код — `backend/Plastchim.Api/Core/Data`, міграції — `Core/Data/Migrations`.

- Рядок підключення: `ConnectionStrings:Portal` в `appsettings.json` (Windows-автентифікація, без пароля).
  Локально підключення йде від вашого облікового запису, на IIS — від `IIS AppPool\PlastchimApi`
  (йому потрібен логін на SQL Server і права `db_datareader` + `db_datawriter` у `plastchim_app`).
- **Шифрування**: `Encrypt=True` з перевіркою сертифіката, тому в рядку підключення — повне ім'я сервера
  (`teruasrv6.chemosvit.sk`), на яке видано сертифікат SQL Server від доменного CA (CHEMOSVIT-ROOT-CA).
  `TrustServerCertificate=True` не використовуємо. Налаштування сертифіката — `docs/SQL-CERTIFICATE.md`.
- **Локально** (`appsettings.Development.json`): SQL Server на цьому ПК — `Server=localhost;Database=plastchim_app;…;Encrypt=False`.
  `Encrypt=False` — тільки для `localhost` (з'єднання не виходить за межі ПК); інший екземпляр (напр. `localhost\SQLEXPRESS`)
  — змініть там. Базу створювати не обов'язково: при першому старті бекенд створить `plastchim_app` і таблиці сам,
  якщо ваш Windows-логін має права на створення БД (зазвичай — адміністратор локального SQL Server).
- **Development**: таблиці створюються/оновлюються міграціями при старті бекенду (потрібні права на створення таблиць).
- **Сервер**: автоматично схема не змінюється. SQL-скрипт міграцій (можна запускати повторно):
  ```powershell
  dotnet tool restore
  dotnet tool run dotnet-ef migrations script --idempotent --context PortalDbContext --project backend\Plastchim.Api -o portal.sql
  ```
- Нова міграція після зміни моделей:
  ```powershell
  dotnet tool run dotnet-ef migrations add <Назва> --context PortalDbContext --project backend\Plastchim.Api --output-dir Core/Data/Migrations
  ```
- Дозволити вхід (логін AD без домену, нижнім регістром):
  ```sql
  INSERT INTO users (login, role, note) VALUES (N'a21313', N'user', N'відділ збуту');
  -- заборонити: UPDATE users SET is_active = 0 WHERE login = N'a21313';
  ```

## Асистент

Ключ Claude — змінна середовища `ANTHROPIC_API_KEY`. Без нього асистент відповідає заглушкою.

## Розгортання в IIS

Два сайти на одному сервері. Назовні відкритий лише Next.js, API слухає тільки `127.0.0.1`:

```
Браузер / телефон ──► PlastchimApp  :8410  (Next.js, HttpPlatformHandler → node server.js)
                          │ /api/*, /hubs/*
                          ▼
                      PlastchimApi  127.0.0.1:8411  (ASP.NET Core, Hosting Bundle 10)
```

### Сервер (один раз)

- ASP.NET Core **Hosting Bundle 10** (не просто Runtime — потрібен модуль IIS `AspNetCoreModuleV2` 20.x).
- **Node.js 26 LTS** x64 у `C:\Program Files\nodejs\` (шлях прописано в `deploy\iis\web.config`).
- **HttpPlatformHandler v1.2** x64 (iis.net).
- Роль IIS **WebSocket Protocol** (для SignalR).

### Збірка (на ПК розробника)

```powershell
.\publish.ps1
```

Результат: `publish\api` і `publish\app`. `API_URL` для Next вшивається під час збірки
(за замовчуванням `http://127.0.0.1:8411`, інша адреса — `.\publish.ps1 -ApiUrl ...`).

### Сайт API — `PlastchimApi`

1. Вміст `publish\api` → тека сайту, напр. `D:\Sites\PlastchimApi`.
2. Пул `PlastchimApi`, .NET CLR = **No Managed Code**.
3. Сайт: binding `http`, IP **127.0.0.1**, порт **8411**.
4. `IIS AppPool\PlastchimApi` — право **на запис** у теку сайту (там SQLite `plastchim-chat.db`).
5. Секрети — змінні середовища пулу (не файли в теці сайту):
   ```powershell
   $appcmd = "$env:windir\system32\inetsrv\appcmd.exe"
   & $appcmd set config -section:system.applicationHost/applicationPools /+"[name='PlastchimApi'].environmentVariables.[name='Jwt__Key',value='<ключ 32+ символи>']" /commit:apphost
   & $appcmd set config -section:system.applicationHost/applicationPools /+"[name='PlastchimApi'].environmentVariables.[name='ANTHROPIC_API_KEY',value='<ключ>']" /commit:apphost
   ```
   Якщо сайт Next буде на HTTPS — ще `Jwt__SecureCookie` = `true`.
6. Перевірка на сервері: `http://127.0.0.1:8411/health` → відповідь 200.
7. **OLAP (звіти).** Сервер і база SSAS — секція `Olap` в `appsettings.json` (`Server`, `Catalog`, `FixedFilters`).
   Інший сервер (наприклад, IP) без правки файлу — змінна пулу `Olap__Server`:
   ```powershell
   & $appcmd set config -section:system.applicationHost/applicationPools /+"[name='PlastchimApi'].environmentVariables.[name='Olap__Server',value='<IP або ім''я сервера SSAS>']" /commit:apphost
   ```
   Доступ: у SSMS → Analysis Services → база `main` → Roles → роль з правом **Read** → Membership:
   додати обліковий запис пулу (`IIS AppPool\PlastchimApi`, якщо SSAS на цьому ж сервері; інакше — `ДОМЕН\ІМ'Я_СЕРВЕРА$`).
   `FixedFilters` (Компанія/Завод = 2200) діють у кожному запиті до куба — з браузера їх не обійти.

### Сайт Next.js — `PlastchimApp`

1. Вміст `publish\app` → тека сайту, напр. `D:\Sites\PlastchimApp` (`web.config` уже всередині).
2. Пул `PlastchimApp`, **No Managed Code**.
3. Сайт: binding `http`, усі адреси, порт **8410** (для телефонів бажано HTTPS із сертифікатом).
4. `IIS AppPool\PlastchimApp` — читання теки й **запис** у `logs\` (лог Node: `logs\node_*.log`).
5. Брандмауер: відкрити вхідний **8410** (8411 — не відкривати).

### Домен і HTTPS

Адреса `https://plastchim.app` (тільки в мережі заводу), сертифікат Let's Encrypt через win-acme,
split DNS — покрокова інструкція: `docs/DOMAIN-HTTPS.md`.

### Оновлення версії

Зупинити сайт → замінити файли → запустити. В API **не видаляти** `plastchim-chat.db`
(`publish.ps1` його не містить, тож копіювання поверх безпечне).
