#!/bin/sh
# Checks the Blood source, then proves public/engine.wasm was built from it.
set -eu
cd "$(dirname "$0")/../.."
BLOOD=$(sh scripts/engine/install-blood.sh)
(cd engine && "$BLOOD" check && "$BLOOD" test)
L=$(cd engine && "$BLOOD" lint 2>&1) || { echo "$L"; exit 1; }
if echo "$L" | grep -q 'lint\['; then echo "$L"; exit 1; fi
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
sh scripts/engine/build.sh "$T/engine.wasm" >/dev/null
cmp "$T/engine.wasm" public/engine.wasm || { echo "public/engine.wasm is out of date. Run: npm run engine" >&2; exit 1; }
echo "engine: source checked, tests passed, built file matches"
