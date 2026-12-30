# Decisions

## ADR-001: Blood core in WebAssembly, thin web shell (2026-12-30)

**Decision.** All training logic is written in Blood and compiled to one `wasm32-unknown-unknown`
module. A small HTML/CSS/JS shell draws the screens, plays video, stores data and calls the module
with JSON in and JSON out.

**Why.**
- The proof in `PROGRESS.md` shows the boundary works with no host imports and a small download.
- A phone web app needs the browser for video, storage, wake lock, sound, vibration and offline use.
- The core stays testable with `blood test`, without a browser.

**Rejected.**
- *Everything in Blood with `pkg/ui`.* It draws its own controls on a canvas. Browser video and
  offline storage would still need a JavaScript host.
- *A Blood HTTP server.* It needs a running machine, so the app would not work offline on a phone.
- *Blood on Android directly.* Blood lists Android as cross-compile only, and there is no Android
  SDK here to test with.

**Risks.** Blood describes itself as early pre-alpha, with no backward compatibility before 1.0 and
known gaps in its ownership checker. We pin the version, use no Blood cryptography or networking,
treat every trap as fatal for that module instance (discard and reload it), and keep user data in
the browser's own storage so a core failure cannot lose it.

## ADR-002: The app lives in `calisthenics/` (2026-12-30)

**Decision.** One self-contained folder, like the other apps in this repository.

**Why.** It keeps the website build untouched and can be moved to its own repository later.
