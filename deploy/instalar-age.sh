#!/bin/sh
set -eu
cd "$(dirname "$0")"
[ "$(uname -s)-$(uname -m)" = "Linux-x86_64" ] || { echo "Este instalador requiere Linux x86_64" >&2; exit 1; }
mkdir -p bin
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT HUP INT TERM
curl -fsSL https://github.com/FiloSottile/age/releases/download/v1.3.2/age-v1.3.2-linux-amd64.tar.gz -o "$tmp"
printf '%s  %s\n' cbe24006683f8eb669266162894b9a522a1af52f2665fbc63a4bb032ed26ac10 "$tmp" | sha256sum -c -
tar -xOf "$tmp" age/age > bin/age
chmod 755 bin/age
bin/age --version
