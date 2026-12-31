# Blood Calisthenics: rules for this folder

- No tools, ever: every exercise, programme, quest and boss works with a floor and a wall. Swords and other gear exist on screen only.
- Training rules live only in the Blood engine (`engine/`). Screens ask the engine; they never work a rule out again.
- `src/contract.ts`, `src/ui/**`, `src/state.ts`, `src/storage/db.ts`, `src/content.ts`, `src/app.tsx`, `src/router.ts` and `package.json` belong to the lead. Ask before changing them.
- Blood is pinned to 0.0.28. Read `~/.blood-0.0.28/share/skill/SKILL.md` before writing it. Never guess syntax: run `blood check`.
- After changing `engine/`, run `npm run engine` and commit `public/engine.wasm`. A check fails if it is out of date.
- `npm run verify` must pass before a commit. Never skip, loosen or delete a test to get there.
- The same failure twice: stop and ask the advisor (or a fresh reviewer when the advisor is off).
- Copy: British English, plain words, no em dashes. Text from users is shown as text, never as HTML.
- No invented videos, licences, statistics or opponents. Every media file has a row in `content/media.json` and `docs/LICENSES_AND_ATTRIBUTIONS.md`.
- YouTube: only in its own player, nothing drawn over it, never stored, and only after a tap.
- Touch targets at least 48 px, 56 px in a workout. Check at 390 px wide, in light and dark.
- Publishing, tagging and the default branch need Jan's yes.
