// Run: NODE_PATH=$(npm root -g) node --test mymtv/test/host.test.cjs
'use strict';
const { describe, it, before, after, afterEach } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const zlib = require('node:zlib');
const { chromium } = require('playwright');

const WEB = path.join(__dirname, '..', 'web');
const APP = fs.readFileSync(path.join(WEB, 'app.js'), 'utf8');
const FAKE = path.join(__dirname, 'fake-core.js');
const BASE_PATH = '/mymtv/watch/';
const EMPTY_WASM = Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };

const YT_STUB = `
  window.__yt = { calls: [], sync: false, silent: false };
  window.YT = { Player: function (id, opts) {
    var p = this, old = document.getElementById(id), frame = document.createElement('div');
    frame.id = id; old.parentNode.replaceChild(frame, old);
    __yt.created = (__yt.created || 0) + 1;
    p.destroy = function () { frame.parentNode.removeChild(frame); };
    __yt.opts = opts;
    __yt.emit = function (code) { opts.events.onStateChange({ data: code }); };
    __yt.error = function (code) { opts.events.onError({ data: code }); };
    ['loadVideoById', 'cueVideoById', 'playVideo', 'pauseVideo', 'seekTo', 'unloadModule'].forEach(function (name) {
      p[name] = function (a) { __yt.calls.push([name, a]); if (__yt.sync && name === 'loadVideoById') __yt.emit(1); };
    });
    p.getCurrentTime = function () { return 1.5; };
    p.getDuration = function () { return 200; };
    if (!__yt.silent) setTimeout(function () { opts.events.onReady({ target: p }); }, 0);
  } };
  window.onYouTubeIframeAPIReady();
`;

let server, base, browser, down = false, catalogText = 'MYMTV1 one';
const open = [];

