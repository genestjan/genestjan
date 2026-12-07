#!/bin/bash
# Rebuild every generated file from raw/ and render the final videos.
# Needs: raw/20261207_173342.mp4, raw/refs/5.jpg (face photo), raw/FB_IMG_1796645301343.jpg (Rangers crest),
#        raw/coach_james_logo.jpg, .venv and models/ (see NOTES-setup.md), motion/node_modules (npm ci).
# Takes about 1.5 hours on 4 CPU cores (slow-motion frames ~40 min, final render ~20 min).
set -ex
cd "$(dirname "$0")/.."
. .venv/bin/activate
export U2NET_HOME=$PWD/models OMP_NUM_THREADS=2   # 2 threads: birefnet at 4 threads ran out of 15 GB RAM
mkdir -p work/plate work/plate_detect work/frames work/upscale work/relight work/comp/ov work/comp/poster work/rife_full output

# 1. Timing (15 s, impact 6.0 s, flip 11.0-11.5 s, BOOM 11.6 s)
python src/make_retime.py

# 2. Footage plates, graded (grade D), plus neutral plates used only for ball detection
bash src/extract_plate.sh
ffmpeg -v error -y -i raw/20261207_173342.mp4 -vf "select='between(n,0,140)',crop=2160:2160:0:840,zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=rgb24" -fps_mode passthrough -start_number 0 work/plate_detect/f_%04d.png

# 3. Hero frame (full 2160x3840, same grade as the plates) and cutout
ffmpeg -v error -y -i raw/20261207_173342.mp4 -vf "select=eq(n\,112),zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,exposure=exposure=0.9,tonemap=mobius:param=0.3:desat=0,eq=saturation=1.15:contrast=1.05,zscale=t=bt709:m=bt709:r=tv,format=rgb24,unsharp=5:5:0.5:5:5:0" -frames:v 1 work/frames/v342_n112.png
python src/make_hero.py
python src/upscale_hero.py --best x2plus
cp work/upscale/hero_rgba_2x.png work/upscale/hero_rgba_2x.orig.png   # natural upscale; used by cards and comic hero
python src/make_comic_hero.py

# 4. Soundtrack
python audio/src/make_audio.py

# 5. Card graphics
(cd motion && mkdir -p public && npm run sync-timing && python scripts/make_foil.py && python scripts/make_boom_foil.py \
   && python scripts/make_assets.py && python scripts/make_crests.py && (npm run export-card-rect || true))

# 6. Tracking, ball, props and the short overlays
python src/compose.py --prepare

# 7. Finale and BOOM overlays (not rendered by --prepare)
(cd motion && for a in 916 169; do for c in FinaleBack FinaleFront BoomBack BoomFront; do
  npx remotion render src/index.ts $c$a ../work/comp/ov/$c$a --sequence --image-format=png \
    --props=../work/comp/props_$a.json --browser-executable=/opt/pw-browsers/chromium --concurrency=2 --frames=450-899
done; done)

# 8. Slow-motion frames (resumable), poster, final videos
python src/rife_render.py
python src/compose.py --poster
python src/compose.py --aspect both --crf 15 --require-all-footage
