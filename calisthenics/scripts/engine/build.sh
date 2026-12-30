#!/bin/sh
# Builds public/engine.wasm with the pinned compiler.
set -eu
cd "$(dirname "$0")/../.."
BLOOD=$(sh scripts/engine/install-blood.sh)
OUT=${1:-public/engine.wasm}
case "$OUT" in /*) ;; *) OUT="$PWD/$OUT" ;; esac
cd engine && "$BLOOD" build engine --emit cdylib --target wasm32-unknown-unknown --opt z -o "$OUT"
wc -c "$OUT"
