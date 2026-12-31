# Blood Calisthenics

Bodyweight training app: 72 exercises, punches and kicks included, a skill tree, guided workouts and progress that stays on your phone.
You need no tools: only a floor and a wall.
The training rules are written in [Blood](https://github.com/anomalyco/blood); the screens are TypeScript and Preact.

## Run it
You need Node 22 or newer.

```sh
cd calisthenics
npm ci
npm run dev        # open http://localhost:5173/calisthenics/
```

## Check it
Linux x86_64 with Clang 16 or newer and wasm-ld. The first run downloads the pinned Blood compiler to `~/.blood-0.0.28`.

```sh
npm run verify     # everything
npm run test:media # check that every video and picture still exists (needs internet)
npm run engine     # rebuild public/engine.wasm after changing engine/
npm run build && npm run preview
```

Plans and decisions are in `docs/`. Start with `docs/ARCHITECTURE.md`.
