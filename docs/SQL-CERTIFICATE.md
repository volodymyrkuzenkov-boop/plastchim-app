# Сертифікат для SQL Server (teruasrv6)

Портал підключається до `plastchim_app` з `Encrypt=True` і **перевіряє** сертифікат сервера.
Зараз SQL Server на teruasrv6 віддає самопідписаний сертифікат, якому клієнти не довіряють:

```
The certificate chain was issued by an authority that is not trusted.
```

Рішення: видати SQL Server сертифікат від доменного центру сертифікації **CHEMOSVIT-ROOT-CA** (DC2.chemosvit.sk).
Усі доменні комп'ютери вже довіряють цьому CA, тому на клієнтах (ПК розробника, IIS) нічого імпортувати не треба.

| Що | Значення |
|---|---|
| Сервер | `teruasrv6.chemosvit.sk` (`10.197.1.29`) |
| CA | `CHEMOSVIT-ROOT-CA` на `DC2.chemosvit.sk` |
| Рядок підключення порталу | `Server=teruasrv6.chemosvit.sk;Database=plastchim_app;Integrated Security=True;Encrypt=True` |

> ⚠️ **Перезапуск служби SQL Server.** Новий сертифікат SQL Server підхоплює тільки після перезапуску служби.
> На цьому ж сервері лежать продуктивні бази (`manufplan_2200`, `manufplan` тощо), тому крок 5 — тільки у вікно
> обслуговування, з попередженням користувачів «Планування».
>
> **Force Encryption не вмикаємо.** Тоді наявні клієнти (WPF «Планування», `sp_OACreate`, Sales Order Closing,
> SSAS-джерела) працюють як раніше: шифрування вмикає лише той клієнт, що сам його просить (як портал).

Усі команди — на **teruasrv6**, у PowerShell **від адміністратора**.

## 1. Інстанс і обліковий запис служби

```powershell
Get-CimInstance Win32_Service -Filter "Name LIKE 'MSSQL%'" | Select-Object Name, StartName, State
```

- `MSSQLSERVER` — інстанс за замовчуванням (для іменованого буде `MSSQL$<ім'я>`).
- `StartName` — обліковий запис служби (наприклад, `NT Service\MSSQLSERVER`). Він знадобиться в кроці 3.

## 2. Запросити сертифікат у доменного CA

Шаблон **Computer** (внутрішня назва `Machine`): CN і DNS-ім'я в SAN = `teruasrv6.chemosvit.sk`,
призначення включає **Server Authentication**.

```powershell
Get-Certificate -Template Machine -CertStoreLocation Cert:\LocalMachine\My
```

<details>
<summary>Те саме через інтерфейс</summary>

`certlm.msc` → **Personal** → **Certificates** → правою → **All Tasks** → **Request New Certificate…** →
**Active Directory Enrollment Policy** → позначити **Computer** → **Enroll**.
</details>

Перевірити, що сертифікат є й правильний:

```powershell
Get-ChildItem Cert:\LocalMachine\My |
  Where-Object { $_.DnsNameList.Unicode -contains 'teruasrv6.chemosvit.sk' } |
  Format-List Subject, Issuer, DnsNameList, EnhancedKeyUsageList, NotAfter, Thumbprint
```

Очікуємо: `Issuer` містить `CHEMOSVIT-ROOT-CA`, у `DnsNameList` є `teruasrv6.chemosvit.sk`,
у `EnhancedKeyUsageList` є `Server Authentication`. Запам'ятайте `NotAfter` (дата закінчення) і `Thumbprint`.

> Якщо `Get-Certificate` відмовляє з помилкою прав на шаблон — потрібен адміністратор CA
> (дозвіл **Enroll** для комп'ютера teruasrv6 на шаблоні Computer або окремий шаблон «SQL Server»).

## 3. Право службі SQL Server читати закритий ключ

`certlm.msc` → **Personal** → **Certificates** → новий сертифікат (`teruasrv6.chemosvit.sk`, видавець CHEMOSVIT-ROOT-CA) →
правою → **All Tasks** → **Manage Private Keys…** → **Add** → обліковий запис служби з кроку 1
(для `NT Service\MSSQLSERVER`: Locations = цей комп'ютер, ім'я `NT Service\MSSQLSERVER`) → право **Read** → OK.

Без цього SQL Server не зможе використати сертифікат і в кроці 5 не стартує.

## 4. Призначити сертифікат SQL Server

**SQL Server Configuration Manager** → **SQL Server Network Configuration** → **Protocols for MSSQLSERVER** →
правою → **Properties**:

- вкладка **Certificate** → вибрати `teruasrv6.chemosvit.sk` (видавець CHEMOSVIT-ROOT-CA);
- вкладка **Flags** → **Force Encryption = No** (не змінювати);
- **OK**. Configuration Manager попередить, що потрібен перезапуск.

> Якщо сертифіката немає в списку — найчастіше його ім'я не збігається з FQDN сервера або в нього немає
> Server Authentication. Перевірте крок 2.

## 5. Перезапустити службу (у вікно обслуговування)

```powershell
Restart-Service -Name MSSQLSERVER -Force   # SQL Server Agent зупиниться разом із ним
Start-Service -Name SQLSERVERAGENT
Get-Service MSSQLSERVER, SQLSERVERAGENT | Select-Object Name, Status
```

Перевірити в журналі SQL Server, що сертифікат завантажено:

```powershell
Invoke-Sqlcmd -ServerInstance . -Query "EXEC xp_readerrorlog 0, 1, N'certificate'" -TrustServerCertificate
```

Очікуємо рядок на кшталт `The certificate [Cert Hash(sha1) "…"] was successfully loaded for encryption.`
(`-TrustServerCertificate` тут — лише для локальної перевірки на самому сервері.)

## 6. Перевірка з ПК розробника

```powershell
$c = New-Object System.Data.SqlClient.SqlConnection "Server=teruasrv6.chemosvit.sk;Database=master;Integrated Security=True;Encrypt=True;Connect Timeout=10"
$c.Open(); "OK: шифроване з'єднання з перевіркою сертифіката"; $c.Close()
```

Після цього `dotnet run --project backend\Plastchim.Api` у Development сам створить таблиці в `plastchim_app`.

## Поновлення сертифіката

- Сертифікат шаблону Computer діє обмежений час (див. `NotAfter`); з автореєстрацією (GPO) Windows сама випускає
  новий. **Але SQL Server прив'язаний до відбитка (thumbprint) старого**: після поновлення треба знову
  виконати кроки 3–5 з новим сертифікатом.
- Якщо вибраний у кроці 4 сертифікат зникне зі сховища, служба SQL Server **не запуститься**.
  Старий сертифікат не видаляти, доки не призначено новий.
- Поставте нагадування за місяць до `NotAfter`.
