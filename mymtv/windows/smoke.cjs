// Runs the installed MyMTV.exe on a real Windows machine and looks at the page inside it.
// Usage: node smoke.cjs <path to MyMTV.exe>
const { spawn, execFileSync } = require('node:child_process');
const assert = require('node:assert');
const fs = require('node:fs');
const { chromium } = require('playwright-core');

const exe = process.argv[2];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ps = (script) => execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8' }).trim();
const USER32 = `Add-Type @'
using System; using System.Runtime.InteropServices;
public struct R { public int L, T, Rt, B; }
public static class U {
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out R r);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
'@; [void][U]::SetProcessDPIAware(); $h = (Get-Process MyMTV | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1).MainWindowHandle; `;
const show = (how) => ps(`${USER32}[void][U]::ShowWindow($h, ${how})`);
const rect = () => ps(`${USER32}$r = New-Object R; [void][U]::GetWindowRect($h, [ref]$r); "$($r.L),$($r.T),$($r.Rt),$($r.B)"`);
const screen = () => ps(`Add-Type -A System.Windows.Forms; ${USER32}$b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; "0,0,$($b.Width),$($b.Height)"`);
const shot = (name) => ps(`Add-Type -A System.Windows.Forms,System.Drawing; ${USER32}$b = [Windows.Forms.Screen]::PrimaryScreen.Bounds;
$i = New-Object Drawing.Bitmap $b.Width, $b.Height; [Drawing.Graphics]::FromImage($i).CopyFromScreen(0, 0, 0, 0, $i.Size); $i.Save("$PWD\\shots\\${name}.png")`);

async function connect() {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
  const page = browser.contexts()[0].pages().find((p) => p.url().includes('/mymtv/watch/'));
  return { browser, page };
}
async function open() {
  spawn(exe, [], { detached: true, stdio: 'ignore' }).unref();
  let last;
  for (let i = 0; i < 30; i++) {
    await wait(1000);
    try {
      const found = await connect();
      if (found.page) return found;
      await found.browser.close();
      last = 'no MyMTV page';
    } catch (e) { last = e; }
  }
  shot('did-not-open');
  throw new Error('MyMTV did not open: ' + last);
}
async function visibility() {
  const target = (await (await fetch('http://127.0.0.1:9333/json')).json()).find((t) => t.url.includes('/mymtv/watch/'));
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, no) => { socket.onopen = ok; socket.onerror = no; });
  const answer = new Promise((ok) => { socket.onmessage = (m) => ok(JSON.parse(m.data).result.result.value); });
  socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: 'document.visibilityState' } }));
  const value = await answer;
  socket.close();
  return value;
}
const close = () => { ps('Get-Process MyMTV | ForEach-Object { [void]$_.CloseMainWindow() }'); };
const label = (page) => page.evaluate(() => (document.querySelector('[data-act=toggle]') || { getAttribute() {} }).getAttribute('aria-label'));
const act = (page, a, arg) => page.evaluate(([x, y]) => {
  const b = document.createElement('button');
  b.setAttribute('data-act', x); b.setAttribute('data-arg', y || ''); document.body.appendChild(b); b.click(); b.remove();
}, [a, arg]);
const step = (text) => console.log('ok  ', text);

(async () => {
  fs.mkdirSync('shots', { recursive: true });
  let { browser, page } = await open();
  await page.waitForSelector('#boot button', { timeout: 30000 });
  assert.strictEqual(page.frames().filter((f) => /youtube/.test(f.url())).length, 0);
  step('opens and waits for a tap');
  shot('1-start');

  await page.click('#boot button');
  await page.waitForFunction(() => document.body.classList.contains('is-on'));
  await wait(9000);
  assert.ok(page.frames().some((f) => /youtube\.com\/embed/.test(f.url())), 'the YouTube player is there');
  step('the YouTube player loads; button says ' + await label(page));
  shot('2-home');

  // Playwright keeps a page looking visible, so this is asked without it.
  await browser.close();
  assert.strictEqual(await visibility(), 'visible');
  show(6);
  await wait(1500);
  assert.strictEqual(await visibility(), 'hidden');
  show(9);
  await wait(1500);
  assert.strictEqual(await visibility(), 'visible');
  step('a minimised window hides the page (the page then pauses by itself)');
  ({ browser, page } = await connect());

  const small = rect();
  await act(page, 'tab', 'channels');
  await page.locator('[data-act=full]:visible').first().click({ timeout: 5000 }).catch(() => act(page, 'full'));
  await wait(2500);
  const full = await page.evaluate(() => !!document.fullscreenElement);
  shot('3-full');
  if (full) {
    assert.strictEqual(rect(), screen());
    await page.evaluate(() => document.exitFullscreen());
    await wait(1500);
    assert.strictEqual(rect(), small);
    step('full screen covers the whole screen and goes back');
  } else throw new Error('full screen did not start');

  await act(page, 'fav');
  await wait(500);
  const saved = await page.evaluate(() => localStorage.getItem('mymtv.favs'));
  assert.ok(saved, 'a like is saved');
  spawn(exe, [], { stdio: 'ignore' });
  await wait(2500);
  assert.strictEqual(ps('(Get-Process MyMTV).Count'), '1');
  step('a second start does not open a second window');

  await browser.close().catch(() => {});
  close();
  await wait(4000);
  ({ browser, page } = await open());
  await page.waitForSelector('#boot button', { timeout: 30000 });
  assert.strictEqual(await page.evaluate(() => localStorage.getItem('mymtv.favs')), saved);
  step('likes are still there after closing');
  await browser.close().catch(() => {});
  close();
  await wait(2000);
  assert.strictEqual(ps('@(Get-Process MyMTV -ErrorAction SilentlyContinue).Count'), '0');
  step('closes completely');
  process.exit(0);
})().catch((e) => { try { shot('failed'); } catch (x) { /* no screen */ } console.error('FAILED', e); process.exit(1); });
