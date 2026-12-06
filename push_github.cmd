@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo.
echo   星语小镇 · 推送到 GitHub
echo   ----------------------------------
echo.

if "%~1"=="" (
  echo   用法：把下面这行里的网址换成你自己的仓库地址，然后运行
  echo.
  echo     push_github.cmd https://github.com/你的用户名/xingyu-town.git
  echo.
  echo   仓库要先在 github.com 上建好，建的时候不要勾选 README / .gitignore
  echo.
  pause
  exit /b 1
)

set REPO=%~1

echo   仓库：%REPO%
echo.
echo   第一次推送会弹出浏览器，用 GitHub 账号登录并授权（只此一次）
echo.

git remote remove origin 2>nul
git remote add origin %REPO%
git branch -M main
git push -u origin main

if errorlevel 1 (
  echo.
  echo   推送失败。常见原因：
  echo   1. 仓库地址写错（要以 .git 结尾）
  echo   2. 仓库不是空的（建的时候勾了 README）
  echo   3. 浏览器授权被取消
) else (
  echo.
  echo   推送成功！
  echo   下一步：打开 https://dashboard.render.com/blueprints
  echo   点 New Blueprint Instance，粘贴上面的仓库地址，Apply
)

echo.
pause
