# From motion recordings to our hero

**In use:** `strikes.py` makes the punches and kicks of the app (`src/world/strikes.json`) from the ACCAD recordings. Run it with the folder that `fetch_recordings.sh` fills. Which frames are used stands at the bottom of the script; how long each drawing stays is in `src/world/strikes.ts`.

The rest is older work, not used by the app. `src.py` reads a clip, `bake.py` turns it into what every joint does, free of anybody's size, and `conv.py` writes the form that `src/world/bones.ts` takes.

- The paths inside still point at a private work folder. Change `R` in `bake.py`.
- **Known fault:** `conv.py` takes the forearm's roll from the recording and it flips when the elbow is bent. Do not mend the sign. Take shoulders, elbows, hips and feet from the recording, and set roll, wrist and fingers from `.claude/skills/anime-fight-animation/references/hands.md`.
- The recordings are not in the repository. Fetch them with that skill's `scripts/fetch_recordings.sh`. Licences: see its `references/moves.md`.
