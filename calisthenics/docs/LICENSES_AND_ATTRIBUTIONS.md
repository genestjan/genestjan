# Licences and attributions

Licence files read on 2026-12-30. "Planned" means nothing has been copied in yet.

| Item | Licence | Use | Credit |
|---|---|---|---|
| [Blood 0.0.28](https://github.com/anomalyco/blood) | MIT | Compiler; its runtime is inside `engine.wasm` | MIT licence, third-party notices and Unicode licence in the app's licence screen, copied unchanged into `src/screens/more/blood/` (copy again when the compiler version changes) |
| [Workout Guide](https://github.com/bryllim/workout-guide) drawings, `aac5992` | CC BY-SA 4.0 (artwork), MIT (code) | In use: 25 offline drawings in `public/media/by-sa/`, recoloured dark, most with two frames side by side. No code taken | "Workout Guide by Bryl Lim (bryllim.com), based on Everkinetic (github.com/everkinetic/data), CC BY-SA 4.0" under each, with links and the changes |
| [Open Exercise Art](https://github.com/AlexMollard/Open-Exercise-Art), `8d996e2` | CC BY-SA 4.0 (artwork), GPL-3.0-or-later (tools) | In use: 23 offline drawings in `public/media/by-sa/`, recoloured dark. AI-made: each was looked at before use, none checked by a coach. No tools taken | "Exercise illustrations: Open Exercise Art / Alex Mollard, CC BY-SA 4.0 (AI-generated, human-reviewed by its author)" under each, with links and the changes |
| [Exercise Animations](https://github.com/RobinJue/free-exercise-animations), `9e84e04` | CC BY 4.0 | In use: push-up, hanging leg raise, glute bridge and single-leg glute bridge, converted from GIF to MP4 with a still. A days-old project. Its publisher does not document where the 3D figure in the four loops comes from | "© 2026 Robin Jüngerich · Exercise Animations · CC BY 4.0" under each, with links |
| [Barlow](https://github.com/jpt/barlow) and [Orbitron](https://github.com/theleagueof/orbitron) fonts | SIL OFL 1.1 | In use, cut down to basic characters; licences in `src/brand/fonts/` | Licence text kept with the fonts |
| Preact 11.3.0 | MIT | In use, in the built app | MIT notice on the licence screen |
| Vite, TypeScript, Playwright, axe | MIT, Apache-2.0, MPL-2.0 | Development only, not shipped | None |
| Icons in `public/icons/` | Ours | In use: app icons and the mark | None: made for this app from the owner's logo design |
| YouTube videos in `VIDEO_SOURCES_MANIFEST.md` | Owned by each channel | Shown only in YouTube's own player, after a tap; nothing stored | Channel name in plain text under the player, no link |
| [wod-timer](https://github.com/gaoryan86/wod-timer) | MIT | Reference for timer modes; no code copied | None unless code is copied |
| [Kalimory](https://github.com/wildebeast2521/Kalimory), openGym, LiftLog, Feeel, wger | GPL or AGPL | Ideas only; no code, text or tables | None needed |

Artwork under CC BY-SA stays in its own folder with its licence, and our edits of it stay under the same
licence: `public/media/by-sa/LICENCE.txt`. The exact credit and changes for every file are in `content/media.json`
and are shown in the app under the picture.

**Left out after looking at them:** the assisted pull-up drawings (a machine, not a band), the advanced tuck front
lever drawing (hips straight, so a harder position), the dumbbell split squat and step-up, the planche drawings used
for other exercises, the pull-up animation (it marks the chest as the working muscle), and others where a clearer
one existed. Eight exercises have no offline picture: frog stand, pseudo-planche push-up, band-assisted pull-up, split squat,
step-up, advanced tuck front lever, tuck planche and shoulder pass-through.

**Not used:** free-exercise-db photos, Gym visual GIFs, ExerciseDB text, Mixkit clips.
