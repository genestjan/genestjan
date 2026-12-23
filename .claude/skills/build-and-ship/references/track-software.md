# Track: software, internal tool, automation, integration

One simple automation between tools that look after the data themselves: S. Tool for a team, or several automations that
build on each other: M. Own software that stores customer data, handles money or has its own logins: L. Inside a platform,
also read `no-code.md`.

## Ask in stage 1

1. Show me how it is done today, step by step, with real files. Who does what, how long does it take, where do mistakes
   happen?
2. How often does it run, how many entries? What does an hour of this work cost? Is automating worth it?
3. Which systems are involved, and which one is **right** when two disagree?
4. What happens if it does not run for a day? If it runs twice?
5. Who notices a failure, and how?
6. Who may see and change what?
7. Is there a feature in the tools you already pay for that does this?

**Cheapest first:** a setting in the existing tool, then a ready connector, then a small automation (Zapier, Make, n8n,
workflow in the CRM), then own code. Own code is only cheaper when it runs often or the others cannot do it.

## Plan

- **Draw the flow:** trigger, steps, decisions, result, and for every step "what if this fails?".
- **Data list:** each field, where it comes from, where it goes, format, required or not.
- **One source of truth** for each kind of data. All others are copies.
- **Safe to run twice:** recognise what was already handled, by number or email, so nobody gets two invoices.
- **Limits** of the systems: requests per minute, sizes, what the plan allows. Look them up.
- **Least access:** its own key with only the rights it needs, stored in the secret store of the platform.

## Build

1. Read only first: fetch and show, change nothing.
2. Then a **dry run**: write what would happen into a list, and let the owner check it against real cases.
3. Then for real with one test entry, then with a small group, then for everybody.
4. Log every run: when, how many, what failed. Send a message on failure to a person who will act.
5. A switch to turn it off at once.

Messages to real people (email, SMS, chat) stay off until the owner says go. In tests they all go to one test address.

## Checks

- [ ] Real examples, including the strange ones: empty field, accents, two entries with the same name, refund, time zone
- [ ] Twice in a row: nothing doubled
- [ ] Other system not reachable: waits or reports, loses nothing
- [ ] The failure message really arrives
- [ ] A person without rights cannot see or change it, also not through the direct link
- [ ] Compared with the manual way for a few days, side by side
- [ ] Somebody else can switch it off and on with the guide

## Release and after

Run old and new side by side until the results agree, then switch over on a quiet day. Hand over one page: what it does,
when, which accounts, what a failure looks like, how to switch it off, who to call. Look at the log after a day, a week
and a month.
