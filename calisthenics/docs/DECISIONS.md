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

## ADR-003: Three layers of demonstration (2026-12-30)

**Decision.** Online: a YouTube embed. Offline: an openly licensed drawing or loop. Always: our own
written steps. Clips filmed by the owner replace the drawing one exercise at a time.

**Why.** No openly licensed live-action video was found for any of the exercises in the sources we
could reach. Open drawings or loops of the right movement are in use for 52. Four are only a near
match (step-up, split squat, pseudo-planche push-up, tuck planche) and two have none (band-assisted
pull-up, shoulder pass-through). For two more the drawings show a different position (frog stand with
straight arms, advanced tuck front lever with open hips). Those eight show written steps until we have our own.

**Rejected.** Downloading YouTube clips (not allowed), and the popular free photo sets (unclear owner).

## ADR-004: Vite, TypeScript and Preact for the shell (2026-12-30)

**Decision.** A small static app, separate from the Next.js website.

**Rejected.** Next.js (more than a single offline app needs) and no framework at all (the live session
and the builder have too much changing state to keep correct by hand).

## ADR-005: Advisor gate 1 (2026-12-30)

**Verdict.** Keep the architecture. Fix five things before the parallel work starts:
1. Write exact training rules in `docs/TRAINING_RULES.md` with examples that become tests.
2. Record hosting: base path, refresh-safe links, service worker scope, own caches only, how the engine is built.
3. Freeze request and reply shapes for all nine engine calls after testing how enums and unknown fields decode.
4. Fill curriculum gaps: elbow prehab, back lever, front lever, planche and flag steps.
5. Phase 3 must also include CI at the repository root, project files and a pinned Blood install script.

**Status.** Accepted. 1 to 3 are done in `TRAINING_RULES.md`, `ARCHITECTURE.md` and `src/contract.ts`. 4 adds five exercises (60 in total):
wrist extensor lowering for elbows, skin the cat, tuck back lever, advanced tuck front lever and tuck human flag. 5 is part of the scaffold.

## ADR-006: The logo is drawn live, not played as a video (2026-12-30)

**Decision.** A small WebGL module with our own geometry.

**Why.** It answers touch, fits any screen, works offline and is about 27 KB before compression.
**Rejected.** A video or GIF (cannot react), Lottie (flat, needs a player), three.js (large for one logo).

## ADR-007: Videos play inside the app, in a plain iframe (2026-12-30)

**Decision.** The owner's rule: videos never open the browser or the YouTube app. The app has no button or
link that leads to a video or channel. The player is an iframe from `youtube-nocookie.com`, and our buttons
talk to it with `postMessage`, using the messages open-source players use (checked against
[Vidstack](https://github.com/vidstack/player) 1.15.7, MIT; no code copied). No script from YouTube is loaded.

**Why.** The video plays even if no message ever comes back, nothing from another site runs in our page,
and the content policy gets shorter.

**Limits.** The message format is not documented by YouTube and may change; playback does not depend on it.
Error reports rely on `addEventListener` with `onError`, which we could not confirm in the source we checked:
if YouTube sends none, its own error screen shows in the player instead of ours.
YouTube's own title and logo inside the player can still lead to YouTube. Removing them would mean a
`sandbox` or something drawn over the player, and YouTube's rules allow neither. The YouTube Terms of
Service link stays, as those rules ask for it.

**Rejected.** YouTube's IFrame API script (third-party code in the page, and nothing plays if it is blocked).

## ADR-008: The owner's webtoon is the reference for story and look (2026-12-31)

**Decision.** The owner made the whole season as a webtoon of his own. Where older notes in `STORY.md`, `GAME.md` or `SLICE.md`
differ from it, the webtoon wins. The app follows it like this:
- **Story.** A panel is either a finished picture (`art`) or a live shot (`shot`), with his lettering: white bubbles with a name,
  dark narration boxes, dashed thoughts, blue system windows, large sound words, a cover for each chapter.
- **Fight.** Stays live, with the player's own character, drawn to match: a grey cracked-stone Slab with one red slit, his gym flooded
  under a violet sky (`world/hall.ts`), blue lightning on the hero (`world/bolts.ts`). A picture may cut in the first time a move
  comes up (a scene called `<keeper>-cards`). It never covers the count or a button.
- **Colours.** Black and electric blue instead of red. Gold still means earned.

**His pictures are not in this repository.** It is public, so they go in only when he says so. Without them the story shows its live
panels and the fight has no cut-in pictures; nothing else changes.

## ADR-009: One episode for each Keeper, half a hit for each side, and the scarf's power (2026-12-31)

**Decision.**
- One episode opens for each Keeper, on the day it is met, and one more for the end: 12 in all. Before, there were two for each Keeper.
- A one-sided set lands half a hit (rounded up) and the other side brings the rest. Before, the second side landed nothing.
- Once Stilts is free, a recovery day lands 60 instead of 40. That is the nurse's scarf. It still never frees a Keeper.

**Why.** The owner's comic has one chapter for each boss, so the old rule promised episodes that do not exist. Stilts is fought with kicks and knees,
left and right, and every finished set must be felt. The comic says of the scarf that recovery days hit harder.

**Cost.** Changed in the engine and its tests on purpose, before anybody has a saved game past the first Keeper.
