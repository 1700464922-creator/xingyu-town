@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 星语小镇 · 推送到 Gitee

echo.
echo   星语小镇 · 推送到 Gitee（码云）
echo   ==========================================
echo.
echo   前提：你已经在 gitee.com 建好一个「公开」空仓库
echo         （建的时候不要勾 README / .gitignore）
echo.

set /p REPO=  粘贴仓库地址（例如 https://gitee.com/你的名字/xingyu-town）: 

if "%REPO%"=="" (
  echo   没输入地址，退出
  pause
  exit /b 1
)

echo.
echo   仓库：%REPO%
echo.
echo   ▶ 接下来会提示输入 Gitee 的用户名和密码
echo     （密码处输入时屏幕不显示，是正常的，输完回车）
echo     如果开了双重验证，请用「私人令牌」代替密码
echo.

git remote remove origin 2>nul
git remote add origin %REPO%
git branch -M main

echo   正在推送（326 个文件，约 12MB，第一次会慢一点）...
echo.

git push -u origin main

if errorlevel 1 (
  echo.
  echo   ✗ 推送失败
  echo     1. 检查仓库地址是否以 .git 结尾或直接是网页地址
  echo     2. 检查用户名/密码是否正确
  echo     3. 仓库必须是「空」的（不能有 README）
  echo.
  pause
  exit /b 1
)

echo.
echo   ✓ 推送成功
echo.
echo   下一步（在浏览器里做）：
echo     1. 打开 https://dashboard.render.com/blueprints
echo     2. 点 New Blueprint Instance
echo     3. 选 Public Git repository，粘贴：
echo        %REPO%
echo     4. 点 Apply，等 2~3 分钟
echo.
echo   部署完成后会给你一个 https://xxxx.onrender.com 的永久地址，
echo   手机 4G 直接打开就能联机。
echo.
pause
