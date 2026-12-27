# Who does what

Only when subagents are available and the project is big enough to need them. For S, one lead and one reviewer are
enough. More agents cost more and do not make a small job better.

| Role | Model, effort | Does | Does not |
|---|---|---|---|
| **Lead** (this session) | strongest, high | Talks to the owner, plans, writes shared contracts, merges, runs all checks, releases | Hand over decisions |
| **Explorer** | mid-size, medium | Reads code, finds where things are | Change anything |
| **Researcher** | mid-size, medium | One question, official sources, licences | Install, decide |
| **Worker** | mid-size, medium | One clearly cut part with its tests | Touch other people's files or the contracts |
| **Reviewer** | strongest, extra high | Checks plans and results with fresh eyes | Fix, or see the work being made |

Ready-made definitions: `assets/templates/agents/`. `start_project.py` puts them into `.claude/agents/` for L. The owner's
own model rules come first.
If those rules name an adviser tool that is not available, the reviewer does that job.

- **Reading and researching:** 5 to 7 or more at once, as long as the questions do not overlap.
- **Writing:** at most 4 at once, each with their own working copy (git worktree) and their own files. Two workers never
  touch the same file.
- **The reviewer is asked** before a large plan is started, when the same error comes a second time, at the gates, before a
  change to saved data, and before a long piece of work is called done. For L that is more than three times: facts, plan,
  the plan and result of every large stage, and the end.

## Brief for a worker

```
Goal: <one sentence, with the acceptance criterion>
Read first: <paths>
You own: <folders and files you may change>
Read only: <contracts, shared files>. If one must change, stop and say why.
Rules: <CLAUDE.md, anything special>
Tests that must pass: <commands>
Done when: <list>
Report: files changed, tests run with results, what is unsure, open questions.
```

## Brief for a reviewer

```
You see this for the first time. Change nothing.
What it is: <one or two sentences on the project and who uses it>
Look at: <paths or the commit>. Rules: <paths of brief, decisions, plan>
What would hurt most: <data loss, wrong payment, broken main action>
Look especially at: <the parts you are least sure about>
Report blockers, majors and minors, each with place, a concrete case that goes wrong, and the fix.
Say what you verified and what is only a suspicion. Say what you did not check. No remarks on style.
Finding nothing is a valid answer.
```

Give paths, not your summary: a reviewer who reads your summary repeats your mistakes. Name the parts you doubt, but not
what you hope to hear.

## Merging

One branch at a time, all checks after each. When a worker reports "done", look at the result yourself: their report
says what they meant to do. When two results contradict each other, the plan decides, and if the plan is silent, the
lead decides and writes it down.
