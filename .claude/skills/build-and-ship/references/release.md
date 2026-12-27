# Stage 7: Release

Goal: the right version is live, it was checked there, and there is a way back or a known reason why not.
On a page builder or platform, read `no-code.md` for how to publish and go back.

**Live and shared are two different steps.** First publish quietly, check on the real address and on real phones, then tell
people. L: each step has its own go. S and M: one go can cover both, when
the question names both.

## Before asking for the go

- [ ] All checks passed on this exact version
- [ ] Version number raised everywhere it is shown (app, page, download)
- [ ] Client work: the client's yes in writing, for this version
- [ ] The way back is known. **Can the last version read what the new one saves?** If not, there is no way back: say so
      to the owner before, and be extra sure about the upgrade test
- [ ] Privacy text, cookie notice and terms match what it really does
- [ ] Nothing secret in the files, no test data, no test keys, no "do not index" left on a page that should be found
- [ ] The published folder holds no project documents (`SKILL.md`, step 2)
- [ ] What else runs at the same address? Make sure it keeps working
- [ ] Backup of what is live now, or the commit number to return to

Then ask in one clear sentence, naming everything that will happen: "Shall I merge this into the live branch and publish
it as version 1.2 (website and Android file)?" The go covers exactly that.

## Publish

1. Merge, wait until the automatic checks are green for that commit.
2. Build from that commit, not from a folder that was lying around. Write the commit into the release (`release.txt`).
3. Publish in **one step of its own**, so it can be taken back without touching anything else.
4. Keep the files of the release before for a while: a browser with an old page may still ask for them.
5. Avoid a Friday evening, or the hour before an event.

## Check it live

Uploaded is not live, and live is not correct: old copies stay in caches, files get lost, hosting behaves differently.

- [ ] Static site: `python3 <this skill>/scripts/check_live.py <folder> <address>` compares every file with the live one
- [ ] `python3 <this skill>/scripts/page_check.py <address>` for the main pages
- [ ] Go through the main path once **on the live address**: form arrives, payment in test mode, download is the right file
- [ ] Project documents are not public: `<address>/docs/BRIEF.md`, `/BRIEF.md` and `/CLAUDE.md` answer 404
- [ ] The other things at that address still answer
- [ ] Take test visits and test entries out of the numbers

## Before sharing widely

- [ ] Every owner check that blocks sharing has passed
- [ ] Name check done, if something is printed or paid for
- [ ] The host allows this use. Some free hosts do not allow shops or paid software
- [ ] The owner's go for sharing. Client work: also the client's, in writing, for everything in their name or on their budget

## If it is bad

- **Way back is safe:** go back first, look for the cause afterwards.
- **Not safe:** fix forward, small, with a test, through the same checks.
- Tell the owner straight away: what people see, what you are doing, what they should do.

## Write it down

`STATUS.md` (S: the log in the brief): version, date, commit, what is in it, check results, what was not checked.
`RELEASE.md` (M, L): every step that was not in it yet, so the next release is a list and not a memory.

## Keys and accounts

- The key that signs an app decides whether people can ever update. Two safe copies, one of them with the owner. Never
  in the code.
- Accounts, domains and payment belong to the owner or client, with their email address. The builder gets access.

## Tell the owner

Short: it is live, where, what is new, what was tested, what was not, what they should do now (with steps), and what
cannot be undone.
