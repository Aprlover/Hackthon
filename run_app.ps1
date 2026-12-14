$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
Write-Host "==============================================" -ForegroundColor Cyan
Write-Host "  数理棋局 (Calculus Gambit v3.5) 启动中..." -ForegroundColor Cyan
Write-Host "  打开浏览器访问: http://127.0.0.1:8000" -ForegroundColor Green
Write-Host "  后端 API 文档:  http://127.0.0.1:8000/docs" -ForegroundColor Yellow
Write-Host "==============================================" -ForegroundColor Cyan
py -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
