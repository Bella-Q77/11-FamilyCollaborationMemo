@echo off
echo 正在检查并清理端口...

set PORTS=3001 8080 8081 9000 5000

for %%p in (%PORTS%) do (
    echo 检查端口 %%p...
    for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%%p.*LISTENING"') do (
        echo 发现端口 %%p 被进程 %%a 占用，正在终止...
        taskkill /F /PID %%a
    )
)

echo 端口清理完成！
pause