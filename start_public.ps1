# 星语小镇 · 公网启动脚本
# 作用：启动游戏服务器 + 开一条公网隧道，手机用 4G 也能打开
# 用法：双击 start_public.cmd，或右键「使用 PowerShell 运行」

$ErrorActionPreference = 'SilentlyContinue'
$game = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $game

Write-Host ""
Write-Host "  星语小镇 · 公网模式" -ForegroundColor Yellow
Write-Host "  ------------------------------" -ForegroundColor DarkGray

# 1. 服务器是否在跑
$running = $false
try {
  $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 "http://127.0.0.1:8090/info"
  if ($r.StatusCode -eq 200) { $running = $true }
} catch {}

if (-not $running) {
  Write-Host "  [1/2] 启动游戏服务器…" -ForegroundColor Cyan
  Start-Process -FilePath (Get-Command node).Source -ArgumentList 'server.js','8090' -WorkingDirectory $game -WindowStyle Hidden
  Start-Sleep -Seconds 3
} else {
  Write-Host "  [1/2] 游戏服务器已在运行" -ForegroundColor Green
}

# 2. 开隧道
Write-Host "  [2/2] 正在建立公网隧道（首次会下载组件，约 10 秒）…" -ForegroundColor Cyan
$out = Join-Path $game '_tunnel.txt'
$err = Join-Path $game '_tunnel_err.txt'
Remove-Item $out, $err -ErrorAction SilentlyContinue

$env:npm_config_registry = "https://registry.npmmirror.com"
$p = Start-Process -FilePath "C:\Program Files\nodejs\npx.cmd" `
  -ArgumentList "--yes","localtunnel","--port","8090" `
  -WorkingDirectory $game `
  -RedirectStandardOutput $out -RedirectStandardError $err `
  -WindowStyle Hidden -PassThru

$url = $null
for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Seconds 2
  if (Test-Path $out) {
    $line = Get-Content $out | Select-String -Pattern 'https://[a-z0-9\-]+\.loca\.lt' | Select-Object -First 1
    if ($line) { $url = $line.Matches[0].Value; break }
  }
}

Write-Host ""
if ($url) {
  Write-Host "  手机访问地址（任何网络都能开）：" -ForegroundColor Green
  Write-Host ""
  Write-Host "      $url" -ForegroundColor Yellow
  Write-Host ""
  try { Set-Clipboard -Value $url } catch {}
  Write-Host "  （已复制到剪贴板）" -ForegroundColor DarkGray
  Write-Host ""
  Write-Host "  如果手机打开后要你输入密码：" -ForegroundColor DarkGray
  Write-Host "  1. 手机浏览器打开 https://loca.lt/mytunnelpassword" -ForegroundColor DarkGray
  Write-Host "  2. 页面上显示的那串数字就是密码，粘进去即可" -ForegroundColor DarkGray
} else {
  Write-Host "  隧道没起来，请检查网络后重试" -ForegroundColor Red
  if (Test-Path $err) { Get-Content $err | Select-Object -First 5 | ForEach-Object { Write-Host "  $_" -ForegroundColor DarkRed } }
}

Write-Host ""
Write-Host "  关掉这个窗口不影响游戏；要关隧道请结束 npx 进程" -ForegroundColor DarkGray
Write-Host ""
Read-Host "  按回车关闭"
