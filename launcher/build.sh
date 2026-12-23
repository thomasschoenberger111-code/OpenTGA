#!/usr/bin/env bash
# Builds dist/OpenTGA.exe (Windows, 64 bit) from the current OpenTGA.html.  Needs only Go.
set -euo pipefail
cd "$(dirname "$0")"
python3 ../web/build.py --check >/dev/null
cp ../OpenTGA.html app/OpenTGA.html
if command -v node >/dev/null && [ -d ../sim/node_modules ]; then node ../sim/build.mjs && gzip -9 -n -c ../sim/dist/OpenTGA-Brandsimulator.html > app/sim.html.gz; fi   # otherwise the packed page from the repository is used
VERSION="${1:-1.2.0}"
COMMIT="$(git log -1 --format=%H -- ../OpenTGA.html 2>/dev/null || true)"
NOW="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
go vet ./... && go test ./...
GOOS=windows GOARCH=amd64 go vet ./...
mkdir -p dist
LD="-H=windowsgui -s -w -X main.shellVersion=$VERSION -X main.bundledCommit=$COMMIT -X main.buildTime=$NOW"
CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "$LD" -o dist/OpenTGA-Setup.exe .
CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "$LD -X main.portable=1" -o dist/OpenTGA.exe .
ls -l dist/*.exe; sha256sum dist/*.exe

# files for the update from inside the program: ./build.sh <version> "<what is new>"
if [ -n "${2:-}" ]; then
  mkdir -p ../update
  gzip -9 -n -c dist/OpenTGA.exe > ../update/OpenTGA.exe.gz
  V="$VERSION" N="$2" python3 - <<'PY'
import hashlib, json, os
b = open("dist/OpenTGA.exe", "rb").read()
json.dump({"version": os.environ["V"], "sha256": hashlib.sha256(b).hexdigest(), "size": len(b), "notes": os.environ["N"]}, open("../update/shell.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
PY
  cat ../update/shell.json
fi
