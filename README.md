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
  Користувач з'являється в БД при першому вході.
- Сесія — JWT у HttpOnly-cookie `plastchim_auth` (JavaScript його не бачить; працює й у браузері телефона,
  бо cookie належить сайту фронтенду). Для Swagger / мобільного застосунку —
  `POST /api/auth/login` з `"returnToken": true` і заголовок `Authorization: Bearer <токен>`.
- Ключ підпису JWT **не в git**: змінна середовища `Jwt__Key` (≥ 32 символи) або
  `dotnet user-secrets set Jwt:Key <ключ> --project backend\Plastchim.Api`.
  Без ключа в Development береться тимчасовий (після перезапуску бекенду треба увійти знову);
  у Production бекенд без ключа не стартує.
- У проді — HTTPS (cookie отримує прапорець `Secure`; примусово — `Jwt:SecureCookie: true`).

## Асистент

Ключ Claude — змінна середовища `ANTHROPIC_API_KEY`. Без нього асистент відповідає заглушкою.
