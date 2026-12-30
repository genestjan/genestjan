# Benchmark matrix: calisthenics / workout apps, exercise data, interval timers

Researched 2026-12-30 (UTC). Shallow clones (depth 1, default branch); no cloned code was run.
Dates are HEAD commit dates. Size is the checkout on disk without .git (approximate, includes assets); it is not a lines-of-code count.
Stars: not checked for any repo. This is a research reading of licence files, not legal advice.
Not reachable: f-droid.org (did not resolve), codeberg.org and gitea.com (proxy 403), clerk.context7.com (incidental 403). Cloning https://github.com/mnxn/hiit failed with a credential prompt (it may be private, moved or removed), so it was not evaluated. FitoTrack and Massive were not evaluated.
The app stack is not settled: CLAUDE.md in this repo says Next.js 14 static export on GitHub Pages, the wider brief proposes "Blood". Portability notes below assume neither.

12 repos are evaluated in tables A to D. Three more (wrkout/exercises.json, Calisthenics Memory, Liftosaur) are listed in table E as also inspected.
Reuse categories: PERMISSIVE = copy, keeping the notice. COPYLEFT = ideas only unless the new app adopts a compatible licence (take features from READMEs and screens, do not transcribe source, catalogues or progression tables). RESTRICTED = custom terms. 

## A. Calisthenics and bodyweight apps

