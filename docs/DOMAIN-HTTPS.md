# Домен plastchim.app і HTTPS

Портал відкривається за адресою **https://plastchim.app** тільки всередині мережі заводу.
Сертифікат — безкоштовний Let's Encrypt, продовжується автоматично (win-acme).
Внутрішній IP сервера назовні не публікується.

> Усі кроки виконує людина з правами адміністратора (Cloudflare, контролер домену, сервер `teruasrv6`).
> Секрети (API-токен Cloudflare) — не в git, не в пошту/чат.

## Як це працює

```
ПК у мережі заводу ──► внутрішній DNS (контролери домену): зона plastchim.app
                          └─ plastchim.app → 10.197.1.29 (teruasrv6)  →  IIS :443, сертифікат Let's Encrypt

Інтернет ──► публічний DNS (Cloudflare): у зоні plastchim.app НЕМАЄ A-записів → ім'я ні на що не вказує

Сертифікат: win-acme на сервері ──(API-токен)──► Cloudflare: тимчасовий TXT _acme-challenge
            Let's Encrypt перевіряє TXT → видає сертифікат → win-acme ставить його в IIS і прибирає TXT
```

- **Split DNS:** всередині мережі ім'я знає внутрішній DNS, назовні — ні.
- Для сертифіката публічний A-запис **не потрібен**: Let's Encrypt перевіряє володіння доменом через TXT.
- Зона `.app` працює **тільки по HTTPS** (браузери не відкривають `http://…plastchim.app`),
  тож без сертифіката сайт за цим ім'ям не відкриється.
- Ім'я домену однаково потрапляє в публічні журнали сертифікатів (Certificate Transparency, напр. crt.sh) —
  так працюють усі публічні сертифікати. Видно лише, що домен існує; IP і сам сайт ззовні недоступні.
  Захист порталу — внутрішня мережа, брандмауер і вхід через AD, а не секретність імені.

| Що | Де | Обов'язково |
|---|---|---|
| Домен `plastchim.app` (auto-renew) | Cloudflare | так |
| Зона DNS без A-записів | Cloudflare | так (вона є після купівлі) |
| API-токен «Edit zone DNS» на `plastchim.app` | Cloudflare → win-acme | так |
| Зона `plastchim.app` з A `@ → 10.197.1.29` | внутрішній DNS (AD) | так |
| Сертифікат + прив'язка https/443 | IIS на `teruasrv6` | так |
| `Jwt__SecureCookie = true` | змінна пулу `PlastchimApi` | так |

---

## 1. Cloudflare

1. **Домен:** Domains → Registrations → `plastchim.app` → **Auto renew увімкнено**.
   Якщо домен не продовжити — сертифікат перестане оновлюватись, а домен може купити хтось інший.
2. **DNS-записи:** DNS → Records — A/AAAA/CNAME для `plastchim.app` **не додавати** (якщо вже є — видалити).
3. **API-токен:** профіль → **My Profile → API Tokens → Create Token** → шаблон **Edit zone DNS** → Use template:
   - Permissions: `Zone · DNS · Edit`;
   - Zone Resources: `Include · Specific zone · plastchim.app`;
   - Client IP Address Filtering — за бажанням публічний IP, з якого сервер виходить в інтернет;
   - TTL — не обмежувати (токен потрібен для автопродовження);
   - Continue to summary → **Create Token** → скопіювати (показується **один раз**).

   Зберігати в менеджері паролів до кроку 4. Загубили — видалити токен і створити новий.
4. *(Опційно)* DNS → Add record → `CAA`, Name `@`, Tag *Only allow specific hostnames*, CA `letsencrypt.org` —
   сертифікати на домен зможе видавати тільки Let's Encrypt.
5. *(Рекомендовано)* увімкнути 2FA на акаунті Cloudflare.

## 2. Внутрішній DNS (контролер домену)

DNS Manager (`dnsmgmt.msc`):
1. Forward Lookup Zones → **New Zone** → Primary, ✅ *Store the zone in Active Directory* →
   реплікація на всі DNS-сервери лісу → ім'я `plastchim.app` → Dynamic updates: *Do not allow*.
2. У зоні → **New Host (A)** → Name **порожнє** → IP `10.197.1.29` → Add Host.

Або PowerShell на контролері домену:

```powershell
Add-DnsServerPrimaryZone -Name "plastchim.app" -ReplicationScope "Forest" -DynamicUpdate None
Add-DnsServerResourceRecordA -ZoneName "plastchim.app" -Name "@" -IPv4Address "10.197.1.29"
```

Перевірка з будь-якого ПК у мережі (реплікація між контролерами — до кількох хвилин):

```powershell
Clear-DnsClientCache; Resolve-DnsName plastchim.app
```

Має повернути `10.197.1.29`. Поза мережею (телефон на мобільному інтернеті) — «не знайдено».

> Для тесту до кроку 2 можна прописати на своєму ПК у `C:\Windows\System32\drivers\etc\hosts`
> рядок `10.197.1.29    plastchim.app` (Блокнот від адміністратора). Діє тільки на цьому ПК.

## 3. Сервер `teruasrv6`: перевірки

Сайти `PlastchimApp` і `PlastchimApi` уже розгорнуті (`README.md`, «Розгортання в IIS»).
Сервер має бачити Let's Encrypt і API Cloudflare:

```powershell
Test-NetConnection acme-v02.api.letsencrypt.org -Port 443
Test-NetConnection api.cloudflare.com -Port 443
```

Обидва — `TcpTestSucceeded : True`. Якщо `False` — відкрити серверу ці адреси на 443 (або налаштувати проксі).

## 4. Сертифікат — win-acme

