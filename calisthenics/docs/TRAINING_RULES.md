# Training rules

The engine computes exactly this. Each example is a test. Targets are our own coaching defaults, need a
qualified coach's review before public launch, and are not medical advice.

## 1. A set that counts
Form is `Clean` or `Ok`, effort (RPE) is not given or at most 9, and there is no band help. Every exercise
is done with the body alone, so the screens never add weight or a band.

## 2. Mastered
In **one session**, at least `mastery.sets` counting sets each reach `mastery.target`. For one-sided
exercises Left and Right each need that many; a set logged as `Both` counts for both sides. Mastery is kept.
`percent` = best session's top sets, each capped at the target, summed, divided by sets x target, rounded
down. One-sided: the weaker side.

| Push-up needs 3 x 12 | Result |
|---|---|
| 12, 12, 12 Clean in one session | Mastered, 100 |
| 12, 12 on Monday and 12 on Tuesday | Training, 66 |
| 12, 12, 10 | Training, 94 |
| 12, 12, 12 with the last `BrokeDown` | Training, 66 |

## 3. Tree states
1. **Mastered:** by logs, by an override of `Mastered`, or because a harder exercise that needs it is mastered.
2. **Training:** every requirement is satisfied, or the user chose "train anyway" (`early: true`).
3. **Locked:** otherwise. `missing` lists the direct requirements not yet mastered.

| Case | Result |
|---|---|
| Nothing logged; push-up needs knee push-up | Locked, missing knee push-up |
| Full bridge mastered, nothing else logged | Reverse plank, reverse tabletop and wall angel are Mastered (`Implied`) |

## 4. Baseline placement
Three answers: push-ups in a row, seconds of plank, squats in a row. They give a start in all seven categories.

| Category | Answer | Start | Marked mastered |
|---|---|---|---|
| Push, full push-ups | 0 / 1 to 4 / 5 to 11 / 12+ | wall push-up / knee push-up / push-up / diamond push-up | none / wall / knee / push-up |
| Core, plank seconds | under 20 / 20 to 44 / 45+ | dead bug / plank / hollow hold | none / dead bug / plank |
| Legs, squats | under 15 / 15 to 29 / 30+ | squat / split squat / shrimp squat | none / squat / split squat |
| Skills, plank seconds | under 45 / 45+ | wrist prep / crow stand | none / wrist prep |
| Back, mobility, fight | not measured | superman hold / cat-cow / jab and cross | none |

No skill is open to a beginner, because every one needs a plank and warm wrists, so that path starts with the wrists.

## 5. Next step for one exercise
`high` = mastery target. `low` = 60% of it, rounded up. Sets = `mastery.sets`. Check in this order:

| # | When | Action | Target |
|---|---|---|---|
| 0 | No sets yet and it is locked; and a step under it is in Training (never a mastered one) | `EasierFirst` | the nearest such step, at its `low`; 2 sets if row 1 applies |
| 1 | Check-in today: soreness 5, or sleep + energy at most 3 | `EaseOff` | 2 sets of `low`, never above the last lowest set, at least 1 |
| 2 | No sets yet | `Start` | `low` |
| 3 | The last three sessions were all full, and their total fell twice in a row | `Deload` | 2 sets, 70% of the base, rounded down, at least 1 |
| 4 | The six completed weeks before this one each had training, none was light, and no deload was due in them | `Deload` | same |
| 5 | Mastered, and an open exercise needs it | `NextExercise` | that one's `low` |
| 6 | Mastered, nothing next | `AddTempo` | `high` at 3-1-1-0 |
| 7 | Last session had a `BrokeDown` set or average effort of 9 or more | `Hold` | last lowest set |
| 8 | Soreness 4 today | `Hold` | last lowest set |
| 9 | Last session was not full | `Hold` | the base, full sets |
| 10 | Otherwise | `AddReps` | lowest set + 1 rep or + 5 seconds, at most `high` |

