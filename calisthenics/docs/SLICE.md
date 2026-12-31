# The first playable part

One path, from first launch to first gear, on a phone, with sound. Nothing else is widened until this works on a real phone.
The world and the words come from [STORY.md](STORY.md). Training rules stay in the Blood engine.

## What the player does
| Step | Screen | Time | Leaves behind |
|---|---|---|---|
| 1 | Prologue, scrolled: 9 panels in the first person and in silhouette, because the player has no face yet. Ends on "Your hands are under you." | 60 s | |
| 2 | One line of safety, then the floor, the knees or the wall. One real push-up | 30 s | one set of 1 rep, in a session called `prologue` |
| 3 | "...One." The page turns white, the title appears | 5 s | `scenesRead: 1` |
| 4 | Who are you: look (hair, face, build, skin, colours), the full safety text, and the three questions that place you | 60 s | `look`, `safetyAcceptedAt`, `onboardedAt`, overrides |
| 5 | Episode 1: the stairs, Pim, Dado, the Slab | 90 s | `scenesRead: 2` |
| 6 | The fight: 3 rounds of `duck-under`, the chosen push-up, `jab-cross`. Real sets | 4 min | an ordinary session with ordinary sets |
| 7 | The Slab goes to its knees when its health is really gone, never before | 10 s | `freed` |
| 8 | The gift: wrist guards, worn at once on the character | 10 s | `relic: "docker-guards"` |
| 9 | Finish: at most three cards, then home, where the next Keeper is a shape in the dark until tomorrow | 15 s | |

Skipping any panel, or stopping the fight early, reaches the same Finish with what was really done. Steps 1 to 5 live inside the welcome page, and
closing the app in the middle comes back to the same step.

## Rules for the engine (`engine/story.blood`, op `story.board`)
Everything is worked out again from the logs, like the rewards. The one thing kept is the day each Keeper was set free, so neither a deleted set nor a
later change to the numbers can put one back.
- One set is one hit of 10. A move the Keeper is weak to hits for 15. Reps, holds, wall and floor all hit alike, and so does a set that broke down: an
  honest answer about form never costs anything. The left and right of a one-sided move are one hit: the first side
  lands half, rounded up, and the other brings the rest. Warm-up mobility is none.
- A day lands at most 12 hits, the hard ones first. More sets are logged as always and do nothing to the Keeper: nobody is paid to overtrain.
- On a recovery day (the same test the rewards use) a check-in, a breathing exercise or easy mobility lands 40, or 60 once the nurse's scarf is owned. Training all the same lands no more
  than that, and nothing can fall: the last 10 are kept for a day of training.
- Health: 120 for the first Keeper, 300 to 600 for the rest. The opening push-up and the first fight do 130, and the last jab is the one that ends
  it. At three days a week and twelve sets a day the season takes two to four months (a test plays it through).
- Damage left over never carries over. The next Keeper is met the day after.
- Gifts always work, worn or not, so changing what you wear never changes the past. Docker's guards: the first hit of a day does 10 more.
- Episodes: the prologue and episode 1 are open from the start. Then one for each Keeper, the day after the last one fell
  (ADR-009). So never more than one a day, never ahead of the fight, and none ever closes. The last one opens at once.
- The single rep of the prologue counts as a rep and a hit, and is never used to set a target.

## New stored data (one commit)
- Settings: `music`, `effects` (0 to 100, 0 is off), `look` (none until the player makes one; limits are checked in `engine/backup.blood`), `relic`
  (what the character wears), `freed` (days).
- New list `breaths`: id, day, atMs, pattern, seconds. A backup without it is read as an empty list.
- No photo, no body measurement and no age in this part.

## Drawing
One WebGL context for the whole app. `src/world/theatre.ts` draws a **shot**: place, camera, actors with poses, effects.
- A story panel is a shot drawn once into a picture. Only the panel in view moves.
- The fight is a shot that never ends: the character does the exercise at its pace, every beat is a hit, the finished set is the big one.
- Home is a shot with nobody moving but the breath and the cracks.
- No WebGL, or a slow phone: panels stay pictures, the fight keeps its words, numbers and sounds. Training always works.

- `jab-cross` and `duck-under` have no training tempo, so the pose data carries a pace that is only for showing. What is logged is what the player confirms.

## Order
1. Lead: engine op, stored data, contract. Done first.
2. Beside it, one worker: sounds and music.
3. Lead: poses for the three push-ups, `duck-under` and `jab-cross`, theatre, reader, first rep, fight, gift, Finish, home.
4. Phone test by Jan. Only then: the other poses, the breathing screen, a second Keeper.