| Repo | Code licence (read from file) | Data / media licence | Last commit | Size | Stack | Worth re-implementing | Reuse |
|---|---|---|---|---|---|---|---|
| [Kalimory](https://github.com/wildebeast2521/Kalimory) | GPL-3.0 ([LICENSE](https://github.com/wildebeast2521/Kalimory/blob/d6f344028321a5da5e84078fe8e05e9948696264/LICENSE)); credits say GPL-3.0-only | Catalogue text, cues, standards, chains: GPL-3.0-only, written for the project; muscle outlines MIT; sounds synthesised by the project ([Credits](https://github.com/wildebeast2521/Kalimory/blob/d6f344028321a5da5e84078fe8e05e9948696264/docs/wiki/Credits.md)) | 2026-12-30 | ~37 MB | Android, Kotlin (Gradle) | 325 steps in 54 progressions; "standard to start / move on"; suggestions that explain themselves; nothing locked; readable-from-the-floor workout screen; JSON backups; Strong/Hevy/FitNotes import ([README](https://github.com/wildebeast2521/Kalimory/blob/d6f344028321a5da5e84078fe8e05e9948696264/README.md)) | COPYLEFT. Best feature model |
| [Feeel](https://gitlab.com/enjoyingfoss/feeel) | AGPL-3.0-or-later + app-store exception; forks must rename ([LICENSE](https://gitlab.com/enjoyingfoss/feeel/-/blob/1b939a57f6e1dc05b0f8e38f166e18107ada4b16/LICENSE)) | LICENSE says descriptions and illustrations are CC BY-SA 4.0, but the bundled text JSON is wger-style with per-record CC BY-SA 4, BY-SA 3 and CC0 (see bundle list); per-image credits in [local_exercise_images.json](https://gitlab.com/enjoyingfoss/feeel/-/blob/1b939a57f6e1dc05b0f8e38f166e18107ada4b16/assets/json_supplements/local_exercise_images.json); sounds CC0 and CC BY 3.0 | 2024-12-26 (two years old) | ~17 MB | Flutter | Simple guided bodyweight workouts, low-poly illustrations (53 files in assets/exercise_images, including a placeholder) | Code COPYLEFT; media reusable only per image, see the bundle list |

## B. Workout trackers

| Repo | Code licence | Data / media licence | Last commit | Size | Stack | Worth re-implementing | Reuse |
|---|---|---|---|---|---|---|---|
| [openGym](https://github.com/DuarteSantos8/openGym) | AGPL-3.0, narrow app-store exception ([LICENSE](https://github.com/DuarteSantos8/openGym/blob/1160bc003c7f568482331a089dcba18e6a472036/LICENSE), [NOTICE](https://github.com/DuarteSantos8/openGym/blob/1160bc003c7f568482331a089dcba18e6a472036/NOTICE.md)) | A Gitea copy appears in search results; it was unreachable, so I did not confirm which is canonical (the GitHub repo is what I inspected). Media is Gym visual, licensed to openGym only, explicitly not reusable. Some exercise text comes from ExerciseDB v1 ([NOTICE](https://github.com/DuarteSantos8/openGym/blob/1160bc003c7f568482331a089dcba18e6a472036/NOTICE.md)) | 2026-12-13 | ~380 MB | React + Vite + TypeScript PWA, Capacitor, self-hosted server | Progression modes (linear, double, triple, time) with a reason for each target; bodyweight exercises with no load column; rest timer; rotation scheduling; edit past workouts; JSON/CSV export; wake lock ([README](https://github.com/DuarteSantos8/openGym/blob/1160bc003c7f568482331a089dcba18e6a472036/README.md)) | COPYLEFT; media NEVER |
| [LiftLog](https://github.com/LiamMorrow/LiftLog) | AGPL-3.0 ([LICENSE](https://github.com/LiamMorrow/LiftLog/blob/48d5e0d0fe31bcab41dca5bec2ac720f04515d04/LICENSE)) | No bundled exercise media found in a filename scan | 2026-12-30 | ~31 MB | React Native / Expo | Fast logging; local-first; optional end-to-end encrypted sync; CSV import ([README](https://github.com/LiamMorrow/LiftLog/blob/48d5e0d0fe31bcab41dca5bec2ac720f04515d04/README.md)) | COPYLEFT |
| [Flexify (README title "Flex")](https://github.com/brandonp2412/Flexify) | MIT, "Copyright 2024 Flex" ([LICENSE.md](https://github.com/brandonp2412/Flexify/blob/8040248f46a569f98311c2ec3777d10cb6338cd4/LICENSE.md)) | No exercise media found in a filename scan | 2026-12-30 | ~65 MB | Flutter, Drift (SQLite) | Plans, rest timer, history graphs, offline data ([README](https://github.com/brandonp2412/Flexify/blob/8040248f46a569f98311c2ec3777d10cb6338cd4/README.md)) | PERMISSIVE (Dart, so port logic rather than copy) |
| [workout-cool](https://github.com/Snouzy/workout-cool) | MIT ([LICENSE](https://github.com/Snouzy/workout-cool/blob/960055dc09a25385f44f997374b2cfe43ac5261a/LICENSE)) | Only a [sample CSV](https://github.com/Snouzy/workout-cool/blob/960055dc09a25385f44f997374b2cfe43ac5261a/data/sample-exercises.csv) is in the repo; it links YouTube videos and thumbnails. MIT does not cover those videos | 2026-12-10 | ~14 MB | Next.js 16, Prisma, server + database | Workout builder (equipment then muscles then exercises), attribute-based exercise model, i18n ([README](https://github.com/Snouzy/workout-cool/blob/960055dc09a25385f44f997374b2cfe43ac5261a/README.md)) | PERMISSIVE code; needs a server, so partial fit for static/offline |
| [wger](https://github.com/wger-project/wger) | AGPL-3.0-or-later ([LICENSE.txt](https://github.com/wger-project/wger/blob/d4ce46b9e8ea22bddc4173e06c246b31abed52c3/LICENSE.txt), [README](https://github.com/wger-project/wger/blob/d4ce46b9e8ea22bddc4173e06c246b31abed52c3/README.md)) | Per record: CC BY-SA 3, CC BY-SA 4, CC0, CC BY 4, ODbL exist ([licenses.json](https://github.com/wger-project/wger/blob/d4ce46b9e8ea22bddc4173e06c246b31abed52c3/wger/core/fixtures/licenses.json)); author and source URL fields on each record ([model](https://github.com/wger-project/wger/blob/d4ce46b9e8ea22bddc4173e06c246b31abed52c3/wger/utils/models.py)) | 2026-12-22 | ~24 MB | Python / Django | Routine model with automatic progression rules | Code COPYLEFT; data usable with per-record filtering |

## C. Exercise databases

Counts below were measured in the clones.

| Repo | Licence claim | Text / JSON verdict | Images verdict | GIF / video verdict | Last commit | Size |
|---|---|---|---|---|---|---|
| [free-exercise-db](https://github.com/yuhonas/free-exercise-db) 897 records, 191 "body only" | Unlicense ([LICENSE](https://github.com/yuhonas/free-exercise-db/blob/a304abf2afcf2d2e89db658431f2a1ae52b5ebf1/LICENSE)) | Claimed public domain, derived from wrkout. Names/muscles/equipment are low risk; prose origin unverified | **DO NOT BUNDLE.** Its own [README](https://github.com/yuhonas/free-exercise-db/blob/a304abf2afcf2d2e89db658431f2a1ae52b5ebf1/README.md) says do not assume the images are public domain. [Issue 13](https://github.com/yuhonas/free-exercise-db/issues/13) is unresolved; commenters suspect third-party sources (unconfirmed). Sampled image is a professional gym photo | none | 2026-12-20 | ~107 MB |
| [hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset) 1,324 records, 325 "body weight" | MIT **with media exception** ([LICENSE](https://github.com/hasaneyldrm/exercises-dataset/blob/7455efae41b330c265e7cd4b78dfa848e7ce5ebd/LICENSE)) | **Doubtful.** openGym records that this text originates from ExerciseDB v1 ([NOTICE](https://github.com/DuarteSantos8/openGym/blob/1160bc003c7f568482331a089dcba18e6a472036/NOTICE.md)); I did not verify that the publisher could relicense it | **DO NOT BUNDLE.** (c) Gym visual; repo says it has permission, which does not pass to you ([NOTICE.md](https://github.com/hasaneyldrm/exercises-dataset/blob/7455efae41b330c265e7cd4b78dfa848e7ce5ebd/NOTICE.md)) | **DO NOT BUNDLE**, same terms. [Gym visual terms](https://gymvisual.com/content/3-terms-and-conditions-of-use) (not read) | 2026-07-16 | ~169 MB |
| [RepDB free tier](https://github.com/sergei-argutin/exercise-dataset) 708 records, 1,231 stills | Code MIT; data and images custom "RepDB Free Tier" ([LICENSE-DATA.md](https://github.com/sergei-argutin/exercise-dataset/blob/b4b592fcb22bd74cb78ec177bd6ba670049b7f36/LICENSE-DATA.md)) | RESTRICTED: in-app use with visible credit; "You may not republish, resell, or repackage the dataset ... as a dataset, dataset repository, or API" | RESTRICTED, same terms; no generative-AI derivation. Publisher states the work is original, made with AI tools as one step (self-declared, not verified) | Animations in premium-samples/ are evaluation only; do not ship | 2026-12-29 | ~44 MB |

ExerciseDB itself: the [exercisedb-api repo page](https://github.com/exercisedb/exercisedb-api) shows AGPL-3.0 and a separate terms link; it states no media licence that I could see. Treat its data and GIFs as not reusable.

## D. Interval timers

| Repo | Licence | Media | Last commit | Size | Stack | Worth re-implementing | Reuse |
|---|---|---|---|---|---|---|---|
| [web5-tabata-timer](https://github.com/andorsk/web5-tabata-timer) | MIT, (c) 2024 Andor Kesselman ([LICENSE](https://github.com/andorsk/web5-tabata-timer/blob/fa64480d69089efcded385a6aaaf1f3304c993d9/LICENSE)) | public/sounds/short_beep.wav: origin not stated, do not copy | 2024-05-13 (stale) | ~19 MB | Next.js 14.2.3, React 18, next-pwa, Web5 storage ([package.json](https://github.com/andorsk/web5-tabata-timer/blob/fa64480d69089efcded385a6aaaf1f3304c993d9/package.json)) | Routine editor, saved sessions, vibrate at 3 s, "run in background" (author's checklist, not tested) ([README](https://github.com/andorsk/web5-tabata-timer/blob/fa64480d69089efcded385a6aaaf1f3304c993d9/README.md)) | PERMISSIVE; same framework major; drop Web5 |
| [wod-timer](https://github.com/gaoryan86/wod-timer) | MIT, (c) 2026 Ryan Gao ([LICENSE](https://github.com/gaoryan86/wod-timer/blob/95d1558c5935ef33a8d231026044a3654018625e/LICENSE)) | tones handled by audio_manager.js | 2026-03-22 | ~1 MB | Plain HTML/CSS/JS, Three.js background, Tauri | EMOM, AMRAP, For Time, Time Cap, Tabata, clock; countdown cues; last-5-seconds warning ([README](https://github.com/gaoryan86/wod-timer/blob/95d1558c5935ef33a8d231026044a3654018625e/README.md)). No service worker found, so not offline-installable as is | PERMISSIVE; best small source for timer modes |

## E. Also inspected (not counted in the 12)

| Repo | Licence | Data / media | Last commit | Size | Note |
|---|---|---|---|---|---|
| [Calisthenics Memory](https://github.com/Gonbei774/CalisthenicsMemory) (GitHub is a read-only mirror; canonical is Codeberg, not reachable) | GPL-3.0 ([LICENSE](https://github.com/Gonbei774/CalisthenicsMemory/blob/428e0a3b8f22318c37cd5ab42e6dc3be0b712d26/LICENSE)) | No separate media licence found | 2026-07-20 (mirror only; upstream may be newer) | ~7 MB | Upstream of Kalimory. Android, Kotlin. Record vs guided mode; dynamic/isometric and unilateral/bilateral exercise types; interval mode; calendar and graphs; JSON/CSV export ([README](https://github.com/Gonbei774/CalisthenicsMemory/blob/428e0a3b8f22318c37cd5ab42e6dc3be0b712d26/README.md)). COPYLEFT |
| [Liftosaur](https://github.com/astashov/liftosaur) | AGPL-3.0 ([LICENSE](https://github.com/astashov/liftosaur/blob/c33d2ed705c2e05028ed93c8ee550c92420f08ae/LICENSE)); a vendored iOS package has its own licence | Exercise media provenance not audited | 2026-12-27 | ~136 MB | TypeScript, React, PWA with native wrappers. Scriptable progression and deload logic; offline mode ([README](https://github.com/astashov/liftosaur/blob/c33d2ed705c2e05028ed93c8ee550c92420f08ae/README.md)). COPYLEFT |
| [wrkout/exercises.json](https://github.com/wrkout/exercises.json) | Unlicense ([LICENSE.md](https://github.com/wrkout/exercises.json/blob/5994bea047eee4d39a2c0872be3dd8fdd258ba31/LICENSE.md)) | Text: Claimed public domain; no source statement found. Images: **DO NOT BUNDLE.** Upstream of the above; no image source stated in the [README](https://github.com/wrkout/exercises.json/blob/5994bea047eee4d39a2c0872be3dd8fdd258ba31/README.md). Video: none in this repo (README advertises a separate commercial set) | 2025-02-16 | ~108 MB | Upstream of free-exercise-db |

## Attribution text needed (only if you use the item)

1. MIT code (Flexify, workout-cool, web5-tabata-timer, wod-timer): ship each repo's full copyright line and MIT permission notice in a THIRD_PARTY_NOTICES file, e.g. "Copyright (c) 2026 Ryan Gao", "Copyright (c) 2024 Andor Kesselman", "Copyright (c) 2023 Mathias Bradiceanu", "Copyright (c) 2024 Flex".
2. RepDB: visible link "Exercise data by RepDB (repdb.co)" ([ATTRIBUTION.md](https://github.com/sergei-argutin/exercise-dataset/blob/b4b592fcb22bd74cb78ec177bd6ba670049b7f36/ATTRIBUTION.md)).
3. wger records: per item "<title>" by <license_author>, <licence name and URL>, source URL, "changes: ..." and ShareAlike for adapted BY-SA material.
4. Feeel images: copy the exact per-image `license` string (it names the source and its licence). The output is CC BY-SA 4.0, so ShareAlike applies to adaptations.
5. free-exercise-db / wrkout: none required under Unlicense; credit anyway.

## MVP feature shortlist, ranked by value

1. Progression chains with regressions and a written "move on" standard per step (Kalimory). Write your own ladders and numbers.
2. Fast set logging for reps, holds (seconds), assisted/added load and per-side work (openGym, Calisthenics Memory).
3. Guided session with automatic rest timer, large type, wake lock, sound plus text cues (Kalimory, openGym, Flexify).
4. Interval modes: EMOM, Tabata, AMRAP, custom work/rest (wod-timer; Calisthenics Memory interval mode). Derive time from timestamps, not tick counts, so backgrounded tabs do not drift (my recommendation, not taken from a repo).
5. Local-only storage with JSON export/import and CSV export, versioned schema (Kalimory, openGym, Calisthenics Memory).
6. Next-target suggestion that states why and never changes anything without consent (Kalimory, openGym).
7. History, calendar and personal bests (Kalimory, openGym).
8. Equipment filter and simple weekly plan or rotation (openGym, workout-cool).
Later: muscle map (MIT sources: [MuscleMap](https://github.com/melihcolpan/MuscleMap), [react-body-highlighter](https://github.com/GV79/react-body-highlighter); licences as reported by openGym and Kalimory, not read by me), competitor-app import, encrypted sync.

## Data we can legally bundle

### Safe
- Your own exercise names, instructions, cues, progression ladders, sounds (synthesised) and illustrations or videos you film yourself with the performer's consent. This is the only option here with no open provenance question.
- wger CC0 text, but it is tiny: in the fixtures, 20 exercises are CC0 on both the base record and the translation, 20 of those translations are English, and only 7 of the English ones are bodyweight (equipment id 7 is "none (bodyweight exercise)" in [equipment.json](https://github.com/wger-project/wger/blob/d4ce46b9e8ea22bddc4173e06c246b31abed52c3/wger/exercises/fixtures/equipment.json)): Hollow Hold, Wall Squat, Dips, Squat Thrust, Shoulder Shrug, Cycling, Handstand Pushup. Do not plan a catalogue around CC0.

### Safe with conditions
- wger CC BY-SA text: attribution per record; adaptations stay BY-SA. Fixtures hold 872 base records (719 BY-SA 4, 133 BY-SA 3, 20 CC0; 235 bodyweight) and 2,035 translations across languages (1,606 BY-SA 4, 344 BY-SA 3, 85 CC0) ([base](https://github.com/wger-project/wger/blob/d4ce46b9e8ea22bddc4173e06c246b31abed52c3/wger/exercises/fixtures/exercise-base-data.json), [translations](https://github.com/wger-project/wger/blob/d4ce46b9e8ea22bddc4173e06c246b31abed52c3/wger/exercises/fixtures/translations.json)). No real exercise images are in the fixtures I listed (only test-exercise-images.json), so images need the live API, which I did not query.
- Feeel images, per image: 61 licence records, of which 34 are traced from YouTube videos (all 34 records state CC BY 3.0 for the source video; I did not check any video), 27 from other sources (US military, stock/CC, private submissions, own work). Use the 27 first after spot-checking; one (kettlebell deadlift) runs through a stock-site chain. Treat the 34 as unverified until each video's CC licence is confirmed on YouTube.
- Feeel text ([exercisebaseinfo.json](https://gitlab.com/enjoyingfoss/feeel/-/blob/1b939a57f6e1dc05b0f8e38f166e18107ada4b16/assets/json/exercisebaseinfo.json)): 411 base records (256 BY-SA 4, 135 BY-SA 3, 20 CC0); nested translations 1,291 (1,187 BY-SA 4, 82 BY-SA 3, 22 CC0). Honour the per-record licence and author, not the blanket 4.0 statement.
- RepDB free tier JSON + flat stills: credit link, in-app use only. The [README FAQ](https://github.com/sergei-argutin/exercise-dataset/blob/b4b592fcb22bd74cb78ec177bd6ba670049b7f36/README.md) says an open-source app must "fetch the data and images at build time" and "keep the raw files and modified copies out of your public repository", and a public website may load images it displays but must not publish "a browsable bucket, a JSON index linking to the full image collection, a bulk download or an API". A static PWA ships its data as fetchable files, so ask support@repdb.co whether that is acceptable. Not an open licence.
- free-exercise-db facts only (names, muscles, equipment, level), as a checklist, the way Kalimory says it does.

### Do not bundle / unverified
- free-exercise-db and wrkout images (provenance unresolved); their instruction prose is unverified.
- Any Gym visual stills or GIFs (hasaneyldrm, openGym), and hasaneyldrm / ExerciseDB text.
- RepDB premium-samples animations.
- YouTube videos or thumbnails (workout-cool sample): linking or embedding is a separate question from bundling, and embeds do not work offline.
- GPL/AGPL catalogues and text (Kalimory, openGym) unless the app is released under a compatible licence.
- Unsourced sound files.

## Open uncertainties
- No open source of exercise **video** with clean provenance was found. This affects any "offline video" requirement: plan to film or commission it.
- Codeberg upstream of Calisthenics Memory not inspected.
- Which openGym host is canonical was not confirmed.
- Filename scans (LiftLog, Flexify) are not a full asset audit.
