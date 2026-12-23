# Stage 6: Verify

Goal: find the problems before other people do. Three different ways of looking, because each one finds what the others
miss: automatic tests, using it like a person, and an independent review.

## 1. Automatic checks

Run them all on **the exact version that will be released**, not on yesterday's. Write the numbers down.

| Check | S | M | L |
|---|---|---|---|
| Links, title, description, placeholder text, picture texts | `scripts/page_check.py <address>` | for every page | for the website and install page |
| Main path from start to finish in a real browser | by hand or Playwright | Playwright | Playwright, every main path |
| Small phone (360 px), large phone, tablet, computer | screenshots | screenshots | automatic, with 100% and 200% text and every colour theme |
| Speed | PageSpeed or Lighthouse on the live address | the same | measured by a script, compared with last time |
| Accessibility | keyboard, contrast, labels | the same | the same, plus screen reader |
| Logic | - | tests of every rule | also random cases and long simulations |
| Without internet, crash in the middle, full storage | - | if it applies | yes |
| Upgrade from the version that is live | - | if data is saved | **yes, always** |
| Permissions and addresses it talks to | - | yes | yes |

## 2. Use it like a person

Automatic tests only check what somebody thought of. So play it through from the first screen, as the person in the
brief, with real content, and deliberately wrong: wrong email, double tap, back button, closed in the middle, very long
name. Look at every screenshot yourself.

**The real device matters.** A browser on a computer does not behave like a phone: taps, keyboard, camera, installed
apps, Safari. For an app, run an emulator, and then a real phone. What only the owner can check goes into
`docs/OWNER_CHECKS.md`: a table with "do this" and "it should", numbered, so they can answer "4 failed". Mark which ones
block the release.

## 3. Independent review

A reviewer who has not seen the work gets the paths, the brief and the decisions, not your opinion (`team.md`). They
check your claims against the files. For S, one review of the finished page is enough: is the promise clear in five
seconds, does the main action work, is every claim true, does the privacy text match what is collected?

Sort findings:

| | Meaning | Then |
|---|---|---|
| **Blocker** | Loses data or money, breaks the main action, unsafe, untrue | Fix now, check again |
| **Major** | A real person will run into it | Fix before release |
| **Minor** | Small or rare | Fix, or write down on purpose with the reason |

Fixes get tested, and fixes of blockers get reviewed again: a hurried fix is where the next bug comes from. Save the
findings and answers in `docs/reviews/`.

## 4. When a check fails

1. Read the real error. Is the product wrong, or the test? The plan decides.
2. Something that fails only sometimes is a bug until proven otherwise. Do not just run it again until it is green.
3. After a fix, run everything again, not only what failed.
4. Never switch a test off or raise a limit to pass. If a limit is wrong, change it openly with the reason.

**Done when:** everything passes on the release version, no blocker or major is open, and the list "not checked" is
honest and short. **Gate C for L.** Then ask the owner for the go to publish.
