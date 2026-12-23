#!/usr/bin/env bash
# Builds dist/OpenTGA.exe (Windows, 64 bit) from the current OpenTGA.html.  Needs only Go.
set -euo pipefail
cd "$(dirname "$0")"
python3 ../web/build.py --check >/dev/null
cp ../OpenTGA.html app/OpenTGA.html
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
