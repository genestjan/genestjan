# The first playable part

One path, from first launch to first gear, on a phone, with sound. Nothing else is widened until this works on a real phone.
The world and the words come from [STORY.md](STORY.md). Training rules stay in the Blood engine.

## What the player does
| Step | Screen | Time | Leaves behind |
|---|---|---|---|
| 1 | Prologue, scrolled: 9 panels, ends on "Your hands are under you." | 60 s | `scenesRead: 1` |
| 2 | One line of safety, then choose the floor, the knees or the wall. One real push-up | 30 s | `safetyAcceptedAt`, one logged set of 1 rep |
| 3 | "...One." The page turns white, the title appears | 5 s | |
| 4 | Who are you: look (hair, face, build, skin, colours) and the three questions that place you | 60 s | `look`, `onboardedAt`, overrides |
| 5 | Chapter 1, episode 1: the stairs, Pim, Dado, the Slab | 90 s | `scenesRead: 2` |
| 6 | The fight: `duck-under`, `jab-cross` and one easy push, 3 rounds, real sets | 4 min | an ordinary session with ordinary sets |
| 7 | The Slab goes to its knees when its health is really gone, never before | 10 s | |
| 8 | The gift: wrist guards, worn at once on the character | 10 s | `relic: "docker-guards"` |
| 9 | Finish: at most three cards, then home, where the next Keeper waits | 15 s | |

Skipping any panel, or stopping the fight early, reaches the same Finish with what was really done.

## Rules for the engine (one new op, `story.board`)
Everything is worked out again from the logs, like the rewards. Nothing about a boss is stored, so nothing can be lost or claimed twice.
- A day can land at most 12 hits. A set that counts is one hit. More sets than that are logged as always and do nothing to the Keeper: nobody is
  paid to overtrain.
- A hit does 10. A move the Keeper is weak to does 15. Reps, holds, wall and floor versions all hit alike.
- On a recovery day (the same test the rewards use) a check-in or a breathing session lands 40, and strength sets land nothing.
- Health: the first Keeper has 60, so an ordinary first fight frees it. The rest have 240 to 420, about three to four training days each.
- Damage left over never carries to the next Keeper. The next one appears the day after.
- A worn relic has one small, stated effect. Docker's guards: the first hit of a day does 10 more. Effects never stack beyond 20 a day.
- Episodes open by training days: two for each chapter, at most one a day, and never close.
- Reply: chapter, Keeper id, health, left, hits today, freed (id and day), relics owned, episodes open.

## New stored data (one commit)
- Settings: `music`, `effects` (0 to 100, 0 is off), `relic`, `look` (none until the player makes one).
- New list `breaths`: id, day, atMs, pattern, seconds. A backup without it is read as an empty list.
- No photo, no body measurement and no age in this part.

## Drawing
One WebGL context for the whole app. `src/world/theatre.ts` draws a **shot**: place, camera, actors with poses, effects.
- A story panel is a shot drawn once into a picture. Only the panel in view moves.
- The fight is a shot that never ends: the character does the exercise at its pace, every beat is a hit, the finished set is the big one.
- Home is a shot with nobody moving but the breath and the cracks.
- No WebGL, or a slow phone: panels stay pictures, the fight keeps its words, numbers and sounds. Training always works.

## Order
1. Lead: engine op, stored data, contract, words, routes. Everything else waits for this commit.
2. Side by side, each in its own worktree: poses for the 72 moves; sounds and music; breathing screen.
3. Lead: theatre, reader, first rep, fight, gift, Finish, home.
4. Phone test by Jan before any second Keeper is drawn.
