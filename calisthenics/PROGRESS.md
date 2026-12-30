# Progress

Last updated: 2026-12-30

| Phase | State |
|---|---|
| 0. Environment recon and Blood deep dive | Done |
| 1. Discovery (benchmarks, tools, video sources) | Done; no video has been watched by a person yet |
| 2. Spec and master plan, advisor gate 1 | Done; five gaps found and closed (ADR-005) |
| 3. Scaffold and vertical slice | Done: `npm run verify` passes |
| 4. Parallel implementation | Wave 1 merged; Wave 2: library, exercise pages, tree, first launch, Today, Progress and More merged; builder and session running |
| 5. QA and audits, advisor gate 3 | Not started |
| 6. Package v1.0.0 | Not started |
| 7. Maintenance system | Guide and draft workflows written; the drafts are not switched on |

## Verified so far

- Blood 0.0.28 (linux-x86_64) installed from the official GitHub release, SHA-256 checked by its installer.
- `blood new`, `blood test` and `blood run` work on a hello project.
- A Blood module built for `wasm32-unknown-unknown` takes JSON in and returns JSON out from Node:
  0 host imports, 159,517 bytes raw, 69,863 bytes gzipped, no memory growth over 50,000 calls.

## Next step

Merge the builder and session, apply the choices from the video review page, then the audits.

## Needs a real phone

- YouTube playback: the cloud machine is blocked by YouTube, so only the embed address could be checked.
