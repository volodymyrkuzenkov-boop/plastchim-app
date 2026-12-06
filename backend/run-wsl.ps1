# Запуск бекенду в WSL (Ubuntu).
# Навіщо: Windows Smart App Control блокує свіжозібрані непідписані .dll,
# а в Linux (WSL) цього обмеження немає. Порт 5100 доступний з Windows як localhost:5100.
#
# Використання (з будь-якої папки):
#   powershell -ExecutionPolicy Bypass -File D:\Projects\plastchim-app\backend\run-wsl.ps1

$distro = "Ubuntu"
$project = "/mnt/d/Projects/plastchim-app/backend/Plastchim.Api"

# Збірка — у файловій системі Linux (швидше і не конфліктує з Windows bin/obj).
# БД SQLite теж у Linux: на /mnt/d блокування файлів SQLite працює ненадійно.
$cmd = @"
export DOTNET_CLI_TELEMETRY_OPTOUT=1
export ASPNETCORE_ENVIRONMENT=Development
export ConnectionStrings__Chat='Data Source=/root/plastchim/plastchim-chat.db'
mkdir -p /root/plastchim
cd '$project' && dotnet run --artifacts-path /root/plastchim/artifacts --urls http://0.0.0.0:5100
"@

# Ключ Claude API (якщо заданий у Windows) передаємо в WSL через WSLENV —
# сам ключ у скрипті не зберігається. Без ключа бекенд відповідає демо-заглушкою.
if ($env:ANTHROPIC_API_KEY) {
    $env:WSLENV = (@($env:WSLENV, "ANTHROPIC_API_KEY/u") | Where-Object { $_ }) -join ":"
}

wsl.exe -d $distro -u root -- bash -lc $cmd
