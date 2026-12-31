# Sound

    cd calisthenics && python -I art/sound/make.py

One command rebuilds every file in `public/media/sound/`, `content/sounds.json` and the tables below. It needs Python with numpy, ffmpeg with
libmp3lame and curl. The seed is fixed; with the same numpy and ffmpeg the files come out byte for byte the same.

## Sources
Recordings are from two libraries by Versilian Studios, both released under CC0 1.0. `sources.json` lists every file used with its
library, commit and sha256. They are downloaded to a cache outside the repo (`CALIS_SOUND_CACHE`, default `~/.cache/calis-sound-sources`)
and are never committed. Noise, the drone, the heartbeat and most of the effects are synthesised in `make.py`.

## The music
All written for this game, in D minor and its relative F major so that tracks can cross over.

| Id | Tempo | Loop | What |
|---|---|---|---|
| `home` | 80 BPM | 24 s | Harp, strings, a soft horn, F major |
| `prologue` | 16 heartbeats | 28 s | A drone on D, a heartbeat, one far bell |
| `slab` | 100 BPM | 28.8 s | Three stems that add up: 1 pulse, 2 drums, 3 brass and melody |
| `lift` | free | 8 s | One-shot: B flat, C, F, rising |
| `gift` | free | 3.6 s | One-shot: harp and hand chimes |

Each loop file holds 0.5 s of the loop before `loopStart` and 0.5 s after `loopEnd`, so a decoder that shifts the sound a little still loops
cleanly. The slab files are stems: play them together at gain 1.

Music is set to about -18 LUFS (slab with all three layers; the prologue is quieter on purpose). Effects are set by their loudest 400 ms,
because a whole-file loudness means little for a sound this short. Peaks are true peaks of the decoded mp3.

Nobody has listened to any of it yet.

<!-- measured -->
| File | Seconds | Channels | kbps | Bytes | Integrated LUFS | Loudest 400 ms LUFS | True peak dBTP | Note |
|---|---|---|---|---|---|---|---|---|
| home | 25.00 | 2 | 96 | 300950 | -18.5 | -15.3 | -2.6 | loop |
| prologue | 29.00 | 2 | 80 | 290763 | -24.4 | -18.3 | -8.9 | loop |
| slab-1 | 29.80 | 2 | 96 | 358315 | -23.6 | -20.1 | -10.7 | loop |
| slab-2 | 29.80 | 2 | 96 | 358315 | -24.3 | -19.1 | -7.1 | loop |
| slab-3 | 29.80 | 2 | 96 | 358315 | -22.7 | -19.7 | -11.2 | loop |
| slab layers 1 to 2, together | 29.80 | 2 |  |  | -20.8 | -17.1 | -5.9 | as mixed in the page |
| slab layers 1 to 3, together | 29.80 | 2 |  |  | -18.4 | -15.1 | -4.7 | as mixed in the page |
| lift | 8.00 | 2 | 96 | 96882 | -16.5 | -11.1 | -2.2 |  |
| gift | 3.60 | 2 | 96 | 43905 | -19.4 | -13.8 | -3.0 |  |
| jab-1 | 0.24 | 1 | 64 | 2526 |  | -23.4 | -8.3 |  |
| jab-2 | 0.20 | 1 | 64 | 2108 |  | -23.4 | -6.4 |  |
| jab-3 | 0.28 | 1 | 64 | 2735 |  | -23.5 | -8.4 |  |
| hit-1 | 0.34 | 1 | 64 | 3362 |  | -19.0 | -2.3 |  |
| hit-2 | 0.34 | 1 | 64 | 3362 |  | -19.6 | -2.5 |  |
| hit-3 | 0.34 | 1 | 64 | 3362 |  | -19.1 | -2.3 |  |
| heavy-1 | 1.30 | 1 | 64 | 10885 |  | -14.9 | -1.9 |  |
| heavy-2 | 1.30 | 1 | 64 | 10885 |  | -16.1 | -2.0 |  |
| heavy-3 | 1.30 | 1 | 64 | 10885 |  | -14.7 | -2.1 |  |
| sweep-1 | 1.00 | 1 | 64 | 8587 |  | -19.4 | -5.8 |  |
| sweep-2 | 1.15 | 1 | 64 | 9841 |  | -19.4 | -7.7 |  |
| duck-1 | 0.38 | 1 | 64 | 3571 |  | -25.3 | -10.1 |  |
| duck-2 | 0.44 | 1 | 64 | 3989 |  | -25.2 | -12.9 |  |
| crack-1 | 0.70 | 1 | 64 | 6079 |  | -19.2 | -2.6 |  |
| crack-2 | 0.70 | 1 | 64 | 6079 |  | -18.4 | -2.5 |  |
| crack-3 | 0.70 | 1 | 64 | 6079 |  | -19.1 | -2.4 |  |
| fall | 2.80 | 1 | 64 | 23006 |  | -16.1 | -2.2 |  |
| one | 3.00 | 1 | 64 | 24469 | -23.2 | -17.5 | -6.1 |  |
| page | 0.60 | 1 | 64 | 5243 |  | -28.0 | -13.4 |  |
| tap | 0.07 | 1 | 64 | 1063 |  | -28.5 | -7.1 |  |
| ready | 1.35 | 1 | 64 | 11303 |  | -19.5 | -2.3 |  |

Total of all files: 1966864 bytes (1.97 MB, limit 2.5 MB).

Loop joins (decoded mp3, the worst of loop points moved by -2000, 0 and +2000 samples):

| File | Step at the join | Normal step nearby (99.5th percentile) | Ratio | 300 ms after loopEnd against 300 ms after loopStart, difference in dB (lower is closer) |
|---|---|---|---|---|
| home.mp3 | 0.0212 | 0.0279 | 0.76 | -27.9 |
| prologue.mp3 | 0.0005 | 0.0006 | 0.83 | -32.2 |
| slab-1.mp3 | 0.0057 | 0.0036 | 1.58 | -26.9 |
| slab-2.mp3 | 0.0076 | 0.0135 | 0.56 | -33.2 |
| slab-3.mp3 | 0.0050 | 0.0058 | 0.87 | -27.6 |
