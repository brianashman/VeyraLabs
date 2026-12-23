# Builds the browser demo, plays its problems, and copies the files the website serves.
# Needs the .NET 11 SDK, Node.js, a Veyra checkout beside this one, and the website checkout.
param([string]$Site = "$PSScriptRoot/../../vylera.github.io")
$ErrorActionPreference = 'Stop'

$out = "$PSScriptRoot/bin/site"
if (Test-Path $out) { Remove-Item -Recurse -Force $out }
dotnet publish "$PSScriptRoot/VeyraLabs.Demo" -c Release -o $out
if ($LASTEXITCODE) { throw 'The demo did not build.' }
node "$PSScriptRoot/test.mjs" "$out/wwwroot/_framework"
if ($LASTEXITCODE) { throw 'A demo problem did not behave.' }

$target = "$Site/public/demo/_framework"
if (Test-Path $target) { Remove-Item -Recurse -Force $target }
New-Item -ItemType Directory -Force $target | Out-Null
# GitHub Pages compresses files itself, so the .br and .gz copies would only take room.
Get-ChildItem "$out/wwwroot/_framework" -File | Where-Object Extension -NotIn '.br', '.gz' | Copy-Item -Destination $target
# The licences of what is shipped go with it.
$dotnet = Split-Path (Get-Command dotnet).Source
Copy-Item "$dotnet/LICENSE.txt" "$Site/public/demo/dotnet-LICENSE.txt"
Copy-Item "$dotnet/ThirdPartyNotices.txt" "$Site/public/demo/dotnet-ThirdPartyNotices.txt"
Copy-Item "$Site/node_modules/@xterm/xterm/LICENSE" "$Site/public/demo/xterm-LICENSE.txt"
"Copied $([math]::Round((Get-ChildItem $target | Measure-Object Length -Sum).Sum / 1MB, 1)) MB to $target"
