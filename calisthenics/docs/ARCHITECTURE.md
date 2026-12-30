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

The nine calls and every type are in `src/contract.ts`. What they compute is in `TRAINING_RULES.md`.
Enum values are plain words (`"Reps"`); ones with data are `{"AddRest":{"sec":15}}`. Tested on 0.0.28: unknown fields are ignored,
missing fields take their default, and wrong types, negative counts, unknown enum words and repeated keys are refused.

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
- The largest backup the app accepts is set from a test with 20,000 sets, and the app never writes a file it would refuse to read.

## Video
`embed-iframe` is a plain iframe from `youtube-nocookie.com`, created only when the user taps play, at least
200 x 200 px, with nothing drawn over it. Before the tap the tile shows our own drawing or still.
No script from YouTube is loaded: the app sends and reads JSON with `postMessage` (ADR-007), and shows its
loop, jump, sound and speed buttons only once the frame has answered. The maker is credited in plain text,
with no link. `local-loop` is a normal `<video>` with mirror and captions. `steps` is the offline fallback.
A failed or offline embed shows our drawing or clip if there is one, the steps and a retry button.
A frame that does not answer is left in place, as the video may be playing.
Saved clips and drawings are fetched with `cache: 'no-cache'` and kept only if their hash matches the build's list.

## Hosting
- Served at `/calisthenics/` on the same site as Jan's other apps. Vite `base` is `/calisthenics/`; every asset path is relative to it.
- Links use the hash (`#/library`), because GitHub Pages has no file for deeper addresses and would show "not found" on refresh.
- The service worker is `/calisthenics/sw.js`, so its scope is this folder only. No worker sits at the site root (checked:
  the others live in `/invoices/`, `/payroll/`, `/tribuq/app/` and `/pedalhub/`), so nothing intercepts this app.
- All apps share one storage area. Our caches start with `calis-` and we delete only those. Our database is `calisthenics`.
- `public/engine.wasm` is committed, so publishing needs only Node. CI rebuilds it with the pinned compiler and fails if it differs.
- Adding the app to the live site is one block in `pages.yml`, done only after Jan says yes.

## Security and privacy
- Content policy: own origin for everything, `'wasm-unsafe-eval'` for the engine, and one frame host,
  `www.youtube-nocookie.com`. No script from another site. GitHub Pages cannot send headers, so it is set in a `<meta>` tag.
- Referrer policy `strict-origin-when-cross-origin`, which YouTube needs.
- Notes and imported text are drawn as text, never as HTML. CSV cells starting with `= + - @`, tab
  or return are prefixed with an apostrophe.
- No analytics, accounts or cookies of our own. YouTube is contacted only after a tap.

## Stack
Vite, TypeScript, Preact, plain CSS, hand-written service worker. Tests: `blood test`, Node checks of
the built engine, a content check script, Playwright 1.63.0 with axe. Preact keeps the shell small and uses
the same component style as the React apps in this repository. Exact versions are pinned at scaffold.

## YouTube terms
YouTube's rules ask apps that use its player to link the YouTube Terms of Service and to have a privacy policy, always easy to
find, that says YouTube services are used and links the Google Privacy Policy. Both go on the More screen and the first-run screen.
