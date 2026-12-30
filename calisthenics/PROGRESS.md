# Progress

Last updated: 2026-12-30

| Phase | State |
|---|---|
| 0. Environment recon and Blood deep dive | Toolchain, native test and WebAssembly proof done; language notes in progress |
| 1. Discovery (benchmarks, tools, video sources) | Tools and benchmarks done; YouTube embeds checked for all 55 exercises, none watched yet; open media still running |
| 2. Spec and master plan, advisor gate 1 | Not started |
| 3. Scaffold and vertical slice | Not started |
| 4. Parallel implementation | Not started |
| 5. QA and audits, advisor gate 3 | Not started |
| 6. Package v1.0.0 | Not started |
| 7. Maintenance system | Not started |

## Verified so far

- Blood 0.0.28 (linux-x86_64) installed from the official GitHub release, SHA-256 checked by its installer.
- `blood new`, `blood test` and `blood run` work on a hello project.
- A Blood module built for `wasm32-unknown-unknown` takes JSON in and returns JSON out from Node:
  0 host imports, 159,517 bytes raw, 69,863 bytes gzipped, no memory growth over 50,000 calls.

## Next step

Fold the Phase 1 research into `docs/`, then write the Phase 2 specs and take them to the advisor.
