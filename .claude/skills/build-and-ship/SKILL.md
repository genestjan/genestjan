---
name: build-and-ship
description: The full process for making something and putting it live, from first idea to after launch - questions, research, plan, build, tests, independent review, release, launch material and updates. Use it whenever the user wants to create, rebuild or launch an app, software, tool, automation, integration, website, landing page, sales page, funnel or online shop, for themselves or for a client, on a page builder (GoHighLevel, Kajabi, WordPress, Shopify) or in code. Also when they say "I have an idea for an app", "start a new project" or "plan this properly", and when they want a new feature, a redesign or a new version of a site, page or app that is already live. Use it even if they do not mention a process. Not for content on its own (captions, carousels, reel scripts, videos, slides, emails, spreadsheets) and not for a quick question about code.
---

# Build and ship

One process for everything that gets built and put live. It comes from a real project that went from an idea to a
live, tested app with updates, and it keeps what worked and guards against what went wrong
(`references/lessons.md`).

The stages are always the same. **How much work goes into each one depends on the size of the project.** A landing page
that gets the paperwork of an app never ships. An app that gets the planning of a landing page loses people's data.
So size it first.

## The three promises

1. **Nothing is built on a guess.** Facts are looked up, open points are written down with a default, and what nobody
   checked is marked `UNVERIFIED`.
2. **Nothing goes live without the owner's go**, and a go covers only what was asked. A go for the plan is not a go to
   publish. In client work the client's written yes is needed as well.
3. **"Done" means checked.** Say what was tested, with the numbers, and just as plainly what was not.

"The owner" is the person you work for. Their own rules (tone, language, what to ask first, who does what) win over
this skill. So do the project's `CLAUDE.md` and `docs/DECISIONS.md`.

## Step 1: size it

| | **S** | **M** | **L** |
|---|---|---|---|
| For example | One landing page with its thank-you page and the confirmation and reminder emails, one-page site, one simple automation | Website with several pages, funnel with several sales pages or a platform's own checkout, tool for a team | App, own shop or software, anything where you look after data, logins or payments yourself |
| Documents | `BRIEF.md` with a log | plus `DECISIONS.md`, `STATUS.md`, `RELEASE.md`, `OWNER_CHECKS.md`, project rules (`CLAUDE.md`) | plus build plan, requirements, architecture, test plan, start lines, agents |
| Research | One pass, 3 to 5 good examples | 2 or 3 questions side by side | 5 to 7 or more researchers side by side |
| Independent reviews | 1: the result, before publishing | 2: the plan, the result | Research facts, plan (Gate A), core (Gate B), screens, everything (Gate C). Every plan of a large stage as well |
| Owner's go | Brief together with the text, publish | Brief, plan, publish | Brief, plan, end of every stage, publish, share widely |
| Sessions | One | A few | One stage per session, stage 5 in three |

**L, at least for that part, when you yourself would be responsible for one of these**, however small it looks: data
people would miss if it were gone, payments, logins, health or children's data, working offline, or an app installed on
phones. These cannot be repaired with a quick edit later. When a platform looks after it (checkout in Kajabi, contacts in
GoHighLevel), the platform carries that risk: size M is enough, but test exactly those points.

**Between two sizes, take the smaller one** and grow when something real asks for it, except for the list above.

Tell the owner the size and why in one line. **Changing something that is already live?** Go to
`references/after-launch.md`, "The change loop".

**"I need it today":** for S, do not wait for answers to start. Make the draft with the defaults, mark every gap so that
nobody can miss it, and ask at the same time. A draft that only you and the owner can see needs no go. Publishing does.

## Step 2: decide where it is saved, then set it up

Everything that matters is saved in files, because a session ends and forgets.

**First look at where you are.** The brief holds money, rights and names. If the current repository is public, or belongs
to another project or client, do not write it there. Use a private repository of its own (ask the owner before creating
one), or a folder that is not published, and say which.

```bash
python3 <this skill>/scripts/start_project.py --name "Project name" --size S --type landing-page --dir <project folder>
```

It puts the templates for that size into `docs/`, fills in the name and date, and never changes a file that exists. If
the project grows, run it again with the larger size. Types: `landing-page`, `website`, `app`, `software`. Templates that
belong to a later stage stay empty until then. Without a shell, take the templates from `assets/templates/` by hand or keep
the brief in the chat.

## Step 3: go through the stages