A full session has at least `mastery.sets` sets (on each side). The base is the lowest set of the last full session, or of
the last session if none was full. So a planned light session never looks like getting weaker.

Weeks start on Monday. A training week has at least one set. A light week has at most 7 in 10 (about two thirds)
of the average number of sets in the other five, so one light week starts the count of six again. So does a week in which row 4 was due, whatever was done in
it: the next is due six completed training weeks later at the earliest. "Last" means the
latest session with this exercise by the clock, not by the local date. A session's total counts a `Both` set of a
one-sided exercise twice. Average effort ignores sets with no effort given.

### A day of a ready-made programme
The person's own routines are never changed. An exercise is swapped for the step of row 0 when it is locked and
has no sets yet. A swap never repeats a movement already in the day: it is left out instead.

## 6. Progress
- **Streak:** training days in a chain with at most **two days off** between them. It is alive until three full
  days off. Rest is part of training, so rest never costs a streak early. Mon, Tue, Fri, Sat = 4. Mon, Fri = 1.
  Days after today are left out.
- **Volume:** total reps and total hold seconds, kept apart, never added together. Each side counts.
- **Bests:** highest counting value per exercise with its day; the earliest day wins a tie.
- **XP:** 10 per set, 5 more if `Clean`, 100 per exercise mastered by logs. Set XP stops at 300 a day so extra
  junk sets earn nothing. **Level** = 1 + whole part of the square root of XP / 100.
- **Challenges:** today, one mobility set; this week, three training days.
- **Trophies:** first session, 10 and 50 sessions, 7 and 30 day streak, Iron Table (reverse tabletop mastered), First
  Bridge (one counting full bridge), Levitator (L-sit mastered), Upside Down (wall handstand mastered).

## 7. Session steps
| Block | Steps |
|---|---|
| Straight | Each item: `rounds` sets, item rest after each |
| Superset, Circuit | Each round: every item, item rest between, block rest after the round |
| EMOM | One 60 s step a minute for `durationSec`, items in turn. `Done` marks it done; the minute still runs out. Not done in time: nothing is logged and the next minute starts |
| AMRAP | One step of `durationSec` listing all items. `RoundDone` counts rounds. Time ends it |
| Tabata | Each item: `rounds` of `workSec` then `restSec` |

One-sided items make a Left step then a Right step with no rest between (EMOM, AMRAP, Tabata: one step, side `Both`).
A rest of 0 makes no step. There is never a rest at the very end. A timed hold that does not follow a rest gets a
5 second `GetReady` first, except in EMOM, AMRAP and Tabata. A session that begins with Tabata, EMOM or AMRAP gets one too.

**Cues.** Timed steps: `Tick` at 3, 2 and 1 seconds before the end (only when longer than 3 s), `Half` half way when
20 s or longer. Rep steps with a tempo: `repMs` is one rep, with `Down`, `Pause`, `Up`, `Top` at their offsets, parts of 0 left out.
The order is down, pause, up, top, or up, top, down, pause when the tempo has `upFirst` (a rep that starts by going up).

**Clock.** A running timed step has `endsAtMs`. `Tick` moves past every step that has ended; the next one starts at the
previous end, not at now, so time never drifts. It stops at the first step without a clock.
`Pause` stores `leftMs` (never more than the step's length) and clears `endsAtMs`; `Resume` sets `endsAtMs = now + leftMs`. While paused only Resume, Finish, Skip,
Back and Swap work, and Skip or Back leave it paused on the new step with its full time.
`AddRest` changes a rest by the given seconds, never below 0. `Done` on a timed hold ends it early.
`Swap` changes the exercise, measure, target and tempo of this and later steps of the same item. In a plain block the steps are laid out
again: Left and Right steps come or go with the new exercise, and a hold gets its `GetReady`, always so for the step being done.
The block kind is read from the set being done or coming up, not from the rest before it. A running hold keeps one `GetReady`.