# Stage 3: Plan

Goal: decide exactly what gets built, in which order, and how we will know that it works, while changes are still free.
No product code in this stage.

## What the plan contains

| Part | S | M | L |
|---|---|---|---|
| Scope: this version, later, never | in the brief | in the brief | `docs/PRD.md` with user stories and acceptance criteria |
| Structure | order of the sections | page map and what each page is for | `docs/ARCHITECTURE.md`: parts, data, states, what happens without internet, what happens in a crash |
| Text | complete copy, before design | complete copy of the main pages | all texts in one file |
| Rules and maths | - | if there are any | one spec per hard part, with examples and edge cases |
| Data | what the form collects and where it goes | the same | in `docs/ARCHITECTURE.md`, with how it will change in later versions |
| Checks | the list in the track | the list in the track | `docs/TEST_PLAN.md` |
| Way live and way back | one line | `docs/RELEASE.md` | `docs/RELEASE.md` |
| Decisions with their reason | in the brief | `docs/DECISIONS.md` | the same. Technical ones with options, choice and the price of changing it later: `docs/ARCHITECTURE.md` |

**An acceptance criterion can be checked with yes or no.** "The form is easy" is a wish. "A visitor on a phone 360 px
wide sends the form with three fields, sees the thank-you page, and the owner gets the email" can be tested.

## Order of the work

Put first what is uncertain or what everything else stands on:

1. An almost empty version, online at a test address (stage 4).
2. The core: the rules, the calculation, the offer and copy, the connection that might not work.
3. The look: colours, type, building blocks.
4. Screens or pages, made from those blocks with the real core.
5. Checks on real devices.
6. Release, then launch material.

For L, write it into `BUILD_PLAN.md`: for every stage what it delivers, tests, review and "done when".
Stage 5 is cut into 5a core, 5b look and 5c screens. One of them per session, so each starts with a fresh head.
`KICKOFF.md` has a line for each that the owner can paste to start it.

## Think it through before it is built

Go through this list for the plan. These are the points that turn into rebuilds:

- **People's data:** what happens to it in an update? In a restore of an old backup? When two devices or tabs are open?
  When the phone is full?
- **No internet, slow internet,** the page closed in the middle.
- **Nothing there yet:** the first visit, an empty list. And **far too much:** 500 entries, a name of 40 letters.
- **Mistakes:** can the last action be undone? Is anything final without a question first?
- **Wrong hands:** what may a stranger with the link see or change?
- **Money:** paid twice, payment failed, refund, cancelled.
- **The way back:** if this version is bad, can we return to the last one? If not, say so now.
- **What the privacy text says** against what the thing really does.
- **Every number on screen** comes from the real calculation. No decoration.

## Gate A: the plan is reviewed

M and L: give the plan to a reviewer who has not seen it being written (`team.md`). They get file paths, not your
summary. Ask for: facts without a source, contradictions between documents, missing edge cases, data loss, too much
complexity for the goal, and what cannot be tested. Fix every blocker and major point, then let the changed parts be
checked again. Save the findings and what was done in `docs/reviews/`.

L: the plans of stages 4, 5a, 5b and 5c get the same check before their work starts, because each of them decides more than
fits into the first plan. Stage 6 works from the test plan that Gate A has checked.

S has no gate here. The owner reads the brief with the text, and the review comes before publishing.

**Done when:** no open blocker, every requirement can be tested, the "not in this version" list exists, and (M, L) the owner has said
go to: what they get, what they do not get, cost, and what they must provide by when.
