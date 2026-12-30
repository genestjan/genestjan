#!/bin/sh
# Installs the exact Blood compiler this project uses into ~/.blood-0.0.28. No admin rights, no account.
set -eu
V=0.0.28
SHA=6722f48ec0407017595c0539682077132385607710f1657e3766884a6483365b
DIR="$HOME/.blood-$V"
if [ -x "$DIR/blood" ]; then echo "$DIR/blood"; exit 0; fi
[ "$(uname -s)-$(uname -m)" = Linux-x86_64 ] || { echo "Only Linux x86_64 is pinned here. See docs/BLOOD_TOOLCHAIN_CHECK.md" >&2; exit 1; }
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
curl -fsSL --retry 3 -o "$T/b.tgz" "https://github.com/anomalyco/blood/releases/download/v$V/blood-$V-linux-x86_64.tar.gz"
echo "$SHA  $T/b.tgz" | sha256sum -c - >&2
mkdir "$T/x"; tar xzf "$T/b.tgz" -C "$T/x"
B=$(find "$T/x" -type f -name blood | head -1); mkdir -p "$DIR"; cp -R "$(dirname "$B")/." "$DIR/"
"$DIR/blood" --version >&2; echo "$DIR/blood"
