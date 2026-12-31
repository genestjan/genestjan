# The game layer

A training app that plays like a levelling story. The genre is the "system" story: a weak nobody, glowing status windows, ranks
E to S, quests, bosses. The world, names, words and art are our own. Nothing is taken from any published series.

**Rule above all others:** the game never lies about training. Every number comes from logged sets (docs/REWARDS.md). The plain
name of a thing is always next to its game name, so nobody has to learn a language to do a push-up.

## The world
See [STORY.md](STORY.md): the only source for the world, names and words. The first draft (Risers, the System, the Gate, Mara, Teo) is dropped.

## Training words and game words
| Training | Game |
|---|---|
| Workout | A Well, with the rank of its programme |
| Block | A floor of the Well |
| Set done | A hit. The floor's bar drops |
| Rest | Recover. The heart ring slows down |
| Skill close to mastered | Its trial: the real standard, shown as what is left to do |
| Skill mastered | Its Mark: the skill card turns to foil, the next skills open |
| Story boss | One of the ten Keepers. Takes damage from every real set, plus its own fight rounds. Never the same thing as a skill |
| Three training days in a week | Chest |
| Rest day | Recovery quest, same XP as any other |

## The loop
Open: a System window with today's three quests and one big Start. Train: floors, hits, a record or two. Finish: a chain of
windows (XP counting up, level, record, quest, medal, new scene). Then a last line: what waits next time. 30 seconds, then done.

## Screens
1. **Quest** (home): rank badge, level bar, flame with shields. System window: today's Well, its picture, minutes, Start. Three
   quests. The Keeper with its health. Check-in as one row of five faces.
2. **Skills**: the constellation, and the same 60 skills as cards: dark, training, foil.
3. **Story**: scenes in order. Locked ones show the level that opens them and one teasing line.
4. **Status**: rank, path, six stats as a hexagon, chest shelf, medals, calendar, charts.
5. **More**: settings, equipment, backup, privacy, safety.
6. **Live workout**: big ring with the number, plus and minus beside it, floor bar on top, drawing or clip in the free space, one
   red button.

## Look
Near-black with a dark red glow. Windows with cut corners, thin bright edges and corner brackets, opening from a line of light.
Condensed capitals for headings. White line drawings like manga panels. Red is the default; two other System colours can be
picked at the start, more come from chests. Sparks, sound and vibration on every hit; all of them can be turned off.

## Kept out on purpose
Paying, loot odds, timers that run out, lost levels, guilt messages, made-up rivals, leader boards without real people, reward for
training sore or past the daily limit.

## Real 3D inside the app
**Not Unreal Engine 5.** Epic removed its web export years ago, so it cannot run on the website or in this Android shell. A native
build would be hundreds of MB against 0.6 MB, would need a new app from scratch, and would drain a phone that has to last a workout.
**Three.js** (MIT) draws on the phone's own graphics chip, inside the page, offline.

| Scene | Where | What happens |
|---|---|---|
| Home | Behind the Start button | Your character on guard, the Keeper of the chapter behind, its cracks showing how much is left |
| The fight | Live workout | Your character does the exercise at its real pace. Every finished set lands on the Keeper |
| Episodes | Story | The same characters, drawn into panels |

Rules: every shape is made by code, so no models to download or license. Loaded after the page works, never before. At most 30 frames a
second and 1.5 pixels per dot. Stops when hidden, during typing and with reduced motion (one still picture). No WebGL, or a slow
phone: the drawn background stays and nothing is missing. The scene is decoration, so every fact is also text on the page.
