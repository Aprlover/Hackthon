$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  数理棋局 · 后端服务启动中 (FastAPI + SymPy)" -ForegroundColor Cyan
Write-Host "  接口文档: http://127.0.0.1:8000/docs" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
py -m uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
