# 本机 SSH 隧道：http://127.0.0.1:3300  →  Vultr 上的 cnx-app :3000
#
# 为什么需要它：服务器 3000 端口没有在 Vultr 云防火墙放行，公网不可达；
# 隧道只借用已经放行的 22 端口，不碰同机的 voucher-h5，也不改任何线上配置。
#
# 用法（在仓库根目录）：
#   powershell -ExecutionPolicy Bypass -File scripts\tunnel-vultr.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\tunnel-vultr.ps1 vultr 3300
#
# 前提：~/.ssh/config 里有 vultr 别名（HostName 207.148.89.235 / User root / IdentityFile）。
# 断线会自动重连；关掉这个窗口即断开。

param(
    [string]$HostAlias = "vultr",
    [int]$LocalPort = 3300
)

$ErrorActionPreference = "Continue"

Write-Host "[tunnel] $LocalPort -> $HostAlias`:3000   （Ctrl+C 退出）" -ForegroundColor Cyan
Write-Host "[tunnel] 打开 http://127.0.0.1:$LocalPort" -ForegroundColor Cyan

while ($true) {
    $ts = Get-Date -Format "HH:mm:ss"
    Write-Host "[$ts] connecting..." -ForegroundColor DarkGray

    ssh -N `
        -o BatchMode=yes `
        -o ServerAliveInterval=30 `
        -o ServerAliveCountMax=3 `
        -o ExitOnForwardFailure=yes `
        -L "${LocalPort}:127.0.0.1:3000" `
        $HostAlias

    $code = $LASTEXITCODE
    $ts = Get-Date -Format "HH:mm:ss"
    Write-Host "[$ts] disconnected (exit=$code)，3 秒后重连" -ForegroundColor Yellow
    Start-Sleep -Seconds 3
}
