# Implementation plan

At most 4 editing workers at once, each in its own git worktree, touching only its own paths.
The lead merges one branch at a time and runs `npm run verify` after each merge.

## Phase 3: scaffold and one thin slice (lead)
Folder set-up, engine client, one full exercise with its video, a rest timer, one Blood test, one
engine check in Node, one browser test. **Gate:** `npm run verify` passes from a clean clone.
The slice freezes the engine contract and TypeScript types in `src/contract.ts`.

## Wave 1
| Worker | Owns | Needs | Proves it with |
|---|---|---|---|
| A engine | `engine/**` | contract | `blood check`, `blood lint`, `blood test`, Node tests of the wasm |
| B media | `src/video/**`, `scripts/media/**`, `public/sw.js`, `src/storage/cache.ts` | contract | browser tests with a local clip and a faked embed; offline test |
| C content | `content/**`, `scripts/content/**` | schema | schema check, no missing ids, no placeholder text |

## Wave 2
| Worker | Owns |
|---|---|
| D library | `src/screens/{library,exercise,tree}/**` |
| E session | `src/screens/{builder,session}/**`, `src/device/**` |
| F progress | `src/screens/{today,progress,onboarding,more}/**`, `src/storage/db.ts` tests |

Shared files (`src/app.tsx`, `src/ui/**`, `src/contract.ts`, `src/storage/db.ts`, `package.json`)
belong to the lead. A worker who needs a change asks for it.

## Wave 3
Guides, maintenance scripts, issue templates, licence file.

## Checks
| Command | Runs |
|---|---|
| `npm run engine` | builds `public/engine.wasm` |
| `npm run test:engine` | Blood check, lint and tests, then the Node checks |
| `npm run test:content` | schemas, ids, stubs |
| `npm run test:e2e` | Playwright and axe |
| `npm run verify` | all of the above, type check and build |

## Order, stop and undo
A and C merge first, then B, then D, E, F. The same failure twice means stop and ask the advisor.
Each merge is one commit on the working branch, so undoing it is one `git revert`.

## Needs Jan
Watching the videos, a test on a real phone, and a yes before anything is published, tagged or
pushed to the default branch.
