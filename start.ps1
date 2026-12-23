# Builds the web app, starts Veyra Labs on http://localhost:5180 and opens it in your browser.
param([switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
foreach ($tool in 'dotnet', 'npm') {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { throw "$tool was not found. See README.md for requirements." }
}
if (Get-NetTCPConnection -LocalPort 5180 -State Listen -ErrorAction SilentlyContinue) {
    Write-Host "Something is already listening on port 5180. If it is Veyra Labs, open http://localhost:5180 or stop it first." -ForegroundColor Yellow
    return
}
Push-Location "$PSScriptRoot/web"
try {
    # Install again when an update has changed the list of dependencies.
    $installed = 'node_modules/.package-lock.json'
    if (-not (Test-Path $installed) -or (Get-Item package-lock.json).LastWriteTime -gt (Get-Item $installed).LastWriteTime) {
        npm ci; if ($LASTEXITCODE) { throw 'npm ci failed.' }
    }
    npm run build; if ($LASTEXITCODE) { throw 'The web build failed.' }
}
finally { Pop-Location }
Push-Location "$PSScriptRoot/src/VeyraLabs.Api"
try {
    Write-Host "`nOpen http://localhost:5180  (Ctrl+C stops the server)`n" -ForegroundColor Cyan
    if ($NoBrowser) { dotnet run -c Release } else { dotnet run -c Release -- --OpenBrowser=true }
}
finally { Pop-Location }
