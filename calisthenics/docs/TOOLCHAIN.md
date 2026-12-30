# Toolchain for an offline-first calisthenics PWA (Blood -> Wasm + thin HTML/CSS/JS)

Researched 2026-12-30. This research installed nothing. Versions come from `npm view`, git tags and shallow clones.
"Last commit" is the default-branch HEAD on that date. "Size" is npm unpacked size and/or repo file count.

## 0. Container facts (checked locally)
- Node 22.24.0, clang 18.1.3, `/usr/bin/wasm-ld`, glibc 2.39, x86_64 with AVX2. These meet Blood's documented needs. Blood 0.0.28 was installed after this research; see `BLOOD_TOOLCHAIN_CHECK.md`.
- Global `playwright` 1.63.0, browser revision 1243 (Chromium 159) in `/opt/pw-browsers`, `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`.
- A generated H.264 MP4 decoded in headless Chromium (16 frames). Playwright's docs say bundled Chromium can lack some codecs (https://playwright.dev/docs/browsers), so treat this as a local result only.
- Only Chromium is present. iOS Safari (service worker, storage eviction, video) is untested by anything below. Test on a real phone.
- youtube.com, cdn.pixabay.com, videos.pexels.com and developer.chrome.com are blocked here.

## 1. What is already there
(a) Enabled in `/home/user/genestjan/.claude/settings.json` (13):
expo@expo-plugins, building-react-native-apps@callstack-agent-skills, testing-react-native-apps@callstack-agent-skills, ui-ux-pro-max, frontend-design, modern-web-guidance@googlechrome, ruflo-core, ruflo-console, ruflo-mods, ruflo-swarm, safe-anything, superpowers, rea.

(b) Actually installed in this container: `~/.claude/plugins/installed_plugins.json` is empty, so do not assume any of (a) is active.

(c) Only scripted in `/home/user/genestjan/setup-plugins.sh` (not run here as far as `claude mcp list` shows): Playwright MCP, glyph, graphify, firecrawl, perplexity, higgsfield, quickbooks, mcp-chrome, 21st, video-use, headroom, ponytail, codeburn, spec-kit. Several need keys.

(d) Already configured in this session: a `context7` plugin MCP. `claude mcp list` shows "Failed to connect (ERR_PROXY_TUNNEL)".

Project skills in `.claude/skills` are Instagram, spec-kit and media ones; none cover Blood. Claude Code CLI here is 2.1.358.

## 2. Tools

### Blood compiler + skill: INSTALL (first)
- https://github.com/anomalyco/blood , releases https://github.com/anomalyco/blood/releases
- 0.0.28, MIT (also see THIRD-PARTY-NOTICES.md). Local clone HEAD 520e7e4 (2026-12-30); full checkout 323 MB.
- Pre-alpha: no backward compatibility before 1.0; std.crypto unaudited. Pin the version.
- Install: run the "Manual verified archive install" block in `skills/blood/SKILL.md` (pins 0.0.28, verifies SHA256SUMS, installs to `~/.local/blood`). The checksum URL answered HTTP 200 from here; the install was not run.
- Skill: `skills/blood/`, ~216 KB on disk, MIT, last commit 2026-12-30. It states its syntax matches v0.0.28. HEAD is NOT the tag (tag c3b7430), so copy from the tag:
      git clone --depth 1 --branch v0.0.28 https://github.com/anomalyco/blood.git <tmp>/blood
      mkdir -p <newapp>/.claude/skills
      cp -r <tmp>/blood/skills/blood <newapp>/.claude/skills/blood
- Wasm (docs/targets.md, docs/guide/ffi.md): `blood build app.main --target wasm32-unknown-unknown --emit cdylib -o app.wasm`. Single-threaded. After a trap, discard the instance and create a new one. `wasm32-unknown-unknown` is listed as CI-tested.
- Worth reading: `pkg/ui/web/js/trap.js` (1.2 KB, MIT, wasm trap decoder). The rest of `pkg/ui/web` is a canvas UI, not a thin HTML shell.
- Secrets: none.

