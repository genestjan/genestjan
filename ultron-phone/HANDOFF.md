# Ultron: review and fixes (11 Dec 2026)

Second Claude session's review of commits bf3efe5 and 8a16ad8. Fixes are on
branch `claude/sleepy-planck-6lxen6`. Merge it before changing `ultron-phone/`
again, or the fixes below will conflict or be lost:

```
git fetch origin claude/sleepy-planck-6lxen6
git merge --no-edit origin/claude/sleepy-planck-6lxen6
```

That branch also has small site fixes (Beki FAQ em dashes, one first-person
line in `lib/content.ts`, `/lcs-reviewer/` in robots.txt, RideWise React Router
6.30.6). All Pages build and test steps passed with them.

## Fixed (verified)

| Problem | Fix |
|---|---|
| `--allowedTools Read,Glob,Grep,...` let Claude read ANY file on the laptop (tested with the real CLI: it quoted a file outside the working folder) and loaded the laptop's settings, hooks and MCP servers | `--tools` (Read, Glob, Grep, WebSearch), `--permission-mode dontAsk`, `--strict-mcp-config`, `--setting-sources ""`. Re-tested with the real CLI: outside file refused, inside file read, WebSearch works |
| Missing working folder fell back to the home folder | Falls back to `server/workspace` |
| WebFetch on by default (exfiltration path) | Off unless `allow_web_fetch: true` |
| `allow_edits` added bare `Bash` | Adds `Edit`/`Write` limited to `Edit(./**)`; never Bash |
| Any web page could POST to the API; DNS rebinding | Host must be an IP, plain computer name, `.ts.net` or `.local`; POST must be `application/json` and same-origin |
| PIN brute force by changing IP; counts never expired | Limit across all devices (20 per 10 min), counts expire, failures printed |
| Stalled connections held threads forever | 20 s socket timeout, max 32 connections |
| `SESSION_RE.match` accepted a trailing newline | `fullmatch` |
| Firewall rule open to any remote IP; printed "Done" on failure | Home subnet + Tailscale (100.64.0.0/10) only; says clearly when not run as administrator |
| Hand-made metallic effect (the owner asked to reuse, not invent) | Pizzicato ring modulator (MIT, after BBC R&D) in `app/ringmod.js` at voicebox's 40 Hz setting, normalised |
| No Ultron-like voice | "Ultron voice (laptop, Kokoro)": stock `am_michael` from a local Kokoro-FastAPI server (Apache-2.0). Owner's rule: nothing cloned from James Spader or any real person |
| App hung on "Thinking" if the laptop slept | Fetch timeouts |

Tests: 24 pass (`cd ultron-phone/server && python3 -m unittest test_server`).

## Still open

1. The PIN and replies cross home Wi-Fi as plain HTTP. Proposed fix (waiting on
   the owner, because it needs a Tailscale login): `tailscale serve --bg 8765`
   gives `https://<laptop>.<tailnet>.ts.net`, a real certificate. That also
   removes the Chrome flags step (mic and PWA install need HTTPS), the
   firewall .bat and the IP hunt, and works away from home. The server would
   then listen on 127.0.0.1 only.
2. A one-click Windows setup (winget: Python, Tailscale, Claude Code; Kokoro-FastAPI;
   desktop shortcut; start at login).
3. `START-HERE.txt` does not meet the repo's CLAUDE.md rule for owner
   instructions (start from turning on the laptop, one action per step, what
   you should see, what to do if it looks different). Its SAFETY lines were
   untrue before these fixes. Rewrite it after 1 and 2 are decided.
4. Part 6 installs the app before Part 7 makes the address secure, so the
   install is only a shortcut. Goes away with item 1.
