---
name: build-and-ship
description: The full process for making something and putting it live, from first idea to after launch - questions, research, plan, build, tests, independent review, release, launch material and updates. Use it whenever the user wants to create, build, rebuild or launch an app, software, tool, automation, website, landing page, sales page, funnel or online shop, says "I have an idea for", "let's make", "build me", "start a new project", "plan this properly", or wants to add a feature to or release a new version of something that was built this way, even if they do not mention a process. Not for one-off content such as a caption, a reel script or an email, and not for a small question about code.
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
   publish.
3. **"Done" means checked.** Say what was tested, with the numbers, and just as plainly what was not.

"The owner" is the person you work for. Their own rules (tone, language, what to ask first, who does what) win over
this skill. So do the project's `CLAUDE.md` and `docs/DECISIONS.md`.

## Step 1: size it

| | **S** | **M** | **L** |
|---|---|---|---|
| For example | Landing page, one-page site, one simple automation | Website with several pages, funnel with email follow-up, simple tool without logins | App, software, shop, anything with accounts |
| Documents | `BRIEF.md` | `BRIEF.md`, `DECISIONS.md`, `STATUS.md`, `RELEASE.md` | All templates |
| Research | One pass, 3 to 5 good examples | 2 or 3 questions side by side | 5 to 7 or more researchers side by side |
| Independent reviews | 1, before going live | 2: the plan and the result | Gates A, B and C |
| Owner's go | Brief, publish | Brief, plan, publish | Brief, plan, every phase, publish |
| Sessions | One | A few | One phase per session |

**Go up to L, at least for that part, when any of these is true**, however small it looks: it stores people's data in a
way they would miss, takes money, has logins, handles health, money or children's data, must work offline, or runs on
phones as an installed app. These are the things that cannot be repaired with a quick edit later.

Tell the owner the size and why in one line. Changing something that is already live? Go to
`references/after-launch.md`, "The change loop".

## Step 2: set up the project

Everything that matters is saved in files, because a session ends and forgets. Run:

```bash
python3 <this skill>/scripts/start_project.py --name "Project name" --size S --type landing-page --dir <project folder>
```

It copies the templates for that size, fills in the name and date, and never overwrites a file. Types:
`landing-page`, `website`, `app`, `software`. Without a shell, copy the templates from `assets/templates/` by hand or
keep the brief in the chat.

## Step 3: go through the stages

Read the reference file of a stage when you get there, and the track for the type of project before stage 1.

| Track | Read |
|---|---|
| Landing page, sales page, opt-in, funnel | `references/track-landing-page.md` |
| Website | `references/track-website.md` |
| App: web, Android, iPhone | `references/track-app.md` |
| Software, internal tool, automation, integration | `references/track-software.md` |

| # | Stage | What it answers | Done when | Read |
|---|---|---|---|---|
| 1 | **Discover** | What, for whom, why, where will it live? | The brief is filled in and the owner says go | `references/discover.md` |
| 2 | **Research** | Who solved this before? What are the rules and limits? | Every fact the plan needs has a source | `references/research.md` |
| 3 | **Plan** | What exactly gets built, in which order, what not? | The review finds no blocker and the owner says go | `references/plan.md` |
| 4 | **Foundation** | Can we build, test and put it online at all? | An almost empty version passes all checks and opens at a test address | `references/build.md` |
| 5 | **Build** | Core first, then the look, then the screens or pages | Everything in the plan works with real content | `references/build.md` |
| 6 | **Verify** | Does it hold up for real people on real devices? | All checks pass and the review finds no blocker | `references/verify.md` |
| 7 | **Release** | Is it live, and is it the right version? | The live version was checked, not just uploaded | `references/release.md` |
| 8 | **Launch** | How do people hear about it and learn it? | Material matches the live version | `references/launch.md` |
| 9 | **After launch** | What do people say, what is next? | Never: the change loop | `references/after-launch.md` |

For S, stages 2 to 5 are short and flow into each other, but none is skipped. The order matters: a decision costs a
sentence in stage 1, an hour in stage 3 and a rebuild in stage 5.

## Rules that hold in every stage

**Working with the owner**
- Bring decisions, not homework: every question comes with your recommendation and what happens if they do not
  answer. They should be able to reply "all defaults, except 3".
- Say so when an idea is weak or there is a cheaper way, before building it. Then build what they decide.
- "Can it do X?" is usually a wish, not a trivia question. Answer what it takes and offer to build it. Do not decide for
  them that it stays out.
- Every decision goes into `DECISIONS.md` with the date and their own words. A new decision marks the old one as
  replaced and does not erase it.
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

Update `STATUS.md` (S: the log in `BRIEF.md`), save everything in the repository, then report:

1. What is done.
2. What was checked, with results.
3. What is not checked or not done.
4. What you need from the owner: numbered, each with your recommendation.
5. What comes next.

Keep it short. The details are in the files. Then stop if the table above asks for a go.