Read the reference file of a stage when you get there, and the track for the type of project before stage 1.

| Track | Read |
|---|---|
| Landing page, sales page, opt-in, funnel | `references/track-landing-page.md` |
| Website | `references/track-website.md` |
| App: web, Android, iPhone | `references/track-app.md` |
| Software, internal tool, automation, integration | `references/track-software.md` |
| Anything on a page builder or platform, **in addition** | `references/no-code.md` |

| # | Stage | What it answers | Done when | Read |
|---|---|---|---|---|
| 1 | **Discover** | What, for whom, why, where will it live? | The brief is filled in and the owner says go | `references/discover.md` |
| 2 | **Research** | Who solved this before? What are the rules and limits? | Every fact the plan needs has a source | `references/research.md` |
| 3 | **Plan** | What exactly gets built, in which order, what not? | M and L: the review finds no blocker and the owner says go. S: it is part of the brief | `references/plan.md` |
| 4 | **Foundation** | Can we build, test and put it online at all? | An almost empty version passes all checks and opens at a test address | `references/build.md` |
| 5 | **Build** | Core first, then the look, then the screens or pages | Everything in the plan works with real content | `references/build.md` |
| 6 | **Verify** | Does it hold up for real people on real devices? | All checks pass and the review finds no blocker | `references/verify.md` |
| 7 | **Release** | Is it live, and is it the right version? | The live version was checked, not just uploaded | `references/release.md` |
| 8 | **Launch** | How do people hear about it and learn it? | Material matches the live version, and the owner said go for sharing | `references/launch.md` |
| 9 | **After launch** | What do people say, what is next? | Never: the change loop | `references/after-launch.md` |

For S, stages 1 to 3 are one document and one go, and stages 4 and 5 flow into each other. None is skipped. The order
matters: a decision costs a sentence in stage 1, an hour in stage 3 and a rebuild in stage 5.

## Rules that hold in every stage

**Working with the owner**
- Bring decisions, not homework: every question comes with your recommendation and what happens if they do not
  answer. They should be able to reply "all defaults, except 3".
- Say so when an idea is weak or there is a cheaper way, before building it. Then build what they decide.
- "Can it do X?" is usually a wish, not a trivia question. Answer what it takes and offer to build it. Do not decide for
  them that it stays out.
- Every decision goes into `DECISIONS.md` (S: the table in the brief) with the date and their own words. A new decision
  marks the old one as replaced and does not erase it.
- When they must do something by hand, write steps for somebody who has never done it: where to start, one action per
  step, what the button says and where it is, what they should see then, and what to do if it looks different.

**Stop and ask first** before: anything that costs money, creating accounts or cloud projects, installing anything that
needs a login or key or runs its own commands, publishing, merging into the live branch, sending messages to people,
deleting what you did not make, rewriting shared history. Keys and passwords never go into code, chat or documents.

**Honesty**
- Never invent numbers, testimonials, client names, package names, versions or test results.
- Look up the current official documentation for every tool, price and rule. Memory is out of date.
- Reuse before building: look for something that already solves it, and check its licence. Do not copy code under GPL,
  AGPL or SSPL into the owner's product, and never copy code that belongs to someone else's client.
- Report failures with the output. "Tested in a browser, not on a real phone" is a good sentence.

**When something fails**
- The same error twice: stop. No third blind try. Read the cause, or give it to a reviewer who has not seen your
  attempts.
- A failing test means either the product or the test is wrong. Check against the plan which one it is. Never weaken a
  test to get it green.

**Who does what** (when subagents are available): `references/team.md`. In short: the lead plans, writes the shared
parts, merges and ships; explorers, researchers and workers do the parts in parallel; a reviewer who has not seen the
work checks it. Without subagents, do the parts one after the other, and do each review as a separate pass with the
checklist, reading the files again instead of trusting your memory.

**Other process skills.** This skill decides the stages and the gates. If the project already has another planning
method in use, keep that one and use this skill for what it does not cover, usually stages 6 to 9. Do not run two
planning methods side by side.

## At the end of every stage

Update `STATUS.md` (S: the log in the brief), save everything where step 2 decided, then report:

1. What is done.
2. What was checked, with results.
3. What is not checked or not done.
4. What you need from the owner: numbered, each with your recommendation.
5. What comes next.

Keep it short. The details are in the files. Then stop if the table above asks for a go.
