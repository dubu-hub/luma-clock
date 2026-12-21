$ErrorActionPreference = 'Stop'
$env:PYTHONUTF8='1'
$env:PYTHONDONTWRITEBYTECODE='1'
$rt = (Get-Command node).Source | Split-Path | Split-Path
$env:NODE_PATH = Join-Path $rt 'node_modules'
$py = Join-Path (Split-Path $rt) 'python\python.exe'
if (!(Test-Path $py)) { $py = 'python' }
$env:PYTHONPATH = Join-Path $HOME '.cache\yuanbao-motion\win32-312'
Set-Location -LiteralPath $PSScriptRoot
