#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
python3 browser_build.py
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -buildvcs=false -ldflags="-H=windowsgui -s -w" -o ../Balagan.exe .
