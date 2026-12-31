# Progress

Last updated: 2026-12-30

| Phase | State |
|---|---|
| 0. Environment recon and Blood deep dive | Done |
| 1. Discovery (benchmarks, tools, video sources) | Done; no video has been watched by a person yet |
| 2. Spec and master plan, advisor gate 1 | Done; five gaps found and closed (ADR-005) |
| 3. Scaffold and vertical slice | Done: `npm run verify` passes |
| 4. Parallel implementation | Done: waves 1 and 2 merged |
| 5. QA and audits, advisor gate 3 | Running |
| 6. Package v1.0.0 | Not started |
| 7. Maintenance system | Guide and draft workflows written; the drafts are not switched on |

## Redesign as a story game (since 30 Dec 2026)

The owner's webtoon is the reference for story and look (DECISIONS, ADR-008). Playable from the first page to the end of the first fight;
a private test page holds the version with his pictures. Waiting for: his reaction, and his yes to put the pictures in this public repository.
Checked close up: the three push-ups, duck-under, jab-cross. Not yet: every other move, nine Keepers, voices, breathing screen, logo in the new colours, a real phone.

Known to fail now and then when the machine is busy, and to pass alone and on a quiet machine: `builder.spec.ts:178`, `session.spec.ts:85`, `:140`, `:306`.

## Verified so far

- Blood 0.0.28 (linux-x86_64) installed from the official GitHub release, SHA-256 checked by its installer.
- `blood new`, `blood test` and `blood run` work on a hello project.
- A Blood module built for `wasm32-unknown-unknown` takes JSON in and returns JSON out from Node:
  0 host imports, 159,517 bytes raw, 69,863 bytes gzipped, no memory growth over 50,000 calls.

## Next step

Audits and fixes, the choices from the video review page, then the release build.

## Needs a real phone

- YouTube playback: the cloud machine is blocked by YouTube, so only the embed address could be checked.