### Blood LSP / editor support: SKIP
- `blood lsp` (stdio): diagnostics, hover, definition, symbols, folding. No completion, rename or references. https://raw.githubusercontent.com/anomalyco/blood/v0.0.28/editors/README.md
- Grammars: TextMate/VS Code, Zed, Neovim, Sublime; tree-sitter mirror https://github.com/anomalyco/tree-sitter-blood (MIT, 2026-12-22, 16 files).
- No ready-made Claude Code LSP plugin found. `blood check`, `blood lint`, `blood test` cover the agent's need.
- If wanted later, an UNTESTED plugin `.lsp.json` (https://code.claude.com/docs/en/plugins-reference):
      {"blood":{"command":"blood","args":["lsp"],"extensionToLanguage":{".blood":"blood"}}}

### Plain Playwright Test: INSTALL (pinned)
- https://github.com/microsoft/playwright , Apache-2.0, last commit 2026-12-30, 3133 files, latest 1.66.1.
- Install 1.63.0, not latest: 1.66.1 expects Chromium revision 1260, the container has 1243 and downloads are disabled.
      npm i -D --save-exact @playwright/test@1.63.0
- Offline/SW: service worker inspection is Chromium-only; `context.route()` sees SW requests (https://playwright.dev/docs/service-workers). Use `context.setOffline(true)` and verify it really cuts SW traffic in the first test (for example stop the static server too).
- Secrets: none.

### Playwright MCP: SKIP
- https://github.com/microsoft/playwright-mcp , @playwright/mcp 0.0.88, Apache-2.0, last commit 2026-12-28, 101 KB, 46 files.
- `claude mcp add playwright -- npx -y @playwright/mcp@0.0.88 --headless --isolated --executable-path /opt/pw-browsers/chromium` (untested; it bundles a Playwright 1.67 alpha).
- README says it is "not a security boundary" and that CLI + skills costs less context for coding agents. Scripts give repeatable tests, so they are enough. No secrets.
- Also skip @playwright/cli 0.1.27 (Apache-2.0, 2026-12-28, 139 KB, https://github.com/microsoft/playwright-cli).

### Chrome DevTools MCP: SKIP (optional for performance debugging)
- https://github.com/ChromeDevTools/chrome-devtools-mcp , 1.17.0, BSD-3-Clause, last commit 2026-12-30, 9.9 MB, 470 files.
- `claude mcp add chrome-devtools -- npx -y chrome-devtools-mcp@1.17.0 --headless --isolated --executablePath /opt/pw-browsers/chromium --no-usage-statistics --no-performance-crux` (untested; only Google Chrome and Chrome for Testing are officially supported).
- Privacy: usage statistics are on by default; performance tools can send trace URLs to Google CrUX; it exposes browser content to the agent. No secrets.

### Docs lookup MCP (Context7): SKIP adding
- https://github.com/upstash/context7 , @upstash/context7-mcp 4.9.21, MIT, last commit 2026-12-30, 465 KB, 693 files.
- Already configured (failing through the proxy). Key optional, raises rate limits (free signup: ask first). Queries leave the machine; docs are community-contributed with no accuracy guarantee.
- Blood is better served by its own skill, `blood guide` and `blood map`. Whether Context7 indexes Blood was not checked.
- Manual add if ever needed: `claude mcp add --transport http context7 https://mcp.context7.com/mcp`

### Accessibility: INSTALL
- https://github.com/dequelabs/axe-core-npm , @axe-core/playwright 4.14.1, MPL-2.0, last commit 2026-11-24, 49 KB. Engine https://github.com/dequelabs/axe-core , 4.14.1, MPL-2.0, 2026-12-17, 3.4 MB.
      npm i -D --save-exact @axe-core/playwright@4.14.1
- Peer dependency `playwright-core >= 1.0.0`, so 1.63.0 is fine. Dev-only use of MPL-2.0 does not affect app code.
- Automated checks miss many problems (https://playwright.dev/docs/accessibility-testing). No secrets.

### Lighthouse: ON DEMAND only
- https://github.com/GoogleChrome/lighthouse , 13.9.1, Apache-2.0, last commit 2026-12-30, 19.6 MB, needs Node >=22.19.
      CHROME_PATH=/opt/pw-browsers/chromium npx -y lighthouse@13.9.1 http://localhost:4173 --chrome-flags="--headless=new" --output=json --output-path=<file>
  (not run here)
- The default config at HEAD has no PWA/installability/service-worker audits. Test manifest and offline with Playwright.
- Skip @lhci/cli 0.18.0 (Apache-2.0, https://github.com/GoogleChrome/lighthouse-ci) until there is CI with score budgets.

### JSON Schema validation: INSTALL ajv
- Not used in the end: `scripts/content/check.mjs` and the engine's own `content.check` do this job without it.
- https://github.com/ajv-validator/ajv , 8.21.0, MIT, last commit 2026-12-29, 1.0 MB. ajv-formats 3.0.1, MIT (published 2024-03-30).
      npm i -D --save-exact ajv@8.21.0 ajv-formats@3.0.1
- Use a ~20-line node script (`require("ajv/dist/2020")` for draft 2020-12). Also decode the same data in a Blood test with `@derive(std.Json)`.
- Skip ajv-cli 5.0.0 (last published 2023). Skip check-jsonschema (https://github.com/python-jsonschema/check-jsonschema , 0.40.0, Apache-2.0, 2026-12-12): adds Python for no gain.
- Secrets: none.

### Link and media checks
- Local media: ffprobe (already installed) plus a Playwright decode test. SKIP extra tools.
- Internal links: a Playwright crawl is enough for a small app.
- External links, ON DEMAND/CI: lychee https://github.com/lycheeverse/lychee , 0.25.0, MIT OR Apache-2.0, last commit 2026-12-29, 387 files.
      https://github.com/lycheeverse/lychee/releases/download/lychee-v0.25.0/lychee-x86_64-unknown-linux-gnu.tar.gz  (HTTP 200; verify checksum if published, not checked)
  Alternative: linkinator 8.1.0, MIT, 2026-12-30, 184 KB, https://github.com/JustinBeckwith/linkinator (`npx -y linkinator@8.1.0 <url>`). Skip broken-link-checker (last published 2022).
- Limit: video hosts are blocked here. HTTP 200 does not prove a video is embeddable. For YouTube use a real embed test (or oEmbed) from CI or the owner's network. Unverified.
- Secrets: none.

### Licence, dependency and secret scanning
- `npm audit`: built in, no install. It sends the dependency tree (including the package name) to the npm registry.
- license-checker-rseidelsohn: ON DEMAND. https://github.com/RSeidelsohn/license-checker-rseidelsohn , BSD-3-Clause, repo last commit 2026-12-29, 165 KB.
      npx -y license-checker-rseidelsohn@4.4.2 --summary
  Pin 4.4.2: 5.x and 6.x need Node >=24.
- Skip license-checker 25.0.1 (BSD-3-Clause, last release 2019).
- npm does not track vendored or copied code or videos; keep a manual attribution file.
- gitleaks: OPTIONAL. https://github.com/gitleaks/gitleaks , 8.30.1, MIT, last commit 2026-10-23, 454 files.
      cd <tmp> && curl -fsSLO https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_linux_x64.tar.gz -O https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_checksums.txt
      sha256sum -c --ignore-missing gitleaks_8.30.1_checksums.txt && tar -xzf gitleaks_8.30.1_linux_x64.tar.gz gitleaks
  WARNING: the npm package `gitleaks` is an unrelated third-party package. Never `npm i gitleaks`.
- osv-scanner: SKIP (npm audit covers it). https://github.com/google/osv-scanner , 2.8.1, Apache-2.0, 2026-12-30. WARNING: the npm package `osv-scanner` is a placeholder, not this tool.
- Secrets: none.

### Service worker: HAND-WRITTEN
- App shell + .wasm is a short, fixed file list: a small build step that writes a hashed precache list into a hand-written `sw.js` is enough. Serve `.wasm` as `application/wasm`.
- Cached video needs `206` Range responses (https://web.dev/articles/sw-range-requests). If video is cached, either add an explicit Range test for your handler, or use only workbox-range-requests 7.4.1 (MIT, 105 KB, needs bundling).
- Workbox https://github.com/GoogleChrome/workbox , 7.4.1, MIT, last commit 2026-09-02, 749 files. Skip workbox-build/cli unless the asset list grows complex. Skip vite-plugin-pwa 2.0.0 (MIT): needs Vite.

## 3. Lists
Run the npm commands inside the new app's own package, not the Next.js site's root package.json.

INSTALL NOW (free, local)
1. Blood 0.0.28 (verified archive) and its skill from tag v0.0.28
2. @playwright/test@1.63.0
3. @axe-core/playwright@4.14.1
4. ajv@8.21.0 + ajv-formats@3.0.1
(optional: gitleaks 8.30.1 binary)

ASK FIRST
- Context7 API key (signup)
- Allowing video hosts in the network settings, or running media checks in CI
- Any MCP with a key (firecrawl, perplexity, 21st, higgsfield) or OAuth (quickbooks): none is needed for this app
- Lighthouse CI upload targets or tokens

SKIP
- Playwright MCP, Playwright CLI, Chrome DevTools MCP, a second docs MCP
- Blood LSP plugin, Workbox build tooling, vite-plugin-pwa
- ajv-cli, check-jsonschema, broken-link-checker, license-checker, osv-scanner
- On demand via pinned npx, not installed: Lighthouse, license-checker-rseidelsohn, linkinator
