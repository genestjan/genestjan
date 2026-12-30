# Brand: Blood Calisthenics

Source: Jan's brand sheet and four-screen design sheet, 2026-12-30. Tagline: Master Gravity.

## Logo
`src/brand/mark3d.js` draws the emblem live in 3D. No library, no image files. `lockup.js` adds the full name.
Demo page: `src/brand/index.html`.

| Seen in the first version | Done about it |
|---|---|
| The sheet says "interlocking rings" but only one ring is visible | The drop's body is now a circle the same size as the ring, and the two are linked |
| Over and under was only suggested by cuts | Strands have real depth; an invisible collar cuts an even gap at every crossing |
| Upper bowl of the B wider than the lower, so it read as a 3 | Lower bowl is the larger one |
| Loose notch at the bottom left | Removed |
| Bevels blur below about 48 px | Flat files `mark-red.svg`, `mark-white.svg`, `mark-black.svg` |

| Where in the app | Motion |
|---|---|
| First launch | Full opening, about 3.5 s, tap to skip |
| Live session | `setBuild(reps / target)`: each rep adds a piece |
| Set or skill finished | `beat()` with sparks |
| Loading | Mark only |

It stops drawing when off screen, and holds still when the phone asks for reduced motion.
Limit 3D logos to one per screen in the app, to save battery.

## Colours
Arterial Red `#FF1E27`, Blood Crimson `#9E0018`, Forged Black `#0B0C10`, Kinetic Grey `#D8DEE9`.
Small red text on black uses `#FF1E27`; crimson is for fills only, because it is too dark to read on black.

## Type
BLOOD is drawn from our own shapes. Barlow for text, Orbitron for the tagline and big numbers.
Both are SIL Open Font License and stored in the app.

## The design sheet, screen by screen
| Screen | v1 | Later or changed |
|---|---|---|
| Skill Forge | Constellation tree, real unlock rules, level and XP worked out from logged sets | List view added for screen readers |
| Kinetic HUD | Rep ring, tempo line, big buttons, swap to easier | Camera form check is v2, on the device only; never shown as working before it is |
| Form Lab | Video, phase buttons, speed, easier and harder slider, cues | Mirror only on own or open clips; two angles once we have own clips |
| Momentum Engine | Streak, weekly volume, daily and weekly challenges, trophies | Arena duels need accounts and a server, so not in v1. No made-up opponents |

Streaks count planned rest days as kept, so the app never pushes someone to train hurt.
Text errors on the sheet to avoid copying: "San", "Hep", "Fach", and Level 32 beside an "X2" badge.
