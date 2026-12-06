@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动 星语小镇 ...
start "" /min node server.js 8090
timeout /t 2 >nul
start "" http://127.0.0.1:8090/
echo.
echo 本机地址:  http://127.0.0.1:8090/
echo 局域网:    用 ipconfig 查本机 IP，别人访问 http://你的IP:8090/
echo.
echo 关闭服务器：在这个窗口按 Ctrl+C，或直接关掉那个最小化的 node 窗口
pause
