# Product spec

## Who it is for
Someone training with their own body weight and no tools at all, mostly on a phone held in one hand,
sometimes with no signal.

**No tools, ever:** every exercise, programme, quest and boss works with a floor and a wall. Swords and
other gear exist on screen only.

## MVP (v1.0.0)
| Area | Must do |
|---|---|
| Onboarding | Short safety note, theme, sound and vibration, a three-question baseline check that places the user on each path |
| Library | 72 exercises in seven categories (Push, Back, Core, Legs, Skills, Mobility, Fight); search; poster on each card; filters for category, muscle, level, skill path, favourites and "ready for me" |
| Exercise page | Where there is a video, with speed (0.25, 0.5, 0.75, 1), sound on or off, full screen, section loop and jump buttons outside the player; setup, steps, breathing, tempo, muscles, mistakes and fixes, safety, warm-up, ready-to-progress check, easier and harder links |
| Skill tree | Locked, Training, Mastered, with the exact standard needed; "train anyway" with a confirmation |
| Programs | Beginner full body, push/back/legs, 20-minute minimalist, core and mobility, skill prep, Fight Camp |
| Builder | Sets, reps, holds, supersets, circuits, EMOM, AMRAP, Tabata, tempo |
| Live session | Big buttons, rest countdown, sound, vibration where supported, screen kept awake, video drawer, swap to easier or harder, log reps, seconds, tempo, RPE, form and notes |
| Progress | Calendar, streak, bests, volume, check-in, next-step suggestion with its reason |
| Data | Works offline after first load, survives reload, JSON backup and restore, CSV export, storage size and clear cache |

## What differs from the brief, and why
| Brief | MVP | Reason |
|---|---|---|
| Offline video | Only for clips we own or that are openly licensed; some exercises show an openly licensed drawing, and every one has written steps offline | YouTube does not allow offline copies |
| Mirror and caption overlay on every video | Same: own or open clips only | YouTube player rules |
| Verified video on every exercise | A video is optional (owner's decision); the ones there are checked by machine, and form by a person before release | Many moves have no vetted video, and a video id is never made up |
| Pulling strength | Back moves on the floor only | With no bar and no weights they cannot replace pull-ups, and the app must not claim they build the biceps |
| Downloadable routine packs | Text and any own or open clips | Same licence limit |

## Later
- **v1.1:** own filmed clips for the first 15 exercises, own drawings, reminders, more programs.
- **v2:** self-recorded form check kept on the device, voice coach, optional encrypted sync, wearables.

## Not in scope
Accounts, tracking, ads, payments, medical or rehab advice, diet.

## Done means
Every must-do row has a passing automated test, plus a person has watched every video and tried
one full session on a real phone.