1. Завантажити з офіційного сайту **win-acme.com** (дзеркало — GitHub `win-acme/win-acme`):
   - `win-acme.vX.Y.Z.x64.pluggable.zip`;
   - плагін **Cloudflare** (`plugin.validation.dns.cloudflare.vX.Y.Z.zip`) тієї ж версії.
2. Розпакувати обидва архіви в одну теку, напр. `C:\Tools\win-acme`.
3. Запустити `wacs.exe` **від адміністратора** і пройти діалог (назви пунктів між версіями можуть трохи відрізнятись):

   | Питання | Вибір |
   |---|---|
   | головне меню | **M** — Create certificate (full options) |
   | джерело доменів | прив'язки IIS → сайт `PlastchimApp` (або *Manual input* → `plastchim.app`) |
   | розбиття | один сертифікат |
   | як довести володіння (validation) | **[dns] Create verification records with Cloudflare** |
   | токен | API-токен з кроку 1 (win-acme зберігає його зашифрованим) |
   | ключ (CSR) | RSA |
   | сховище | Windows Certificate Store (Local Computer) |
   | встановлення | **Create or update bindings in IIS** → сайт `PlastchimApp` |
   | e-mail для сповіщень | робоча скринька IT (листи про проблеми з продовженням) |
   | умови Let's Encrypt | погодитись |

4. win-acme сам створить **завдання в Планувальнику** (`win-acme renew …`), яке щодня перевіряє й продовжує сертифікат.

**Якщо win-acme каже, що не бачить TXT-запис** (сервер питає внутрішній DNS, а той «відповідає» за `plastchim.app` сам):
у `settings.json` поруч із `wacs.exe` задати для перевірки публічні DNS-сервери і повторити:

```json
"Validation": {
  "DnsServers": [ "1.1.1.1", "8.8.8.8" ]
}
```

## 5. IIS

Сайт `PlastchimApp` → **Bindings** — має бути (win-acme зазвичай створює сам):
`https`, порт **443**, Host name `plastchim.app`, ✅ *Require Server Name Indication*, сертифікат `plastchim.app`.

```powershell
Import-Module WebAdministration; Get-WebBinding -Name "PlastchimApp"
```

Старі прив'язки (`http` 8410, `plastchim.chemosvit.sk`) можна лишити як запасні або прибрати після перевірки.

## 6. Брандмауер

```powershell
New-NetFirewallRule -DisplayName "Plastchim Portal HTTPS 443" -Direction Inbound -Protocol TCP -LocalPort 443 -Action Allow
```

Тільки для окремих ПК (тест) — додати `-RemoteAddress 10.197.x.x,10.197.y.y`.
Перевірити, що 443 не відкриває для всіх інше правило (IIS створює «World Wide Web Services (HTTPS Traffic-In)»):

```powershell
Get-NetFirewallPortFilter | Where-Object LocalPort -eq 443 | Get-NetFirewallRule | Where-Object { $_.Enabled -eq 'True' -and $_.Direction -eq 'Inbound' } | Select-Object DisplayName, Profile, Action
```

## 7. Cookie входу тільки по HTTPS

API отримує запити від Next.js по внутрішньому `http://127.0.0.1:8411` і не знає, що браузер прийшов по https,
тож прапорець задаємо явно:

```powershell
$appcmd = "$env:windir\system32\inetsrv\appcmd.exe"
& $appcmd set config -section:system.applicationHost/applicationPools /+"[name='PlastchimApi'].environmentVariables.[name='Jwt__SecureCookie',value='true']" /commit:apphost
Import-Module WebAdministration; Restart-WebAppPool -Name "PlastchimApi"
```

Після цього вхід працює **тільки по https** (по `http://…:8410` браузер cookie сесії не збереже).
`API_URL` (`http://127.0.0.1:8411`) і `publish.ps1` не змінюються.

## 8. Перевірка

- [ ] `https://plastchim.app/` — замочок, без попереджень; сертифікат видано на `plastchim.app` (Let's Encrypt).
- [ ] Вхід AD-логіном; після F5 сесія лишається.
- [ ] Чат відповідає (SignalR через `wss://`).
- [ ] Звіти відкриваються (OLAP).
- [ ] Поза мережею `plastchim.app` не відкривається.

## Обслуговування

- Продовження автоматичне. Раз на кілька місяців глянути в **Планувальнику завдань** результат `win-acme renew`.
- Ручна перевірка продовження: `wacs.exe --renew --force` (від адміністратора).
- Логи: `%ProgramData%\win-acme\…\Log`.
- Новий токен Cloudflare (якщо відкликали): `wacs.exe` → *Manage renewals* → змінити налаштування валідації.
- Змінився IP сервера — оновити A-запис у **внутрішньому** DNS (крок 2). У Cloudflare нічого не міняти.

## Типові проблеми

| Симптом | Причина / що робити |
|---|---|
| `Resolve-DnsName plastchim.app` не знаходить | зона ще не реплікувалась або ПК питає не той DNS: `Get-DnsClientServerAddress` |
| браузер: `ERR_CONNECTION_REFUSED` / таймаут | немає прив'язки 443 або закритий брандмауер (кроки 5–6) |
| браузер: помилка сертифіката | прив'язка 443 без сертифіката / не той сертифікат; Host name не `plastchim.app` |
| win-acme: TXT не знайдено | `DnsServers` у `settings.json` (крок 4); токен без доступу до зони `plastchim.app` |
| win-acme: немає з'єднання | серверу закритий вихід на `acme-v02.api.letsencrypt.org` / `api.cloudflare.com` (крок 3) |
| вхід «не тримається» після F5 | відкрито по `http://` при `Jwt__SecureCookie=true` — заходити по `https://plastchim.app` |
| сертифікат прострочився | завдання win-acme у Планувальнику не працює / домен не продовжено в Cloudflare |
