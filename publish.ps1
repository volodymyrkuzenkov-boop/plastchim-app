<#
.SYNOPSIS
	Збирає теки для розгортання в IIS: publish\api (ASP.NET Core) і publish\app (Next.js standalone).

.DESCRIPTION
	Вміст кожної теки копіюється у теку відповідного сайту IIS на сервері.
	Інструкція — README.md, розділ «Розгортання в IIS».

.EXAMPLE
	.\publish.ps1
	.\publish.ps1 -ApiUrl http://127.0.0.1:8411 -Output D:\publish\plastchim
#>
param(
	# Адреса API, на яку Next.js проксує /api і /hubs. Вшивається під час збірки.
	[string]$ApiUrl = "http://127.0.0.1:8411",
	# Куди скласти результат.
	[string]$Output = (Join-Path $PSScriptRoot "publish"),
	[switch]$SkipApi,
	[switch]$SkipApp
)

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

function Invoke-Step([string]$Title, [scriptblock]$Action)
{
	Write-Host "`n== $Title" -ForegroundColor Cyan
	& $Action
	if ($LASTEXITCODE -ne 0) { throw "Крок «$Title» завершився з кодом $LASTEXITCODE" }
}

$apiOut = Join-Path $Output "api"
$appOut = Join-Path $Output "app"

if (-not $SkipApi)
{
	if (Test-Path $apiOut) { Remove-Item $apiOut -Recurse -Force }
	Invoke-Step "API: dotnet publish → $apiOut" {
		# win-x64 без власного рантайму: на сервері стоїть Hosting Bundle 10; зайві нативні бібліотеки інших ОС не беремо.
		dotnet publish backend\Plastchim.Api -c Release -r win-x64 --self-contained false -o $apiOut --nologo
	}
	# Конфіг розробника і локальна БД на сервер не потрапляють.
	Remove-Item (Join-Path $apiOut "appsettings.Development.json") -ErrorAction SilentlyContinue
	Remove-Item (Join-Path $apiOut "*.db*") -ErrorAction SilentlyContinue
}

if (-not $SkipApp)
{
	$prevApiUrl = $env:API_URL
	try
	{
		$env:API_URL = $ApiUrl
		Invoke-Step "App: next build (API_URL=$ApiUrl)" { npm run build }
	}
	finally
	{
		$env:API_URL = $prevApiUrl
	}

	$standalone = Join-Path $PSScriptRoot ".next\standalone"
	if (-not (Test-Path (Join-Path $standalone "server.js")))
	{
		throw "Не знайдено .next\standalone\server.js — перевірте output: 'standalone' у next.config.ts"
	}

	Write-Host "`n== App: копіювання → $appOut" -ForegroundColor Cyan
	if (Test-Path $appOut) { Remove-Item $appOut -Recurse -Force }
	Copy-Item $standalone $appOut -Recurse
	Copy-Item (Join-Path $PSScriptRoot ".next\static") (Join-Path $appOut ".next\static") -Recurse
	if (Test-Path (Join-Path $PSScriptRoot "public"))
	{
		Copy-Item (Join-Path $PSScriptRoot "public") (Join-Path $appOut "public") -Recurse
	}
	Copy-Item (Join-Path $PSScriptRoot "deploy\iis\web.config") (Join-Path $appOut "web.config")
	New-Item (Join-Path $appOut "logs") -ItemType Directory -Force | Out-Null
	# .env-файли з машини розробника на сервер не везти.
	Get-ChildItem $appOut -Filter ".env*" -File -ErrorAction SilentlyContinue | Remove-Item -Force
}

Write-Host "`nГотово:" -ForegroundColor Green
if (-not $SkipApi) { Write-Host "  API → $apiOut  (сайт IIS PlastchimApi, 127.0.0.1:8411)" }
if (-not $SkipApp) { Write-Host "  App → $appOut  (сайт IIS PlastchimApp, :8410)" }
