@echo off
chcp 65001 >nul
cd /d "%~dp0"
set npm_config_registry=https://registry.npmmirror.com

echo.
echo   星语小镇 · Vercel 部署
echo   ----------------------------------
echo.

if not exist "index.html" (
  echo   找不到 index.html，请把这个脚本放在游戏目录里
  pause
  exit /b 1
)

echo   [1/2] 登录 Vercel
echo   会打开浏览器，用 GitHub 或邮箱登录一次即可（只需一次）
echo.
call npx --yes vercel@latest login
if errorlevel 1 (
  echo   登录失败或取消
  pause
  exit /b 1
)

echo.
echo   [2/2] 部署到生产环境（第一次会问你几个问题，一路回车即可）
echo.
call npx --yes vercel@latest deploy --prod --yes

echo.
echo   部署完成后，上面输出的 Production 地址就是你的永久网址
echo   手机、电脑、任何网络都能打开
echo.
pause
