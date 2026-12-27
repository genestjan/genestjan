# Track: app (web, Android, iPhone)

Always size L, but the first version should still be small.

## Ask in stage 1

1. In which moment does somebody take out the phone and open it? What must be possible within ten seconds?
2. Which devices do these people have, really? Is there internet at that place?
3. Does it need accounts at all? Without accounts: no password, no server, less law, faster to finish. But no sharing
   between devices.
4. What must never be lost?
5. How do people get it: web address, file, store? Stores cost money, need an account and review every version.
6. What does it earn, and when? Leave a place for it, but do not build it yet.
7. Does something like it exist that the owner uses today? What do they love, what annoys them?

**Order that keeps cost low:** web app first (one address, every phone, updates in minutes), then Android, then iPhone,
each only when the one before is used. Check what a web app cannot do on an iPhone before promising it.

## Stages for an app

| Stage | Result | Check by a fresh reviewer |
|---|---|---|
| 1 Discover | Brief, decisions, first build plan | - |
| 2 Research | Similar apps, open source, rules of the field, tools, store rules, each with sources | The facts |
| 3 Plan | Requirements, architecture, data, hard rules, test plan | **Gate A** |
| 4 Foundation | Empty app with all checks, online at a test address | The plan, then the set-up |
| 5a Core | All rules without a screen, tested with random cases and simulations | The plan, then **Gate B** |
| 5b Look and brand | Colours, type, building blocks, logo, icons, contrast check | The plan, then the result |
| 5c Data and screens | Saving first, then the screens side by side | The plan, then the result |
| 6 Verify | Devices, offline, speed, upgrade, release guide | **Gate C** |
| 7 Release | Published quietly, checked at the real address and on real phones | - |
| 8 Launch | Install page, QR code, teaser, tutorial, then shared with the owner's go | The videos, before sending |

## Things to decide in the specification

- **Saved data:** format with a version number from the first day, an upgrade for every change, backup and restore the
  user can do alone. An older app meets newer data: refuse politely, never damage it.
- **Two tabs or devices at once:** who may write?
- **Crash:** save after every action, not at the end.
- **Undo** for everything that is easily tapped by mistake.
- **Permissions:** ask at the moment of use, with the reason, and work without it when the answer is no. Every permission
  must be explained in the privacy text.
- **Updates:** how do people learn about a new version? Never reload in the middle of something.
- **Demo or first steps** so that the first screen is not empty.
- **Text size, sunlight, one hand, screen reader:** as a requirement, not as a wish at the end.

## Checks beyond the general list

- [ ] First start without internet after installing
- [ ] Killed in the middle of an action, opened again: everything there
- [ ] Backup on one device, restored on another
- [ ] **Upgrade from the live version** with real data and something running
- [ ] Biggest realistic amount of data: still fast. Numbers, on a slowed processor
- [ ] Largest text size, every theme, smallest phone
- [ ] Permission refused, then allowed
- [ ] The finished file asks only for the permissions we know about
- [ ] Emulator for every main path before publishing. Real phones, at least one Android and one iPhone, before sharing. For
      an update that people get automatically: real phones before publishing
- [ ] Opened from links inside chat apps

## Release

- Web: people with the app open are told about the update at a quiet moment.
- Android file from a website: sign it always with the same key, or nobody can update. Explain the warnings the phone will
  show. Android only goes forward: a bad version is replaced by a higher one.
- Android developer verification: started on 30 September 2026 for participating stores in Brazil, Indonesia, Singapore and
  Thailand. From January 2027 it goes worldwide, first with seven big stores, then "over several months" for all sources,
  so also for files from a website. A full account costs 25 dollars. The free one is for hobby and learning, "no commercial
  intent", up to 50 devices. Read on 27 December 2026. Look up the current state before every release:
  https://developer.android.com/developer-verification
- Stores: look up fees, test periods, forms and picture sizes on the day you need them, they change. Start early with what
  has waiting times.
- Never offer a test version signed with a test key.
