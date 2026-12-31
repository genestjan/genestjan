#!/usr/bin/env bash
# Builds web/mymtv.wasm from the Blood sources.
#
# Needs Blood 0.0.28 (https://blood-lang.org, `install.sh --version 0.0.28`), clang and wasm-ld.
# The second step rewrites newer WebAssembly instructions, because a car's WebView can be
# Chrome 74, which refuses the file Blood writes ("Invalid opcode ... bulk_memory").
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
export PATH="$HOME/.blood/bin:$PATH"
want="0.0.28"
blood --version | grep -q "blood $want" || { echo "Blood $want is needed, found: $(blood --version)"; exit 1; }

raw="$(mktemp --suffix=.wasm)"; trap 'rm -f "$raw"' EXIT
cd "$here/core"
blood check
[ "${1:-}" = "--no-test" ] || blood test
BLOOD_CPU=-mno-simd128 blood build mmapp.root -o "$raw" --target wasm32-unknown-unknown --emit cdylib

npx --yes --package binaryen@134.0.0 wasm-opt "$raw" -o "$here/web/mymtv.wasm" -O3 \
  --enable-bulk-memory --enable-sign-ext --enable-nontrapping-float-to-int --enable-mutable-globals \
  --llvm-memory-copy-fill-lowering --signext-lowering --llvm-nontrapping-fptoint-lowering
node "$here/tools/check-wasm.mjs" "$here/web/mymtv.wasm"
node "$here/tools/stamp-sw.mjs" "$here/web"
