# Licences and attributions

Licence files read on 2026-12-30. "Planned" means nothing has been copied in yet.

| Item | Licence | Use | Credit |
|---|---|---|---|
| [Blood 0.0.28](https://github.com/anomalyco/blood) | MIT | Compiler; its runtime is inside `engine.wasm` | MIT licence, third-party notices and Unicode licence in the app's licence screen, copied unchanged into `src/screens/more/blood/` (copy again when the compiler version changes) |
| [Workout Guide](https://github.com/bryllim/workout-guide) drawings, `aac5992` | CC BY-SA 4.0 (artwork), MIT (code) | In use: 13 offline drawings in `public/media/by-sa/`, recoloured dark, most with two frames side by side. No code taken | "Workout Guide by Bryl Lim (bryllim.com), based on Everkinetic (github.com/everkinetic/data), CC BY-SA 4.0" under each, with links and the changes |
| [Open Exercise Art](https://github.com/AlexMollard/Open-Exercise-Art), `8d996e2` | CC BY-SA 4.0 (artwork), GPL-3.0-or-later (tools) | In use: 7 offline drawings in `public/media/by-sa/`, recoloured dark. AI-made: each was looked at before use, none checked by a coach. No tools taken | "Exercise illustrations: Open Exercise Art / Alex Mollard, CC BY-SA 4.0 (AI-generated, human-reviewed by its author)" under each, with links and the changes |
| [Exercise Animations](https://github.com/RobinJue/free-exercise-animations), `9e84e04` | CC BY 4.0 | In use: push-up, glute bridge and single-leg glute bridge, converted from GIF to MP4 with a still. A days-old project. Its publisher does not document where the 3D figure in the three loops comes from | "© 2026 Robin Jüngerich · Exercise Animations · CC BY 4.0" under each, with links |
| [Barlow](https://github.com/jpt/barlow) and [Orbitron](https://github.com/theleagueof/orbitron) fonts | SIL OFL 1.1 | In use, cut down to basic characters; licences in `src/brand/fonts/` | Licence text kept with the fonts |
| [Three.js](https://github.com/mrdoob/three.js) 0.188 | MIT | In use, draws the characters and scenes | Licence text ships in the package |
| [Bangers](https://github.com/googlefonts/bangers) and Comic Neue Bold fonts | SIL OFL 1.1 | In use for sound words and speech, cut down to basic characters | Licences in `src/brand/fonts/OFL-Bangers.txt` and `OFL-ComicNeue.txt` |
| [MakeHuman community assets](https://github.com/makehumancommunity): base mesh, body shapes, skeleton | CC0 1.0 | In use as `public/media/avatar/body.bin`, packed by `art/avatar/pack.py` | No credit needed; named here with thanks |
| VRoid's own sample characters whose file says CC0: hair only | CC0 1.0 | In use as the nine `public/media/avatar/hair-*.bin` files, thinned and refitted by `art/avatar/pack.py` | No credit needed. The packer stops if a file does not say CC0 |
| [ACCAD motion data](https://accad.osu.edu/research/motion-lab/mocap-system-and-data), "Male 2" martial arts recordings | CC BY 3.0, read on the page 2026-12-31 | **In use:** jab, cross, front kick and round kick in `src/world/strikes.json`, made by `art/moves/strikes.py`. Hands, gaze and stance changed by us | "Open Motion Project by ACCAD/The Ohio State University, CC BY 3.0. Motion modified.", with a link to the licence |
| [CMU motion data](https://github.com/una-dinosauria/cmu-mocap), BVH conversion by B. Hahne, `09a07f5` | Free for research and commercial projects, says its `READMEFIRST.txt` | Planned: a knee strike, a fall, getting up. Nothing shipped yet | "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217." |
| [Mesh2Motion](https://github.com/Mesh2Motion/mesh2motion-app) animation clips | CC0 1.0 | Planned: guard and hit reactions. Nothing shipped yet | No credit needed; named here with thanks |
| Preact 11.3.0 | MIT | In use, in the built app | MIT notice on the licence screen |
| Vite, TypeScript, Playwright, axe | MIT, Apache-2.0, MPL-2.0 | Development only, not shipped | None |
| Icons in `public/icons/` | Ours | In use: app icons and the mark | None: made for this app from the owner's logo design |
| YouTube videos in `VIDEO_SOURCES_MANIFEST.md` | Owned by each channel | Shown only in YouTube's own player, after a tap; nothing stored | Channel name in plain text under the player, no link |
| [wod-timer](https://github.com/gaoryan86/wod-timer) | MIT | Reference for timer modes; no code copied | None unless code is copied |
| [Kalimory](https://github.com/wildebeast2521/Kalimory), openGym, LiftLog, Feeel, wger | GPL or AGPL | Ideas only; no code, text or tables | None needed |

## Sound

Every file in `public/media/sound/` was made for this app by `art/sound/make.py` (composition, mixing and synthesis are ours). Licence files read
on 2026-12-31. The source recordings are not committed; `art/sound/sources.json` lists each with its address and sha256. No credit is required.

| Source | Licence | Commit | What the files say |
|---|---|---|---|
| [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE), Versilian Studios | CC0 1.0 Universal | `52ceb8232052f43e60090dbdccc6eff7d0252ac2` | `LICENSE` is the CC0 1.0 text. The older `Readme.txt` also says: "You are permitted to use these samples for ANY purpose. We ask that you do not sell the samples directly" and "Please provide credit to Versilian Studios/ Sam Gossner, and/or Ivy Audio/Simon Dalzell where applicable, and link to the VSCO: CE homepage." These are requests; we credit them here |
| [Versilian Community Sample Library](https://github.com/sgossner/VCSL), Versilian Studios | CC0 1.0 Universal | `7f9e4b50cf48d03092cbcb8091c77bc67cd81409` | `LICENSE` is the CC0 1.0 text. `README.md`: "you can do whatever you want with these sounds (even make commercial software), no royalties, no credit, no special terms." |

| File in `public/media/sound/` | Made from | Outside recordings | Licence of the file |
|---|---|---|---|
| `home.mp3` | Harp, strings, horn, plucked bass | Recordings from VSCO 2 CE | Ours |
| `prologue.mp3` | Drone, heartbeat and air (synthesised), cello, far bell | Recordings from VSCO 2 CE and VCSL | Ours |
| `slab-1.mp3` | Plucked bass, short cellos, synthesised bass | Recordings from VSCO 2 CE | Ours |
| `slab-2.mp3` | Bass drum, tom, frame drum | Recordings from VCSL | Ours |
| `slab-3.mp3` | Tuba, trombone, horn, violas, synthesised bass | Recordings from VSCO 2 CE | Ours |
| `lift.mp3` | Strings, horn, tuba, harp, cymbal, bass drum | Recordings from VSCO 2 CE and VCSL | Ours |
| `gift.mp3` | Harp, cello, hand chimes | Recordings from VSCO 2 CE and VCSL | Ours |
| `jab-1.mp3` | Synthesised | None | Ours |
| `jab-2.mp3` | Synthesised | None | Ours |
| `jab-3.mp3` | Synthesised | None | Ours |
| `hit-1.mp3` | Frame drum and synthesis | Recordings from VCSL | Ours |
| `hit-2.mp3` | Frame drum and synthesis | Recordings from VCSL | Ours |
| `hit-3.mp3` | Frame drum and synthesis | Recordings from VCSL | Ours |
| `heavy-1.mp3` | Bass drum and synthesis | Recordings from VCSL | Ours |
| `heavy-2.mp3` | Bass drum and synthesis | Recordings from VCSL | Ours |
| `heavy-3.mp3` | Bass drum and synthesis | Recordings from VCSL | Ours |
| `sweep-1.mp3` | Synthesised | None | Ours |
| `sweep-2.mp3` | Synthesised | None | Ours |
| `duck-1.mp3` | Synthesised | None | Ours |
| `duck-2.mp3` | Synthesised | None | Ours |
| `crack-1.mp3` | Woodblock, slapstick and synthesis | Recordings from VCSL | Ours |
| `crack-2.mp3` | Woodblock, slapstick and synthesis | Recordings from VCSL | Ours |
| `crack-3.mp3` | Woodblock, slapstick and synthesis | Recordings from VCSL | Ours |
| `fall.mp3` | Bass drum and synthesis | Recordings from VCSL | Ours |
| `one.mp3` | Tubular bell, an octave down | Recordings from VCSL | Ours |
| `page.mp3` | Synthesised | None | Ours |
| `tap.mp3` | Woodblock | Recordings from VCSL | Ours |
| `ready.mp3` | Two hand chimes | Recordings from VCSL | Ours |

Artwork under CC BY-SA stays in its own folder with its licence, and our edits of it stay under the same
licence: `public/media/by-sa/LICENCE.txt`. The exact credit and changes for every file are in `content/media.json`
and are shown in the app under the picture.

**Left out after looking at them:** every drawing that shows a tool (among them the calf raise, assisted pistol squat,
L-sit and tuck L-sit drawings, which show bars), and others where a clearer one existed. A picture is optional:
exercises without one show only their written steps.

**Not used:** free-exercise-db photos, Gym visual GIFs, ExerciseDB text, Mixkit clips.
