# Architecture

```
 content/*.json ──build check──┐
                               v
 Screens (Preact + TypeScript) ──> engine client ──JSON──> engine.wasm (Blood)
   |        |          |             (one place)            rules, no state, no clock
   |        |          └── device: wake lock, beeps, vibration
   |        └── video: YouTube iframe | own clip | written steps
   └── store: IndexedDB (all user data)
 service worker: app shell + engine + content, never YouTube
```

## Who owns what
| Blood engine | Web shell |
|---|---|
| Content and backup validation, schema migration | Screens, routing, focus, themes |
| Skill tree states and unlock rules | Video player |
| Baseline placement | Saving and loading |
| Turning a program into a timed list of steps | Reading the clock, drawing the countdown |
| Session state machine | Sound, vibration, wake lock |
| Bests, volume, streaks, next step, deload | Charts drawn from engine numbers |
| CSV text, safe against spreadsheet formulas | Download and file picker |

The shell never repeats a training rule. If a screen needs a number, the engine returns it.

## Engine contract
One export: `engine_call(input: [u8], mut out: [u8]) -> u32`. It returns the length needed and
copies only if `out` is large enough; the client grows the buffer and asks again. This is safe
because every call is a pure function of its input.

Request `{"v":1,"op":"...","data":{...}}`; reply `{"ok":true,"data":{...}}` or
`{"ok":false,"error":{"code":"...","path":"...","message":"..."}}`.

| op | In | Out |
|---|---|---|
| `content.check` | exercises, programs, videos | list of problems |
| `tree.states` | graph, logs, overrides | state and next standard per exercise |
| `place` | baseline answers | starting exercise per path |
| `session.plan` | program or custom routine, settings | ordered steps with timing |
| `session.step` | session, event, `nowMs` | new session and effects such as `beep` |
| `progress.summary` | logs, `today` | bests, volume, calendar, streak |
| `progress.suggest` | logs, check-in, graph | suggestion, reason code, numbers used |
| `backup.check` | backup text | migrated, validated bundle or errors |
| `export.csv` | logs | CSV text |

The shell passes the time, the local date and new ids. The engine has no clock and no randomness.

## Timers
A running step stores `endsAtMs`. The screen shows `endsAtMs - now`, so a throttled tab, a locked
phone or a reload cannot make it drift. On return, one `tick` event moves past every step that ended.
Web pages cannot beep reliably while the phone is locked, so the wake lock keeps the screen on and
the app says so when the lock is refused.

## Failure handling
- Expected problems are error replies, never crashes.
- A trap retires that engine instance. The client reads the trap record, starts a fresh instance and
  retries once. If it fails again the screen shows an error with a "save my backup" button that
  reads IndexedDB directly and does not need the engine.
- User data is written to IndexedDB before any derived work, so an engine fault cannot lose a set.
- The live session is saved after every event and offered again after a reload.
- Requests are limited to 5 MB; backups above that are refused with a clear message.

## Video
`embed-iframe` uses the YouTube IFrame API loaded only when the user taps play, with controls,
loop and jump buttons outside the frame, at least 200 x 200 px, and a visible channel link.
`local-loop` is a normal `<video>` with mirror and captions. `steps` is the offline fallback.
A failed or offline embed shows the drawing if there is one, the steps, a retry button and a link.

## Security and privacy
- Content policy: own origin for everything, `'wasm-unsafe-eval'` for the engine, YouTube script and
  frame hosts only. GitHub Pages cannot send headers, so it is set in a `<meta>` tag.
- Referrer policy `strict-origin-when-cross-origin`, which YouTube needs.
- Notes and imported text are drawn as text, never as HTML. CSV cells starting with `= + - @`, tab
  or return are prefixed with an apostrophe.
- No analytics, accounts or cookies of our own. YouTube is contacted only after a tap.

## Stack
Vite, TypeScript, Preact, plain CSS, hand-written service worker. Tests: `blood test`, Node checks of
the built engine, ajv for content, Playwright 1.63.0 with axe. Preact keeps the shell small and uses
the same component style as the React apps in this repository. Exact versions are pinned at scaffold.
