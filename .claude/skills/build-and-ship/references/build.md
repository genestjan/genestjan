# Stages 4 and 5: Foundation and Build

## Stage 4: Foundation

Goal: prove that building, testing and going online work, while there is almost nothing that can break.

**S, a page in code:** skip points 1 and 3 of the list. A saved copy of every version and `page_check.py` are enough.
On a page builder or platform, `no-code.md` takes the place of the list below. For an automation, "online" means: the
trigger fires in a test account and writes a line into the log.

1. **Repository.** Private unless the owner wants it public. A short `CLAUDE.md` with the rules, commands and folder
   structure. `.gitignore` before the first commit, so no key ever gets in.
2. **Skeleton** with the current stable version of the chosen tools. Look the version up. Write exact versions down.
3. **Checks that run by themselves** on every push: types, style, tests, build.
4. **Online at a test address** that search engines do not list. Do this now: hosting is where surprises live (security
   rules, folders, caches, file types).
5. **Permission check.** List what every library or plugin does: licence, whether it calls home, which permissions it
   wants.

**Done when:** a fresh copy of the project builds and passes, and the almost empty version opens on a phone (automation:
the first test run is in the log).

## Stage 5: Build

L: each part (4, 5a, 5b, 5c) starts with its own short plan, and a reviewer checks it before the work starts (`plan.md`).

### Order

**1. Core (5a).** The part that would sink the project if it were wrong: rules, calculations, saved data, the offer and copy,
the connection to another system. Keep it apart from the look, so it can be tested without clicking. L: test it with
many random cases, not only with nice ones, then **Gate B**: an independent review of the core before anything is built
on top.

**2. Look (5b).** Decide colours, type sizes, spacing and the building blocks (button, card, input, message) once, in one
place. Check the contrast of every text and background pair with a script: at least 4.5 to 1 for normal text. Tap
targets at least 44 to 48 px. Light and dark if both exist. When mockups contain mistakes (impossible numbers, two
names for one thing), list the corrections instead of copying the mistakes.

**3. Screens or pages (5c).** Made from those blocks, with real content and the real core. No sample data in what ships. Every
screen has its empty, loading, error and "too much" state. L: an independent review of the finished screens before
stage 6, because fixing is cheaper before the long checks.

### How

- **Small steps, saved often.** One topic per commit, message says why. Work on a branch, never on the live one.
- **Every change comes with its test.** A bug first gets a test that fails, then the fix.
- **Smallest change that does the job.** No extra features, no clean-ups nobody asked for. A new library needs a reason
  in one line.
- **All text in one place**, so it can be corrected and translated.
- **Look at it.** After every visible piece: open it, take a screenshot at phone width and look at it yourself before
  showing it. Tests do not see ugly.
- **Several workers at once** (L, sometimes M): first the lead writes the shared contracts (types, names, signatures),
  then each worker gets their own folder and their own working copy (`team.md`). After every merge, all checks run.
- **Slow checks** are split into parts that run side by side, and still all run.
- **Show progress** when there is something to see: a screenshot or the test address, and one line on what is next.

### Finished means

- [ ] Works as the acceptance criterion says, with real content
- [ ] Tests written and passing, all other checks still pass
- [ ] Looked at on phone width and large, with 200% text
- [ ] No placeholder, no "TODO", no invented number or quote
- [ ] Documents changed where behaviour changed
- [ ] New decisions are written down (`DECISIONS.md`, S: in the brief)

### When the owner changes their mind in the middle

That is normal. Say what it touches and costs, write the decision down, update the plan first and then build. If it is
clearly for later, offer the next version, but let them choose.
