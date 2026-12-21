@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title LUMA
powershell.exe -NoProfile -Command "$node = (Get-Command node.exe -ErrorAction SilentlyContinue).Source; if (-not $node) { $node = Get-AppxPackage -Name '*CodexPrimaryRuntime*' | Sort-Object Version -Descending | ForEach-Object { Join-Path $_.InstallLocation 'dependencies\node\bin\node.exe' } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1 }; if ($node) { & $node '.\tools\phone.cjs' '--apk'; exit $LASTEXITCODE } else { Write-Host 'Please install Node.js to use the Wi-Fi preview.'; exit 1 }"
if errorlevel 1 pause
