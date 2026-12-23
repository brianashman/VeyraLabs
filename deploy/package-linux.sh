#!/usr/bin/env bash
# Builds the Linux download on Linux, compiled ahead of time. Needs the .NET 11 SDK, clang and zlib1g-dev,
# and the web app already built (src/VeyraLabs.Api/wwwroot). Usage: deploy/package-linux.sh [output folder]
set -euo pipefail

repo=$(cd "$(dirname "$0")/.." && pwd)
out=$(mkdir -p "${1:-$repo/publish-linux}" && cd "${1:-$repo/publish-linux}" && pwd)
version=$(sed -n 's:.*<Version>\(.*\)</Version>.*:\1:p' "$repo/src/VeyraLabs.Api/VeyraLabs.Api.csproj")
name=VeyraLabs-$version
[ -f "$repo/src/VeyraLabs.Api/wwwroot/index.html" ] || { echo "Build the web app first (npm run build in web)." >&2; exit 1; }

stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
dotnet publish "$repo/src/VeyraLabs.Api" -c Release -p:SingleFile=true -p:DebugType=none -p:StripSymbols=true \
  "-p:PathMap=$(dirname "$repo")/=/src/" -o "$stage/publish"
mkdir "$stage/$name"
cp "$stage/publish/VeyraLabs.Api" "$repo/LICENSE" "$repo/THIRD-PARTY-NOTICES.md" "$stage/$name/"
chmod 755 "$stage/$name/VeyraLabs.Api"
# A neutral owner, so the archive does not carry the builder's user name.
tar -C "$stage" --owner=veyra:1000 --group=veyra:1000 -czf "$out/$name-linux-x64.tar.gz" "$name"
ls -l "$out/$name-linux-x64.tar.gz"
