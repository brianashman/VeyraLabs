# Builds the web app and starts VeyraLabs on http://localhost:5180
$ErrorActionPreference = 'Stop'
foreach ($tool in 'dotnet', 'npm') {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { throw "$tool was not found. See README.md for requirements." }
}
Push-Location "$PSScriptRoot/web"
try {
    if (-not (Test-Path node_modules)) { npm ci; if ($LASTEXITCODE) { throw 'npm ci failed.' } }
    npm run build; if ($LASTEXITCODE) { throw 'The web build failed.' }
}
finally { Pop-Location }
Push-Location "$PSScriptRoot/src/VeyraLabs.Api"
try {
    Write-Host "`nOpen http://localhost:5180  (Ctrl+C stops the server)`n" -ForegroundColor Cyan
    dotnet run -c Release
}
finally { Pop-Location }
