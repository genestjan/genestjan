# Looking after the app

All commands run from `calisthenics/`. After any change, `npm run verify` must pass before you commit.

## Calendar

| When | Do | How long the app can wait |
|---|---|---|
| Weekly | `npm run test:media` | A dead video still shows its picture or written steps |
| Monthly | `npm audit`, then `npm outdated` | High or critical in something we ship: fix that week |
| Every 3 months | Check for a new Blood release (below); open the live app on a phone and finish one workout | Can wait; the version is pinned |
| Every 6 months | Read YouTube's player rules again and compare with `VIDEO_SOURCES_MANIFEST.md`; review the safety notes with a coach | Do not skip |

Only Preact and the Blood runtime are inside the shipped app. Everything else in `package.json` is a build or test tool.

## A video stopped working

1. `npm run test:media` names the exercise. Exit 1 means broken. Exit 2 means YouTube could not be reached, so run it again later.
2. Watch the replacement from start to end. Reject it if it shows another exercise, bad form, a cut-off body, or needs sign-in to watch.
3. In `scripts/media/build_media.mjs`, choose another candidate in `PICK`, or add the new video to `docs/research/youtube_verified.json`.
4. Run `node scripts/media/build_media.mjs <folder>`. The folder holds clones of the three art collections; their addresses and commits are in `LICENSES_AND_ATTRIBUTIONS.md`.
5. `npm run test:media`, then `npm run verify`.

Never edit `content/media.json` or `docs/VIDEO_SOURCES_MANIFEST.md` by hand: the script writes both.

## Add an exercise

1. Add its row to `content/progressions.json`: id, name, category, level, measure, mastery target, what it needs first. It must work with a floor and a wall and nothing else.
2. Add its coaching page to the matching file in `content/exercises/`. The shared fields must be identical to step 1; the check compares them.
3. Set `upFirst` in its tempo if the movement starts by going up, such as a bridge.
4. A video and a drawing are optional. Add one only if it is real and shows no tools (steps above); never invent a video id.
5. Add new sources to `LICENSES_AND_ATTRIBUTIONS.md`.
6. `npm run test:content`. It catches unknown ids, loops in the tree and missing pages.
7. Look at it in the library, on its own page and in the tree at phone size.
8. Hard skills need a qualified coach's look before release.

Never rename or reuse an id. Saved workouts point to it. To retire an exercise, keep its row and remove it from programs.

## Change a training rule

1. Change `TRAINING_RULES.md` first, so the reason is written down.
2. Write a Blood test for it and watch it fail.
3. Change the engine. `npm run engine` builds `public/engine.wasm`. Commit both together.

## Move to a new Blood version

Blood is young and changes between releases. Do this on its own branch.

1. Read the release notes on the Blood releases page.
2. In `scripts/engine/install-blood.sh`, set `V` and set `SHA` to the SHA-256 of `blood-<version>-linux-x86_64.tar.gz`. Compare it with the checksum published in the release; stop if they differ.
3. Update the version in `CLAUDE.md`, `README.md` and the cache lines of `.github/workflows/calisthenics.yml`. Each version installs into its own folder, so the old one stays usable.
4. `npm run test:engine`. Fix what the compiler reports, using the new release's own guide, not memory.
5. `npm run engine`, then `npm run test:wasm`. These tests run old backups through the new engine.
6. Compare the size of `public/engine.wasm` with the old one, then `npm run verify`.

To go back, undo the commit. The old file is in it, and the app needs no compiler to run.

## Change the shape of saved data

Saved workouts are the one thing we cannot rebuild. Never change the shape without a version step.

1. Raise `SCHEMA_VERSION` in `engine/backup.blood` and `schemaVersion` in `src/contract.ts` and `src/main.tsx`.
2. Write one function from the old version to the new one. Keep every older step, so a version 1 backup still goes through each step in turn.
3. Save a real backup from the old version as a test sample. It stays in the tests for good.
4. Raise `VERSION` in `src/storage/db.ts` and convert the stored rows in `onupgradeneeded`. Today that function only creates missing stores.
5. Test it: open the old app, log a workout, load the new app in the same browser, and check that nothing is missing.
6. Release the change on its own, not with other features.

Older apps refuse newer backups with a clear message, so nobody loses data by mixing versions.

## Release

1. `npm run verify` and `npm run test:media` pass.
2. Set the version in `package.json` and write what changed in `CHANGELOG.md`.
3. Try the build on a phone.
4. Tagging and publishing need Jan's yes. The steps to publish are in `docs/drafts/pages-block.yml`.

People with the app open keep the old version until they tap "New version ready. Update now".
To undo a bad release, publish the previous commit. Do not undo a release that changed saved data; fix it forward.

## Drafts, not switched on

| File | What it would do |
|---|---|
| `drafts/pages-block.yml` | Put the app on the live site |
| `drafts/media-health.yml` | Check the videos every week |
| `drafts/dependabot.yml` | Suggest updates once a month |

## Ideas for later

In the order they would help most. None is promised.

1. Our own filmed clips: they work offline, can be mirrored and have no third-party player.
2. Checkpoint times for every video, once each has been watched.
3. Installable Android file, built the way Bikemoko's is.
4. Reminders. A web app needs a server for these, which means cost and stored data.
5. Sync between devices. Needs accounts and a server; the backup file covers it for now.
