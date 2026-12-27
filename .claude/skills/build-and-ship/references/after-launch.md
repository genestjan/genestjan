# Stage 9: After launch

## The change loop

For every change to something that is live: feedback, new feature, new logo, bug. It is the whole process again, small. How small
depends on the change.

- **Where the documents go:** `SKILL.md`, step 2, holds here too. Never into a public repository or a published folder.
- **On a page builder** read `no-code.md` first. "Branch" then means a copy with the date in its name, made before the first
  change, and "way back" means that copy.

| Change | Do | Go |
|---|---|---|
| **Tiny:** typo, text, colour, picture | Change it, look at it on phone and computer, publish, look at it live. A line in the log | One: "shall I publish this?" If the owner asked for exactly this change to go live, that was the go |
| **Normal:** new section, page or feature that saves nothing new | Steps 1 to 9 with a short plan | One, before publishing |
| **Deep:** touches saved data, money, logins, permissions, or many pages | Steps 1 to 9 with a written plan and a review before the first line of code, however small it looks | Two: after the promise and plan, and before publishing |

"Prepare everything" is a go for work on a separate branch or copy, not for publishing. For a client's product, a
tiny change the client asked for in writing has their yes. Everything else needs their written yes to the
finished version. For small corrections, agree once that you may do them without asking.

**Was it not built with this process?** Then first write one page (`BRIEF.md`): what it is, who uses it and how many, where
it lives and how it goes live, which data it holds, who has access, how to go back. Look at the live version, not only at
the files: they are often not the same. If the source of what is live is missing, say so before changing anything.

1. **Understand.** Read the feedback in the original words, with the picture that came with it. Which moment, which
   screen, what did the person expect? Ask when something cannot be read. Do not guess.
2. **Promise.** Tell the owner in plain words what they will get, what it will not do, and what it costs (size, speed, a
   new permission, no way back). This becomes the acceptance list.
3. **Plan** as the table says. For saved data always answer: what happens on saving, on restoring an old backup, on updating
   in the middle of use, on going back, when storage is full?
4. **Build on its own branch,** with tests. Several changes at once: one branch each, joined at the end.
5. **Review** of the finished change by somebody who has not seen it.
6. **Documents:** decision, status, everything that says "it cannot do this".
7. **All checks again** on the joined version. Not only the new part: old parts break too.
8. **Upgrade test** from the version that people have now, in the middle of using it.
9. **Release** as in `release.md`, with the owner's go. Then offer the owner a short message for the
   person who gave the feedback.

Bugs: first make it happen again, then a test that fails, then the fix. Bugs that lose data or money go before
everything else.

## Collecting

One place for feedback, wherever it comes from. For each: date, exact words, what is behind it, decision (now, later,
no) and why. Three people stumbling over the same thing is worth more than one long wish list.

## Looking at the numbers

After one week and after four: compare with the goal in the brief. Did it move? If not, what is the smallest change that
could? Change one thing at a time, or nobody knows what helped.

## Looking after it

| When | What |
|---|---|
| Every month | Does it still work: form, payment, download? Is the backup readable? |
| Every quarter | Updates of the libraries and the platform, with all checks |
| Every year | Domain, certificates, keys, paid plans, privacy text, still needed? |
| Written down once | What costs money and when, what expires, who has access |

## Handing over (client work)

- [ ] Accounts, domain and payment are in the client's name, and they can sign in
- [ ] A short guide: how to change a text, where entries arrive, what to do when something breaks
- [ ] List of what it costs per month and year
- [ ] What is included after handover and what is extra, in writing
- [ ] Your own access removed or agreed

## Learn from it

At the end of a version, three questions: what cost the most time, what did the owner correct, what did a check find that
should have been seen earlier? If the answer would help every project, propose a change to `lessons.md` of this skill.
