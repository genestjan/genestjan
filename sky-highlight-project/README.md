# SKY highlight

A 15-second, 60fps highlight of SKY's kick, made from `raw/20261207_173342.mp4`, in 9:16 (Reels, TikTok) and 16:9.

## What you get (in `output/`)

| File | What it is |
|------|-----------|
| `SKY_highlight_9x16.mp4` | Vertical video, 1080x1920 |
| `SKY_highlight_16x9.mp4` | Widescreen video, 1920x1080 |
| `SKY_poster.png` | Silver card poster, 2160x3024 (prints at about 18x25 cm at 300 dpi) |
| `SKY_poster_boom.png` | BOOM card poster, same size |

The videos, photos and posters are never saved to GitHub, on purpose. Keep a copy in Google Drive.

## Rebuild everything

```bash
bash src/build_all.sh
```

This takes about 1.5 hours on 4 CPU cores. Setup is in `NOTES-setup.md`.

## How to change things

| To change | Edit | Then run |
|-----------|------|----------|
| Name, team, number, card text | `motion/src/config.ts` | steps 5 to 8 of `src/build_all.sh` |
| Card colours and layout | `motion/src/config.ts`, `motion/src/components/` | steps 7 and 8 |
| Footage brightness and colour (grade D) | the tonemap line in `src/extract_plate.sh` | from step 2 |
| Extra grade, vignette, grain | `"grade"` in `src/compose/config.py` | final render only |
| Slow-motion speed and timing | `src/make_retime.py` (`slow_speed`, frame numbers) | everything from step 1 |
| Music and sound effects | `audio/src/make_audio.py` (`TIMELINE`, `TEXT_POPS`) | step 4, then the final render |
| Use your own music track | replace `audio/stems/mix_norm.wav` with a 15 s WAV | final render only |

Final render on its own:

```bash
.venv/bin/python src/compose.py --aspect both --crf 15 --require-all-footage
```

Quick check of single frames without rendering the video:

```bash
.venv/bin/python src/compose.py --aspect 916 --frames 600-600 --stills work/qa
```

## Notes

- The phone filmed in HDR. `extract_plate.sh` converts it with an exposure lift and the "mobius" tonemap. The older "hable" tonemap made everything grey and dark.
- Ball detection reads `work/plate_detect/` (the neutral grade). The bright grade confuses it.
- The headshot uses `raw/refs/5.jpg`, cropped above his hands.
- SKY was far from the camera, so his face in the action shots and on the cards stays soft. The clear face comes from the photos.
