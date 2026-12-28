#!/bin/sh
# Builds the coach to WebAssembly and stores it as text in web/coach-wasm.js, so that
# web/index.html works when opened straight from disk.
set -eu
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
blood build web --emit cdylib --target wasm32-unknown-unknown -o "$tmp/coach.wasm"
{
    echo '// Made by build-web.sh from src/*.blood. Do not edit.'
    printf 'const COACH_WASM = "%s"\n' "$(base64 < "$tmp/coach.wasm" | tr -d '\n')"
} > web/coach-wasm.js
echo "ok: web/coach-wasm.js"
