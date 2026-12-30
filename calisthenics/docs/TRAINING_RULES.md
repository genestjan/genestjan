# Training rules

The engine computes exactly this. Each example is a test. Targets are our own coaching defaults, need a
qualified coach's review before public launch, and are not medical advice.

## 1. A set that counts
Form is `Clean` or `Ok`, effort (RPE) is not given or at most 9, and there is no band help, unless the
exercise itself lists `band` as equipment. Extra weight is fine.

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
3. **Locked:** otherwise. `missing` lists unmet requirements, seen through any waived ones.

A requirement is satisfied when mastered, or when the user lacks its equipment **and** its own requirements
are satisfied. So nobody is stuck behind equipment they do not own. `floor` and `wall` are always owned.

This waiver only opens exercises **below level 6**. From level 6 up, every direct requirement must be truly
mastered (by logs, override or implied), whatever equipment the user owns, and `missing` lists those
requirements themselves. "Train anyway" still works, after its confirmation.
`available` says whether the user owns everything the exercise itself needs.

| Case | Result |
|---|---|
| Only a pull-up bar; scapular pull mastered; negative pull-up needs scapular pull and inverted row (low bar) | Training |
| Floor only, wall push-up mastered; knee push-up needs incline push-up (bench) | Training |
| Rings only; dead bug and plank mastered | Skin the cat (level 6) Locked |
| Pull-up bar but no dip bars; pull-up mastered | Muscle-up (level 8) Locked, missing dip |
| Vertical pole only, nothing mastered | Tuck human flag (level 8) Locked |
| Pull-up mastered, nothing else logged | Chin-up, negative, scapular pull, dead hang, inverted row all Mastered (`Implied`) |

## 4. Baseline placement
| Path | Answer | Start | Marked mastered |
|---|---|---|---|
| Push, full push-ups | 0 / 1 to 4 / 5 to 11 / 12+ | wall push-up / knee push-up / push-up / diamond push-up | none / incline / knee / push-up |
| Pull, pull-ups | 1 to 4 / 5 to 7 / 8+ | chin-up / pull-up / archer pull-up | negative / chin-up / pull-up |
| Pull, no pull-ups, hang seconds | under 30 / 30+ | dead hang / scapular pull | none / dead hang |
| Core, plank seconds | under 20 / 20 to 44 / 45+ | dead bug / plank / hollow hold | none / dead bug / plank |
| Legs, squats | under 15 / 15 to 29 / 30+ | squat / split squat / Bulgarian split squat | none / squat / split squat |

If the start needs equipment the user lacks, use the hardest exercise in that category which is open to them, is
not harder than the start and is not mastered (first in content order on a tie). If none, that path is left out.

## 5. Next step for one exercise
`high` = mastery target. `low` = 60% of it, rounded up. Sets = `mastery.sets`. Check in this order:

| # | When | Action | Target |
|---|---|---|---|
| 0 | Its equipment is not owned, or no sets yet and it is locked; and a step under it is in Training (never a mastered one) with its equipment owned | `EasierFirst` | the nearest such step, at its `low`; 2 sets if row 1 applies |
| 1 | Check-in today: soreness 5, or sleep + energy at most 3 | `EaseOff` | 2 sets of `low`, never above the last lowest set, at least 1 |
| 2 | No sets yet | `Start` | `low` |
| 3 | The last three sessions were all full, and their total fell twice in a row | `Deload` | 2 sets, 70% of the base, rounded down, at least 1 |
| 4 | The six completed weeks before this one each had training, none was light, and no deload was due in them | `Deload` | same |
| 5 | Mastered, and an open, available exercise needs it | `NextExercise` | that one's `low` |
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
The person's own routines are never changed. An exercise is swapped for the step of row 0 when its equipment is
not owned, or when it is locked and has no sets yet. Without the equipment and with no such step it is left out.
A swap never repeats a movement already in the day: it is left out instead. If something is missing and fewer
than 2 different exercises remain, the day cannot be started and the screen names the equipment.

## 6. Progress
- **Streak:** training days in a chain with at most **two days off** between them. It is alive until three full
  days off. Rest is part of training, so rest never costs a streak early. Mon, Tue, Fri, Sat = 4. Mon, Fri = 1.
  Days after today are left out.
- **Volume:** total reps and total hold seconds, kept apart, never added together. Each side counts.
- **Bests:** highest counting value per exercise with its day; the earliest day wins a tie. Heaviest weight apart.
- **XP:** 10 per set, 5 more if `Clean`, 100 per exercise mastered by logs. Set XP stops at 300 a day so extra
  junk sets earn nothing. **Level** = 1 + whole part of the square root of XP / 100.
- **Challenges:** today, one mobility set; this week, three training days.
- **Trophies:** first session, 10 and 50 sessions, 7 and 30 day streak, Iron Grip (dead hang mastered), First
  Pull-up (one counting pull-up), Levitator (L-sit mastered), Upside Down (wall handstand mastered).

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