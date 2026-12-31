# Data schema (version 1)

Exact types: `src/contract.ts`. Backups carry `schemaVersion`; the database version does the same job for stored data. Ids are lowercase slugs for content and
UUIDs from the browser for user data. Times are UTC milliseconds; days are local `YYYY-MM-DD`,
stored with the log so travel or midnight cannot move a workout to another day.

## Content (shipped, read-only)
| Type | Fields |
|---|---|
| Exercise | `id name category level measure(reps/seconds) perSide mastery{sets,target} requires[] easier[] harder[] muscles{primary[],secondary[]} setup[] steps[] breathing tempo{down,pause,up,top} mistakes[{fault,fix}] safety[] warmUp[] readyCheck[]` |
| Video | `id type(embed-iframe/local-loop/drawing/steps) source title author authorUrl licence licenceUrl attribution checkpoints[{label,startSec,endSec}] checkedOn reviewedBy` |
| Program | `id name goal level daysPerWeek days[{name, blocks[]}]` |
| Block | `kind(straight/superset/circuit/emom/amrap/tabata) rounds items[{exerciseId, target, measure, tempo, restSec}] durationSec workSec restSec` |

A clip names its `exerciseId`; an exercise has at most one online clip and one that works offline. `checkpoints` stay empty until a person has watched the video. `reviewedBy` is empty until then too,
and the release check lists every video still waiting for review.

## User data (IndexedDB database `calisthenics`)
| Store | Key | Fields |
|---|---|---|
| `settings` | `main` | `theme units sound haptics autoRest restSec onboardedAt safetyAcceptedAt lastBackupAt programId programAt chestsOpened scenesRead skin frame spark music effects look{...} relic freed[day]` |
| `sets` | `id` | `sessionId exerciseId day atMs measure value side tempo load{kind(none/weight/band),amount} rpe(1..10) form(clean/ok/broke-down) note` |
| `sessions` | `id` | `programId dayIndex day startedAtMs endedAtMs status note` |
| `live` | `main` | the running session, rewritten after each event |
| `routines` | `id` | a custom Program |
| `favourites` | exercise id | `atMs` |
| `overrides` | exercise id | `state atMs reason(baseline/user)` |
| `checkins` | `day` | `sleep soreness energy` (1..5), `ill` |
| `breaths` | `id` | `day atMs pattern(calm/box/sigh) seconds` |

## Backup file
`{ "app":"calisthenics", "schemaVersion":1, "exportedAt":ms, "data":{ every store except live } }`

Restore order: size limit, parse, version check, migrate, validate all, show a summary, then write in
one transaction. Nothing is written if any step fails. A newer version than the app knows is refused.

## Migration rule
One pure Blood function per step (`v0_to_v1`, then `v1_to_v2`), each with saved sample files that
stay in the tests for good. `v0` is a test-only shape used to prove the path works.

## Limits
Reps 0 to 1000, seconds 0 to 3600, RPE 1 to 10, load 0 to 500, note 500 characters, 200 blocks per
routine. A restored routine needs at least one day, and every block must be one a workout can be planned from
(a day with no blocks is allowed). Anything outside is an error with a path, not a crash.