before(async () => {
  server = http.createServer((req, res) => {
    if (down) return req.socket.destroy();
    const url = new URL(req.url, 'http://x');
    if (!url.pathname.startsWith(BASE_PATH)) { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('another app'); }
    const name = url.pathname.slice(BASE_PATH.length) || 'index.html';
    let body, type = TYPES[path.extname(name)] || 'application/octet-stream';
    if (name === 'catalog.gz') { body = zlib.gzipSync(catalogText); type = 'application/gzip'; }
    else if (name === 'mymtv.wasm') { body = EMPTY_WASM; type = 'text/plain'; } // wrong MIME on purpose
    else if (name === 'style.css') body = ''; // the host must not depend on the stylesheet
    else if (fs.existsSync(path.join(WEB, name))) body = fs.readFileSync(path.join(WEB, name));
    else { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
    res.end(body);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}${BASE_PATH}`;
  browser = await chromium.launch();
});
after(async () => { await browser.close(); server.closeAllConnections(); server.close(); });
afterEach(async () => { down = false; while (open.length) await open.pop().close(); });

async function boot(o = {}) {
  const context = await browser.newContext({ viewport: o.viewport || { width: 1920, height: 1080 }, serviceWorkers: 'block' });
  open.push(context);
  const page = await context.newPage();
  page.apiRequests = 0;
  page.logs = [];
  page.on('console', (m) => page.logs.push(m.text()));
  await page.route('https://**', (route) => route.abort());
  await page.route('https://www.youtube.com/iframe_api', (route) => {
    page.apiRequests++;
    if (o.apiFails && page.apiRequests <= o.apiFails) return route.abort();
    // Like YouTube's real loader: a small first script that only loads once per YT object.
    const lost = o.widgetLost && page.apiRequests === 1;
    const loader = `if (!window.YT || !window.YT.loading) { window.YT = { loading: 1 }; ${lost ? '' : YT_STUB} }`;
    return route.fulfill({ contentType: 'text/javascript', body: loader });
  });
  if (o.clock) await page.clock.install();
  await page.addInitScript({ path: FAKE });
  if (o.app) {
    await page.addInitScript(() => {
      window.__bridge = [];
      window.MyMTVHost = {
        media: (t, a, p) => __bridge.push(['media', t, a, p]),
        ready: () => __bridge.push(['ready']),
        watchMotion: (on) => __bridge.push(['watch', on]),
      };
      window.MyMTVHost.kind = () => window.__kind || 'car';
    });
  }
  if (o.init) await page.addInitScript(o.init);
  await page.goto(base);
  await page.waitForFunction(() => __mymtvTestCore.events.length > 0);
  return page;
}

const events = (page) => page.evaluate(() => __mymtvTestCore.events);
const sent = (page, prefix) => events(page).then((l) => l.filter((e) => e.startsWith(prefix)));
const saw = (page, event) => page.waitForFunction((e) => __mymtvTestCore.events.includes(e), event, { timeout: 5000 });
// Run commands through the host as if the core had produced them.
async function commands(page, text) {
  await page.evaluate((t) => {
    const fake = __mymtvTestCore, previous = fake.respond;
    fake.respond = (e) => { if (e === 'media\tplay') { fake.respond = previous; return t; } return previous(e); };
    window.mymtvMedia('play');
  }, text);
}
// Load a video and wait until the stubbed player has been told to play it.
async function load(page, id = 'abcdefghijk') {
  const before = await page.evaluate(() => (window.__yt ? __yt.calls.length : 0));
  await commands(page, `load\t${id}\t0`);
  await page.waitForFunction((n) => window.__yt && __yt.calls.length > n, before);
}

describe('source', () => {
  it('parses as ES2019 and avoids APIs newer than Chromium 74', () => {
    const { Linter } = require('eslint');
    for (const file of ['app.js', 'sw.js']) {
      const code = fs.readFileSync(path.join(WEB, file), 'utf8');
      const problems = new Linter().verify(code, { languageOptions: { ecmaVersion: 2019, sourceType: 'script' } });
      assert.deepStrictEqual(problems, [], file);
      assert.doesNotMatch(code, /allSettled\(|replaceAll\(|replaceChildren|AbortSignal\.timeout|\.at\(\d|\?\.[a-zA-Z_[(]| \?\? /, file);
    }
  });

  it('the i64 shim keeps the handle inside wasm (no BigInt needed by the host)', async () => {
    const bytes = new Uint8Array(JSON.parse(/var SHIM = new Uint8Array\((\[[\d,]+\])\)/.exec(APP)[1]));
    const seen = [];
    const imports = {
      o: () => -5n,
      k: (h, p, n) => { seen.push(h); return p + n; },
      s: (h, p, n) => { seen.push(h); return p * n; },
      t: (h, p, n) => { seen.push(h); return p - n; },
    };
    const { instance } = await WebAssembly.instantiate(bytes, { c: imports });
    const s = instance.exports;
    assert.deepStrictEqual([s.open(1, 2), s.catalog(3, 4), s.send(3, 4), s.take(9, 4)], [1, 7, 12, 5]);
    assert.deepStrictEqual(seen, [-5n, -5n, -5n]);
  });
});

for (const viewport of [{ width: 1920, height: 1080 }, { width: 1080, height: 1920 }]) {
  describe(`page at ${viewport.width}x${viewport.height}`, () => {
    it('shows the start screen without JavaScript', async () => {
      const context = await browser.newContext({ viewport, javaScriptEnabled: false });
      open.push(context);
      const page = await context.newPage();
      await page.goto(base);
      assert.ok(await page.locator('#boot h1').isVisible());
    });

    it('boots, and a tap on the picture reaches the app', async () => {
      const page = await boot({ viewport });
      await commands(page, 'html\tboot\t\ntext\tboot\t\ncls\tboot\tgone\t1');
      await page.evaluate(() => { document.getElementById('boot').hidden = true; document.getElementById('player').style.height = '300px'; });
      await page.mouse.click(100, 100);
      await saw(page, 'act\tstage\t');
    });
  });
}

describe('boot', () => {
  it('passes cfg, the gzip bytes and the saved settings; boot is always first', async () => {
    const page = await boot({
      init: () => {
        localStorage.setItem('mymtv.favs', 'a\nb\tc\\d');
        localStorage.setItem('gendrive.token', 'no');
        window.addEventListener('DOMContentLoaded', () => window.mymtvMotion(true));
      },
    });
    const list = await events(page);
    assert.deepStrictEqual(list, ['boot\tfavs=a\\nb\\tc\\\\d', 'motion\t1']);
    assert.match(await page.evaluate(() => __mymtvTestCore.cfg), /^\d\d-\d\d\t\d{4}\t\d+\tweb$/);
    assert.deepStrictEqual(await page.evaluate(() => __mymtvTestCore.catalog.slice(0, 2)), [0x1f, 0x8b]);
    assert.strictEqual(page.apiRequests, 0, 'YouTube is not loaded before power or load');
  });

  it('survives wasm memory growth', async () => {
    const page = await boot();
    await page.evaluate(() => { __mymtvTestCore.growEveryAlloc = true; });
    await commands(page, 'text\ttoast\t' + 'x'.repeat(200000));
    assert.strictEqual(await page.evaluate(() => document.getElementById('toast').textContent.length), 200000);
  });

  it('loads real wasm despite a wrong MIME type, and says why it cannot start', async () => {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    open.push(context);
    const page = await context.newPage();
    const logs = [];
    page.on('console', (m) => logs.push(m.text()));
    await page.goto(base);
    await page.locator('#fatal').waitFor();
    assert.match(await page.locator('#fatal p').textContent(), /could not start.*Chrome\/\d+/);
    assert.ok(logs.some((l) => l.includes('missing export')), logs.join('\n')); // compiled under the CSP
  });

  it('refuses a catalogue the core rejects', async () => {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    open.push(context);
    const page = await context.newPage();
    await page.addInitScript({ path: FAKE });
    await page.addInitScript(() => { __mymtvTestCore.catalogResult = 0; });
    await page.goto(base);
    await page.locator('#fatal').waitFor();
    assert.deepStrictEqual(await events(page), []);
  });
});

describe('commands', () => {
  it('unescapes fields after splitting and ignores unknown commands', async () => {
    const page = await boot();
    await commands(page, [
      'text\ttoast\ta\\\\nb\\nc\\td',
      'html\tosd\t<b data-x="\\\\">hi</b>\\n<i style="animation-delay:120ms">w</i>',
      'bogus\tx', 'constructor\tx', 'text\tnothing-here\tx',
      'cls\tbody\tis-tv\t1', 'cls\tbody\tis-paused\t1', 'cls\tbody\tis-paused\t0',
      'var\t--accent\tred', 'save\tlyrics\tunder', 'html\tguide\t<div style="height:5000px"></div><p id="deep">d</p><div style="height:5000px"></div>',
    ].join('\n'));
    const got = await page.evaluate(() => ({
      toast: toast.textContent, b: osd.querySelector('b').getAttribute('data-x'), delay: osd.querySelector('i').style.animationDelay,
      cls: document.body.className, accent: document.documentElement.style.getPropertyValue('--accent'), saved: localStorage.getItem('mymtv.lyrics'),
    }));
    assert.deepStrictEqual(got, { toast: 'a\\nb\nc\td', b: '\\', delay: '120ms', cls: 'is-tv', accent: 'red', saved: 'under' });
    assert.ok(page.logs.some((l) => l.includes('unknown command bogus')));
    await page.evaluate(() => { guide.style.cssText = 'height:200px;overflow:auto'; });
    await commands(page, 'scroll\tguide\tinto:deep');
    assert.ok(await page.evaluate(() => guide.scrollTop > 4000 && window.scrollY === 0));
    await commands(page, 'scroll\tguide\ttop');
    assert.strictEqual(await page.evaluate(() => guide.scrollTop), 0);
  });

  it('finishes one event\'s commands before the next, even when raised synchronously', async () => {
    const page = await boot();
    await load(page);
    await page.evaluate(() => {
      __yt.sync = true;
      __mymtvTestCore.respond = (e) => (e === 'act\tnext\t' ? 'load\tzzzzzzzzzzz\t0\ntext\ttoast\tfirst' : e === 'state\tplaying' ? 'text\ttoast\tsecond' : '');
      window.depth = 0;
      const real = __mymtvTestCore.mm_send;
      __mymtvTestCore.mm_send = function (h, p, n) { const len = real(h, p, n); window.depth = Math.max(window.depth, document.getElementById('toast').textContent === 'first' ? 1 : 0); return len; };
      document.body.insertAdjacentHTML('beforeend', '<button id="n" data-act="next">n</button>');
      document.getElementById('n').click();
    });
    assert.strictEqual(await page.evaluate(() => toast.textContent), 'second');
    assert.strictEqual(await page.evaluate(() => window.depth), 1, 'state was sent after the first batch was applied');
  });

  it('keeps focus on the same control and the cursor in the search box', async () => {
    const page = await boot();
    const html = 'html\tguide\t<input id="q" value=""><button data-act="play" data-arg="1">a</button><button data-act="play" data-arg="2">b</button>';
    await commands(page, html);
    await page.focus('#guide [data-arg="2"]');
    await commands(page, html);
    assert.strictEqual(await page.evaluate(() => document.activeElement.getAttribute('data-arg')), '2');
    await page.locator('#q').pressSequentially('abba');
    await page.evaluate(() => q.setSelectionRange(2, 2));
    await commands(page, html);
    await page.keyboard.type('X');
    assert.deepStrictEqual(await page.evaluate(() => [document.activeElement.id, q.value]), ['q', 'abXba']);
    await saw(page, 'search\tabXba');
  });

  it('debounces search, and typing is never a shortcut', async () => {
    const page = await boot({ clock: true });
    await commands(page, 'html\tguide\t<form><input id="q"></form>');
    await page.locator('#q').pressSequentially('gkl f');
    await page.clock.runFor(200);
    assert.deepStrictEqual((await events(page)).filter((e) => !/^(boot|media)/.test(e)), ['search\tgkl f']);
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    assert.deepStrictEqual((await events(page)).slice(-2), ['search\tgkl f', 'act\tback\t']);
  });

  it('maps keys, and Enter/Space act once', async () => {
    const page = await boot();
    await commands(page, 'html\tguide\t<div tabindex="0" data-act="channel" data-arg="x">c</div><button data-act="fav">f</button>');
    await page.evaluate(() => { document.getElementById('boot').hidden = true; });
    const from = (await events(page)).length;
    for (const key of ['k', 'Space', 'ArrowLeft', 'ArrowRight', 'g', 'Escape', 'l', 'Control+l']) await page.keyboard.press(key);
    await page.focus('[data-act="channel"]');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    await page.focus('[data-act="fav"]');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    assert.deepStrictEqual((await events(page)).slice(from), ['toggle', 'toggle', 'prev', 'next', 'guide', 'back', 'lyricscycle']
      .map((a) => `act\t${a}\t`).concat(['act\tchannel\tx', 'act\tchannel\tx', 'act\tfav\t', 'act\tfav\t']));
  });
});

describe('fetch', () => {
  it('only reaches lrclib.net, identifies itself and returns the whole body', async () => {
    const page = await boot();
    const seen = [];
    await page.route('https://lrclib.net/**', (route) => {
      if (route.request().method() === 'GET') seen.push(route.request().headers()['lrclib-client']);
      route.fulfill({ status: 404, body: 'a\tb\nc', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    });
    await commands(page, 'fetch\t1\thttps://lrclib.net/api/get?x=1\nfetch\t2\thttps://lrclib.net.evil.example/\nfetch\t3\thttp://lrclib.net/\nfetch\t4\tnonsense');
    await saw(page, 'fetched\t1\t404\ta\tb\nc');
    for (const id of [2, 3, 4]) await saw(page, `fetched\t${id}\t0\t`);
    assert.deepStrictEqual(seen, ['MyMTV (https://genestjanramirez.com/mymtv/)']);
  });

  it('gives up after 10 seconds', async () => {
    const page = await boot({ clock: true });
    await page.route('https://lrclib.net/**', () => {});
    await commands(page, 'fetch\t9\thttps://lrclib.net/api/search');
    await page.clock.runFor(9000);
    assert.deepStrictEqual(await sent(page, 'fetched'), []);
    await page.clock.runFor(1100);
    await saw(page, 'fetched\t9\t0\t');
  });
});

describe('youtube', () => {
  it('loads the API on power and creates the player on the first load', async () => {
    const page = await boot();
    await commands(page, 'html\tboot\t<button data-act="power">Turn on the TV</button>');
    await page.click('[data-act="power"]');
    await page.waitForFunction(() => window.__yt);
    assert.strictEqual(await page.evaluate(() => !!__yt.opts), false);
    await load(page);
    const got = await page.evaluate(() => ({ host: __yt.opts.host, vars: __yt.opts.playerVars, call: __yt.calls[0], origin: location.origin }));
    assert.strictEqual(got.host, 'https://www.youtube.com');
    assert.deepStrictEqual(got.vars, { autoplay: 1, controls: 0, rel: 0, playsinline: 1, iv_load_policy: 3, fs: 0, disablekb: 1, origin: got.origin });
    assert.deepStrictEqual(got.call, ['loadVideoById', { videoId: 'abcdefghijk', startSeconds: 0 }]);
    assert.strictEqual(page.apiRequests, 1);
  });

  it('loads the API on a load without any tap', async () => {
    const page = await boot({ app: true });
    await load(page);
    assert.strictEqual(page.apiRequests, 1);
  });

  it('reports states, time while playing, and errors', async () => {
    const page = await boot({ clock: true });
    await load(page);
    await page.evaluate(() => __yt.emit(1));
    await page.clock.runFor(450);
    assert.ok((await sent(page, 'time\t1500\t200000')).length >= 2);
    await page.evaluate(() => __yt.emit(2));
    const count = (await sent(page, 'time')).length;
    await page.clock.runFor(13000);
    assert.strictEqual((await sent(page, 'time')).length, count);
    assert.deepStrictEqual(await sent(page, 'state'), ['state\tplaying', 'state\tpaused']);
    assert.deepStrictEqual(await sent(page, 'yterror'), []);
    await load(page);
    await page.evaluate(() => __yt.error(150));
    await page.clock.runFor(13000);
    assert.deepStrictEqual(await sent(page, 'yterror'), ['yterror\t150']);
    assert.deepStrictEqual(await sent(page, 'blocked'), []);
  });

  it('switches YouTube captions off only while our own lyrics show', async () => {
    const page = await boot({ app: true });
    const drops = () => page.evaluate(() => __yt.calls.filter((c) => c[0] === 'unloadModule' && c[1] === 'captions').length);
    await commands(page, 'load\tabcdefghijk\t0');
    await page.waitForFunction(() => window.__yt && __yt.calls.some((c) => c[0] === 'loadVideoById'));
    await page.evaluate(() => { __yt.emit(1); __yt.opts.events.onApiChange({}); });
    assert.strictEqual(await drops(), 0);
    await commands(page, 'captions\t0');
    assert.strictEqual(await drops(), 1);
    await page.evaluate(() => __yt.opts.events.onApiChange({})); // the module arrived late
    assert.strictEqual(await drops(), 2);
    await commands(page, 'load\tabcdefghijl\t0'); // the next video starts with its captions allowed again
    await page.evaluate(() => { __yt.emit(1); __yt.opts.events.onApiChange({}); });
    assert.strictEqual(await drops(), 2);
  });

  it('says blocked after 4 s stuck unstarted, in the browser', async () => {
    const page = await boot({ clock: true });
    await load(page);
    await page.evaluate(() => __yt.emit(-1));
    await page.clock.runFor(4100);
    await page.clock.runFor(10000);
    assert.deepStrictEqual(await sent(page, 'blocked'), ['blocked']);
    assert.deepStrictEqual(await sent(page, 'yterror'), []);
  });

  it('says yterror 0 after 12 s of nothing; never blocked in the app', async () => {
    for (const app of [false, true]) {
      const page = await boot({ clock: true, app });
      await load(page);
      if (app) await page.evaluate(() => __yt.emit(-1));
      await page.clock.runFor(11000);
      assert.deepStrictEqual(await sent(page, 'yterror'), []);
      await page.clock.runFor(1500);
      assert.deepStrictEqual(await sent(page, 'yterror'), ['yterror\t0']);
      assert.deepStrictEqual(await sent(page, 'blocked'), []);
    }
  });

  it('replaces a player that never became ready', async () => {
    const page = await boot({ clock: true });
    await commands(page, 'html\tboot\t<button data-act="power">on</button>');
    await page.click('[data-act="power"]');
    await page.waitForFunction(() => window.__yt);
    await page.evaluate(() => { __yt.silent = true; });
    await commands(page, 'load\taaaaaaaaaaa\t0');
    await page.clock.runFor(5000);
    await commands(page, 'load\tbbbbbbbbbbb\t0'); // while still starting
    await page.clock.runFor(12100);
    assert.deepStrictEqual(await sent(page, 'yterror'), ['yterror\t0']);
    assert.deepStrictEqual(await page.evaluate(() => [...stage.children].map((n) => n.id)), ['player', 'shield']);
    await page.evaluate(() => { __yt.silent = false; });
    await load(page, 'ccccccccccc');
    assert.deepStrictEqual(await page.evaluate(() => [__yt.created, __yt.calls.map((c) => c[1].videoId)]), [2, ['ccccccccccc']]);
  });

  it('a late "unstarted" in the browser is blocked, not a dead video', async () => {
    const page = await boot({ clock: true });
    await load(page);
    await page.clock.runFor(5000);
    await page.evaluate(() => __yt.emit(-1));
    await page.clock.runFor(7500);
    assert.deepStrictEqual(await sent(page, 'blocked'), ['blocked']);
    assert.deepStrictEqual(await sent(page, 'yterror'), []);
  });

  it('retries when only the second API script was lost', async () => {
    const page = await boot({ clock: true, widgetLost: true });
    await commands(page, 'load\taaaaaaaaaaa\t0');
    await page.waitForFunction(() => window.YT);
    await page.clock.runFor(20100);
    await saw(page, 'yterror\t-1');
    await load(page, 'bbbbbbbbbbb');
    assert.strictEqual(page.apiRequests, 2);
  });

  it('a pause before playback starts is not an error', async () => {
    const page = await boot({ clock: true });
    await load(page);
    await commands(page, 'pause\nseek\t30');
    await page.clock.runFor(13000);
    assert.deepStrictEqual(await sent(page, 'yterror'), []);
    assert.deepStrictEqual(await page.evaluate(() => __yt.calls.slice(1)), [['pauseVideo', undefined], ['seekTo', 30]]);
  });

  it('reports a missing API and retries on the next load', async () => {
    const page = await boot({ apiFails: 1 });
    await commands(page, 'load\tabcdefghijk\t0');
    await saw(page, 'yterror\t-1');
    await load(page, 'bbbbbbbbbbb');
    assert.strictEqual(await page.evaluate(() => __yt.calls[0][1].videoId), 'bbbbbbbbbbb');
  });
});

describe('android and platform', () => {
  it('talks to the bridge', async () => {
    const page = await boot({ app: true });
    assert.match(await page.evaluate(() => __mymtvTestCore.cfg), /\tcar$/);
    await page.evaluate(() => { window.opened = 0; window.open = () => { window.opened++; }; });
    await commands(page, 'media\tSong\\tA\tArtist\t1\nwatch\t1\nwatch\t0\nopen\thttps://example.com/');
    assert.deepStrictEqual(await page.evaluate(() => __bridge), [['ready'], ['media', 'Song\tA', 'Artist', true], ['watch', true], ['watch', false]]);
    assert.strictEqual(await page.evaluate(() => window.opened), 0);
    await load(page);
    await page.evaluate(() => { window.mymtvMotion(true); window.mymtvMotion(false); window.mymtvMedia('next'); });
    assert.deepStrictEqual((await events(page)).slice(-3), ['motion\t1', 'motion\t0', 'media\tnext']);
    assert.deepStrictEqual(await page.evaluate(() => [__yt.calls.length, document.body.className]), [1, ''], 'motion alone changes nothing');
  });

  it('tells the core what kind of device it is on', async () => {
    for (const [init, want] of [[() => { window.__kind = 'phone'; }, 'phone'], [() => { window.__kind = 'fridge'; }, 'phone'], [() => { delete window.MyMTVHost.kind; }, 'phone']]) {
      const page = await boot({ app: true, init });
      assert.strictEqual((await page.evaluate(() => __mymtvTestCore.cfg)).split('\t')[3], want);
    }
  });

  it('forwards picture-in-picture', async () => {
    const page = await boot({ app: true });
    await page.evaluate(() => { window.mymtvPip(true); window.mymtvPip(false); });
    assert.deepStrictEqual(await sent(page, 'pip'), ['pip\t1', 'pip\t0']);
  });

  it('is usable with a D-pad', async () => {
    const page = await boot({ app: true });
    const acts = async () => (await events(page)).filter((e) => e.startsWith('act\t')).map((e) => e.slice(4));
    const focused = () => page.evaluate(() => document.activeElement.id);
    await page.evaluate(() => { document.getElementById('boot').innerHTML = ''; document.getElementById('boot').hidden = true; });
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter']) await page.keyboard.press(key);
    assert.deepStrictEqual(await acts(), ['prev\t', 'next\t', 'stage\t', 'stage\t', 'stage\t']);
    await page.evaluate(() => {
      const at = (id, x, y) => `<button id="${id}" data-act="${id}" style="position:absolute;left:${x}px;top:${y}px;width:100px;height:50px">${id}</button>`;
      document.getElementById('guide').innerHTML = at('a', 0, 0) + at('b', 200, 0) + at('c', 0, 100) + '<input id="q" style="position:absolute;top:200px">' +
        at('hidden', 100, 0).replace('style="', 'style="visibility:hidden;') + at('far', 0, 3000);
      document.body.className = 'is-guide';
    });
    const from = (await acts()).length;
    const walk = [['ArrowDown', 'a'], ['ArrowRight', 'b'], ['ArrowLeft', 'a'], ['ArrowDown', 'c'], ['ArrowDown', 'q'], ['ArrowDown', 'far'], ['ArrowUp', 'q'], ['ArrowUp', 'c']];
    for (const [key, id] of walk) { await page.keyboard.press(key); assert.strictEqual(await focused(), id, `${key} to ${id}`); }
    await page.keyboard.press('Enter');
    const after = (await acts()).slice(from);
    assert.strictEqual(after.pop(), 'c\t');
    assert.deepStrictEqual(after, walk.map(() => 'wake\t'), 'every move keeps the buttons on screen');
  });

  it('mymtvBack only takes the key when there is something to close', async () => {
    const page = await boot({ app: true });
    assert.strictEqual(await page.evaluate(() => window.mymtvBack()), false);
    for (const name of ['is-guide', 'is-controls', 'is-driving']) {
      await page.evaluate((n) => { document.body.className = n; }, name);
      assert.strictEqual(await page.evaluate(() => window.mymtvBack()), true);
    }
    assert.strictEqual((await sent(page, 'act\tback\t')).length, 3);
  });

  it('opens links safely on the web and reports the network', async () => {
    const page = await boot();
    await page.evaluate(() => { window.open = (...a) => { window.opened = a; }; });
    await commands(page, 'open\thttps://example.com/\nwatch\t1\nmedia\tT\tA\t1\nopen\tjavascript:alert(1)');
    assert.deepStrictEqual(await page.evaluate(() => window.opened), ['https://example.com/', '_blank', 'noopener']);
    assert.strictEqual(await page.evaluate(() => navigator.mediaSession.metadata.title), 'T');
    await page.context().setOffline(true);
    await page.context().setOffline(false);
    await saw(page, 'online\t0');
    await saw(page, 'online\t1');
  });

  it('a trap shows a message with Reload and the core is left alone', async () => {
    const page = await boot();
    await page.evaluate(() => { __mymtvTestCore.respond = () => { throw new WebAssembly.RuntimeError('unreachable'); }; window.mymtvMedia('next'); });
    await page.locator('#fatal').waitFor();
    const count = (await events(page)).length;
    await page.evaluate(() => window.mymtvMedia('next'));
    await page.keyboard.press('k');
    assert.strictEqual((await events(page)).length, count);
    await Promise.all([page.waitForEvent('load'), page.click('#fatal button')]);
  });
});

describe('service worker', () => {
  it('starts offline the second time, and leaves other apps alone', async () => {
    const context = await browser.newContext();
    open.push(context);
    await context.addInitScript({ path: FAKE });
    const page = await context.newPage();
    // Seed a foreign cache and an old MyMTV one from a page outside the worker's folder.
    await page.goto(base.replace(BASE_PATH, '/other/'));
    await page.evaluate(async () => {
      await (await caches.open('gendrive-v1')).put('/mymtv/watch/app.js', new Response('throw new Error("foreign")'));
      await caches.open('mymtv-v0');
    });
    await page.goto(base);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    const keys = () => page.evaluate(async () => (await caches.keys()).sort());
    await page.waitForFunction(async () => !(await caches.keys()).includes('mymtv-v0'));
    assert.deepStrictEqual(await keys(), ['gendrive-v1', 'mymtv-v1']);

    await page.evaluate(() => fetch('/other/thing'));
    down = true;
    await page.reload();
    await page.waitForFunction(() => __mymtvTestCore.events.length > 0);
    assert.strictEqual(await page.evaluate(() => fetch('mymtv.wasm').then((r) => r.status)), 200);
    const cached = await page.evaluate(async () => (await (await caches.open('mymtv-v1')).keys()).map((r) => new URL(r.url).pathname));
    assert.ok(cached.every((p) => p.startsWith('/mymtv/watch/')), cached.join());

    // Stale-while-revalidate: the old catalogue now, the new one next time.
    down = false;
    catalogText = 'MYMTV1 two';
    const read = () => page.evaluate(() => fetch('catalog.gz').then((r) => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text()));
    assert.strictEqual(await read(), 'MYMTV1 one');
    await page.waitForTimeout(300);
    assert.strictEqual(await read(), 'MYMTV1 two');
  });
});
