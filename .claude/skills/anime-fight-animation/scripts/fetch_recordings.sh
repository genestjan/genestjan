#!/bin/sh
# Fetches the motion recordings named in references/moves.md into a folder OUTSIDE the repository.
# usage: sh fetch_recordings.sh /path/to/empty/folder
# ACCAD: CC BY 3.0, credit needed. CMU: free for commercial use, credit asked for. No login, no key.
set -eu
out=${1:?give an empty folder}; mkdir -p "$out/accad" "$out/cmu"
curl -fsSL https://accad.osu.edu/sites/accad.osu.edu/files/Male2_bvh.zip -o "$out/accad/Male2_bvh.zip"
unzip -qo "$out/accad/Male2_bvh.zip" -d "$out/accad"
base=https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data
for t in 86_06 90_18 140_01 139_16 13_17; do
  n=$(printf %03d "${t%%_*}"); curl -fsSL "$base/$n/$t.bvh" -o "$out/cmu/$t.bvh"
done
find "$out" -name '*.bvh' | wc -l
