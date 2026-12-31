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
      p[name] = function (a) { __yt.calls.push([name, a]); if (a && a.videoId && !__yt.stale) __yt.videoId = a.videoId; if (__yt.sync && name === 'loadVideoById') __yt.emit(1); };
    });
    p.getCurrentTime = function () { return 1.5; };
    p.getVideoUrl = function () { return 'https://www.youtube.com/watch?t=1' + (__yt.videoId ? '&v=' + __yt.videoId : ''); };
    __yt.autoplayBlocked = function () { opts.events.onAutoplayBlocked({ target: p }); };
    p.getDuration = function () { return 200; };
    if (!__yt.silent) setTimeout(function () { opts.events.onReady({ target: p }); }, 0);
  } };
  window.onYouTubeIframeAPIReady();
`;

// Stands in for import.js, so the host is tested by itself: it notes what it is asked.
const IMPORT_STUB = `
  window.MyMTVImport = function (send, bridge) {
    var calls = []; window.__imp = { calls: calls, bridge: !!bridge };
    function note(name) { return function () { calls.push([name].concat([].slice.call(arguments))); }; }
    return {
      commands: { ytfind: note('ytfind'), ytinfo: note('ytinfo'), goto: note('goto') },
      setKey: note('setKey'), delKey: note('delKey'),
      share: function (text) { calls.push(['share', text]); send('share\\t' + text); },
      readFile: function (file) { calls.push(['readFile', file.name, file.size]); return Promise.resolve(file.name !== 'bad.bin'); },
      boot: function () { calls.push(['boot']); if (window.__impKeys) send('keys\\t0'); }
    };
  };
`;

let server, base, browser, down = false, catalogText = 'MYMTV1 one';
const override = {}; // served name -> body, a status code or 'cut': a new deploy, or a broken one

function png(width) {
  const chunk = (type, body) => {
    const out = Buffer.alloc(12 + body.length);
    out.writeUInt32BE(body.length, 0); out.write(type, 4); body.copy(out, 8);
    out.writeUInt32BE(zlib.crc32(out.subarray(4, 8 + body.length)), 8 + body.length);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0); head.writeUInt32BE(90, 4); head[8] = 8;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head),
    chunk('IDAT', zlib.deflateSync(Buffer.alloc((width + 1) * 90))), chunk('IEND', Buffer.alloc(0))]);
}
const open = [];

before(async () => {
  server = http.createServer((req, res) => {
    if (down) return req.socket.destroy();
    const url = new URL(req.url, 'http://x');
    if (!url.pathname.startsWith(BASE_PATH)) { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('another app'); }
    const name = url.pathname.slice(BASE_PATH.length) || 'index.html';
    let body, type = TYPES[path.extname(name)] || 'application/octet-stream';
    if (typeof override[name] === 'number') { res.writeHead(override[name]); return res.end(); }
    if (override[name] === 'cut') { res.writeHead(200, { 'content-length': 1000 }); res.write('half'); return setTimeout(() => res.destroy(), 20); }
    if (override[name] !== undefined) body = override[name];
    else if (name === 'catalog.gz') { body = zlib.gzipSync(catalogText); type = 'application/gzip'; }
    else if (name === 'mymtv.wasm') { body = EMPTY_WASM; type = 'text/plain'; } // wrong MIME on purpose
    else if (name === 'style.css') body = ''; // the host must not depend on the stylesheet
    else if (name === 'import.js') body = IMPORT_STUB;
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
  const context = await browser.newContext({ viewport: o.viewport || { width: 1920, height: 1080 }, serviceWorkers: 'block', hasTouch: !!o.touch });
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
  if (o.css) await page.route('**/style.css', (route) => route.fulfill({ contentType: 'text/css', body: fs.readFileSync(path.join(WEB, 'style.css')) }));
  if (o.realImport) await page.route('**/import.js', (route) => route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(WEB, 'import.js')) }));
  if (o.noImport) await page.route('**/import.js', (route) => route.fulfill({ status: 404, body: '' }));
  if (o.clock) await page.clock.install(o.clock === true ? {} : { time: o.clock });
  await page.addInitScript({ path: FAKE });
  if (o.app) {
    await page.addInitScript(() => {
      window.__bridge = [];
      window.MyMTVHost = {
        alive: () => __bridge.push(['alive', document.getElementById('boot-msg').textContent.slice(0, 10)]),
        media: (t, a, p) => __bridge.push(['media', t, a, p]),
        ready: () => __bridge.push(['ready']),
        watchMotion: (on) => __bridge.push(['watch', on]),
      };
      window.MyMTVHost.kind = () => window.__kind || 'car';
    });
  }
  if (o.init) await page.addInitScript(o.init);
  await page.goto(base + (o.query || ''));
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
      assert.doesNotMatch(code, /allSettled\(|replaceAll\(|replaceChildren|AbortSignal\.timeout|\.at\(\d|\?\.[a-zA-Z_[(]| \?\? |\.any\(|WeakRef|matchAll\(|queueMicrotask|globalThis/, file);
    }
  });

  it('the offline list has every font in the folder, and only files that exist', () => {
    const sw = fs.readFileSync(path.join(WEB, 'sw.js'), 'utf8');
    const listed = sw.match(/fonts\/[\w-]+\.woff2/g).sort();
    const there = fs.readdirSync(path.join(WEB, 'fonts')).filter((f) => f.endsWith('.woff2')).map((f) => 'fonts/' + f).sort();
    assert.deepStrictEqual(listed, there);
    for (const name of ['logo.webp', 'logo-small.webp', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png']) {
      assert.ok(sw.includes(`'${name}'`) && fs.existsSync(path.join(WEB, name)), name);
    }
    const manifest = JSON.parse(fs.readFileSync(path.join(WEB, 'manifest.webmanifest'), 'utf8'));
    assert.deepStrictEqual(manifest.icons.map((i) => i.src), ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png']);
    assert.deepStrictEqual([manifest.theme_color, manifest.background_color], ['#0b0b12', '#0b0b12']);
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
        localStorage.setItem('another.token', 'no');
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

  it('sends a form with its text once, and keeps half-typed names over a redraw', async () => {
    const page = await boot();
    const html = 'html\tguide\t<form data-act="plnew"><input type="text"><button>Make</button></form>' +
      '<form data-act="plrename" data-arg="3"><input type="text" value="Old"><button id="save">Save</button></form>';
    const acts = async () => (await events(page)).filter((e) => e.startsWith('act\tpl'));
    await commands(page, html);
    await page.click('[data-act="plnew"] input');
    await page.click('[data-act="plnew"] button');
    assert.deepStrictEqual(await acts(), []); // tapping into it, or an empty name, sends nothing
    await page.locator('[data-act="plnew"] input').pressSequentially('Road');
    await commands(page, html);
    await page.keyboard.type(' trip');
    await page.keyboard.press('Enter');
    assert.deepStrictEqual(await acts(), ['act\tplnew\tRoad trip']);
    await commands(page, html);
    assert.strictEqual(await page.locator('[data-act="plnew"] input').inputValue(), '');
    await page.fill('[data-act="plrename"] input', 'New');
    await page.click('#save');
    assert.deepStrictEqual((await acts()).slice(1), ['act\tplrename\t3\tNew']);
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

  it('asks SponsorBlock with no cookies, referrer or name, and the page policy allows it', async () => {
    const page = await boot();
    const seen = [];
    await page.context().addCookies([{ name: 'a', value: 'b', domain: 'sponsor.ajay.app', path: '/', secure: true, sameSite: 'None' }]);
    await page.route('https://sponsor.ajay.app/**', (route) => {
      seen.push(route.request().headers());
      route.fulfill({ status: 200, body: '[]', headers: { 'access-control-allow-origin': '*' } });
    });
    await commands(page, 'fetch\ts1\thttps://sponsor.ajay.app/api/skipSegments/abcd\nfetch\ts2\thttps://sponsor.ajay.app.evil.example/');
    await saw(page, 'fetched\ts1\t200\t[]');
    await saw(page, 'fetched\ts2\t0\t');
    assert.strictEqual(seen.length, 1);
    for (const h of ['cookie', 'referer', 'lrclib-client']) assert.strictEqual(seen[0][h], undefined, h);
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

  it('says blocked at once when YouTube reports it, and not during a long advert', async () => {
    const page = await boot({ clock: true });
    await load(page);
    await page.evaluate(() => __yt.emit(-1));
    await page.clock.runFor(20000);
    assert.deepStrictEqual(await sent(page, 'blocked'), []);
    await page.evaluate(() => __yt.autoplayBlocked());
    await page.clock.runFor(10000);
    assert.deepStrictEqual(await sent(page, 'blocked'), ['blocked']);
    assert.deepStrictEqual(await sent(page, 'yterror'), []);
  });

  it('after 25 s: still unstarted is blocked in a browser, a dead video otherwise', async () => {
    for (const [app, unstarted, want] of [[false, true, ['blocked']], [false, false, ['yterror\t0']], [true, true, ['yterror\t0']]]) {
      const page = await boot({ clock: true, app });
      await load(page);
      if (unstarted) await page.evaluate(() => __yt.emit(-1));
      const gave = async () => (await events(page)).filter((e) => /^(blocked|yterror)/.test(e));
      await page.clock.runFor(24000);
      assert.deepStrictEqual(await gave(), []);
      await page.clock.runFor(1500);
      assert.deepStrictEqual(await gave(), want);
    }
  });

  const loads = (page) => page.evaluate(() => __yt.calls.filter((c) => c[0] === 'loadVideoById').map((c) => c[1]));

  it('reloads a video stuck buffering once, then gives it up', async () => {
    const page = await boot({ clock: true });
    await load(page);
    await page.evaluate(() => { __yt.emit(1); __yt.emit(3); });
    await page.clock.runFor(19000);
    await page.evaluate(() => __yt.emit(1));
    await page.clock.runFor(30000);
    assert.strictEqual((await loads(page)).length, 1, 'recovered by itself');
    await page.evaluate(() => __yt.emit(3));
    await page.clock.runFor(20100);
    assert.deepStrictEqual((await loads(page))[1], { videoId: 'abcdefghijk', startSeconds: 1.5 });
    assert.deepStrictEqual(await sent(page, 'yterror'), []);
    await page.evaluate(() => { __yt.emit(-1); __yt.emit(3); });
    await page.clock.runFor(20100);
    assert.deepStrictEqual(await sent(page, 'yterror'), ['yterror\t0']);
    assert.strictEqual((await loads(page)).length, 2);
  });

  it('waits out buffering while offline, and a pause stops the count', async () => {
    const page = await boot({ clock: true });
    await load(page);
    await page.context().setOffline(true);
    await page.evaluate(() => __yt.emit(3));
    await page.clock.runFor(65000);
    assert.strictEqual((await loads(page)).length, 1);
    assert.deepStrictEqual(await sent(page, 'yterror'), []);
    await page.context().setOffline(false);
    await commands(page, 'pause');
    await page.clock.runFor(65000);
    assert.strictEqual((await loads(page)).length, 1);
  });

  it('drops late events of an earlier video', async () => {
    const page = await boot({ clock: true });
    await load(page, 'aaaaaaaaaaa');
    await page.evaluate(() => __yt.emit(1));
    await page.evaluate(() => { __yt.stale = true; }); // the player still names the old video
    await load(page, 'bbbbbbbbbbb');
    const before = (await events(page)).length;
    await page.evaluate(() => { __yt.emit(1); __yt.emit(0); __yt.error(150); __yt.autoplayBlocked(); });
    await page.clock.runFor(1000);
    assert.deepStrictEqual((await events(page)).slice(before), []);
    await page.evaluate(() => { __yt.videoId = 'bbbbbbbbbbb'; __yt.emit(1); });
    await page.clock.runFor(450);
    assert.strictEqual((await events(page))[before], 'state\tplaying');
    assert.ok((await events(page)).slice(before).some((e) => e.startsWith('time\t')));
  });

  it('when the player names no video, only ignores ends and errors right after a load', async () => {
    const page = await boot({ clock: true });
    await load(page);
    await page.evaluate(() => { __yt.videoId = ''; __yt.emit(0); __yt.error(150); __yt.emit(2); });
    assert.deepStrictEqual((await events(page)).slice(-1), ['state\tpaused']);
    assert.deepStrictEqual(await sent(page, 'yterror'), []);
    await page.clock.runFor(1100);
    await page.evaluate(() => { __yt.emit(0); __yt.error(150); });
    assert.deepStrictEqual((await events(page)).slice(-2), ['state\tended', 'yterror\t150']);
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
    await page.clock.runFor(25100);
    assert.deepStrictEqual(await sent(page, 'yterror'), ['yterror\t0']);
    assert.deepStrictEqual(await page.evaluate(() => [...stage.children].map((n) => n.id)), ['player', 'shield']);
    await page.evaluate(() => { __yt.silent = false; });
    await load(page, 'ccccccccccc');
    assert.deepStrictEqual(await page.evaluate(() => [__yt.created, __yt.calls.map((c) => c[1].videoId)]), [2, ['ccccccccccc']]);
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

  it('a hidden browser tab pauses, and only what it paused goes on again', async () => {
    const page = await boot({});
    const hide = (hidden) => page.evaluate((h) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    await hide(true); await hide(false);
    assert.deepStrictEqual(await sent(page, 'media'), []);
    await load(page);
    await hide(true);
    await saw(page, 'media\tpause');
    await hide(false);
    await saw(page, 'media\tplay');
    await commands(page, 'pause');
    const soFar = (await sent(page, 'media')).length;
    await hide(true); await hide(false);
    assert.strictEqual((await sent(page, 'media')).length, soFar);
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
    assert.deepStrictEqual(await page.evaluate(() => __bridge), [['alive', 'Loading...'], ['ready'], ['media', 'Song\tA', 'Artist', true], ['watch', true], ['watch', false]]);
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
    const back = (name) => page.evaluate((n) => { document.body.className = n; return window.mymtvBack(); }, name);
    assert.strictEqual(await back(''), false);
    for (const name of ['is-guide', 'is-controls', 'is-sheet', 'is-audio']) assert.strictEqual(await back(name), true, name);
    assert.strictEqual(await back('is-driving'), false);
    assert.strictEqual(await back('is-driving is-audio'), false, 'while driving, Back leaves the app');
    assert.strictEqual((await sent(page, 'act\tback\t')).length, 4);
  });

  it('keeps the D-pad inside the lyrics panel, and lets the cassette screen be walked', async () => {
    const page = await boot({ app: true });
    await page.evaluate(() => {
      document.getElementById('boot').hidden = true;
      document.getElementById('nav').innerHTML = '<button id="n1">n</button>';
      document.getElementById('cover').innerHTML = '<button id="c1">c</button>';
      document.getElementById('sheet').innerHTML = '<button id="s1">s</button><button id="s2">s</button>';
      document.body.className = 'is-sheet is-guide';
    });
    const press = async (key) => { await page.keyboard.press(key); return page.evaluate(() => document.activeElement.id); };
    assert.strictEqual(await press('ArrowDown'), 's1');
    assert.strictEqual(await press('ArrowRight'), 's2');
    assert.strictEqual(await press('ArrowRight'), 's2');
    await page.evaluate(() => { document.activeElement.blur(); document.body.className = 'is-audio'; });
    assert.strictEqual(await press('ArrowDown'), 'n1');
    assert.strictEqual(await press('ArrowDown'), 'c1');
  });

  it('shows the message instead of hanging without WebAssembly', async () => {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    open.push(context);
    const page = await context.newPage();
    await page.addInitScript(() => { delete window.WebAssembly; });
    await page.goto(base);
    await page.locator('#fatal').waitFor();
    assert.match(await page.locator('#fatal p').textContent(), /could not start/);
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

describe('screen helpers', () => {
  const PLAYER = 'html\tosd\t<span class="clock"></span><span class="t-now"></span><span class="t-dur"></span><input type="range" class="seek" min="0" max="1000" style="width:1000px">';
  const state = (page) => page.evaluate(() => ({
    value: document.querySelector('input.seek').value, now: document.querySelector('.t-now').textContent,
    length: document.querySelector('.t-dur').textContent, p: document.documentElement.style.getPropertyValue('--p'),
  }));

  it('empties a toast after 4 s, counted from the last message', async () => {
    const page = await boot({ clock: true });
    const toast = () => page.evaluate(() => document.getElementById('toast').textContent);
    await commands(page, 'html\ttoast\t<p>one</p>');
    await page.clock.runFor(3000);
    await commands(page, 'html\ttoast\t<p>two</p>');
    await page.clock.runFor(3000);
    assert.strictEqual(await toast(), 'two');
    await page.clock.runFor(1500);
    assert.strictEqual(await toast(), '');
  });

  it('keeps the clock right, also in markup that arrives later', async () => {
    const page = await boot({ clock: new Date('2026-12-31T09:05:58') });
    const clock = () => page.evaluate(() => [...document.querySelectorAll('.clock')].map((c) => c.textContent));
    await commands(page, PLAYER);
    assert.deepStrictEqual(await clock(), ['09:05']);
    await page.clock.runFor(3000);
    assert.deepStrictEqual(await clock(), ['09:06']);
    await commands(page, 'html\tnav\t<b class="clock"></b>');
    assert.deepStrictEqual(await clock(), ['09:06', '09:06']);
  });

  it('paints progress into the bar, the times and --p', async () => {
    const page = await boot();
    await commands(page, 'progress\t250\t0:45\t3:00');
    await commands(page, PLAYER);
    assert.deepStrictEqual(await state(page), { value: '250', now: '0:45', length: '3:00', p: '0.25' });
    await commands(page, 'progress\t500\t1:30\t3:00');
    assert.deepStrictEqual(await state(page), { value: '500', now: '1:30', length: '3:00', p: '0.5' });
  });

  it('leaves the bar and its region alone while the mouse holds it, then sends seekto', async () => {
    const page = await boot();
    await commands(page, PLAYER + '\nprogress\t100\t0:18\t3:00');
    const box = await page.locator('input.seek').boundingBox();
    await page.mouse.move(box.x + box.width * 0.1, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.8, box.y + box.height / 2, { steps: 4 });
    const dragged = await state(page);
    assert.ok(Number(dragged.value) > 700 && Math.abs(Number(dragged.p) - dragged.value / 1000) < 0.001, JSON.stringify(dragged));
    await commands(page, 'progress\t120\t0:21\t3:00\nhtml\tosd\t<i>old</i>\nhtml\tosd\t<i id="newest">new</i><input type="range" class="seek" min="0" max="1000">');
    assert.strictEqual((await state(page)).value, dragged.value);
    assert.strictEqual(await page.locator('#newest').count(), 0);
    await page.mouse.up();
    await page.locator('#newest').waitFor();
    assert.deepStrictEqual(await sent(page, 'act\tseekto'), ['act\tseekto\t' + dragged.value]);
    assert.strictEqual(await page.evaluate(() => document.querySelector('input.seek').value), dragged.value);
  });

  it('does the same for a finger', async () => {
    const page = await boot({ touch: true });
    await commands(page, PLAYER);
    const box = await page.locator('input.seek').boundingBox();
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at === undefined ? [] : [{ x: box.x + box.width * at, y: box.y + box.height / 2 }] });
    await touch('touchStart', 0.3);
    await touch('touchMove', 0.6);
    await touch('touchMove', 0.9);
    await commands(page, 'html\tosd\t<i id="newest">new</i>');
    assert.strictEqual(await page.locator('#newest').count(), 0);
    await touch('touchEnd');
    await page.locator('#newest').waitFor();
    const seeks = await sent(page, 'act\tseekto');
    assert.strictEqual(seeks.length, 1);
    assert.ok(Number(seeks[0].split('\t')[2]) > 800, seeks[0]);
  });

  it('moves a focused bar with left and right, and keeps the focus through a re-render', async () => {
    const page = await boot({ app: true });
    await page.evaluate(() => { document.getElementById('boot').hidden = true; });
    await commands(page, PLAYER + '\nprogress\t500\t1:30\t3:00\ncls\tbody\tis-controls\t1');
    await page.focus('input.seek');
    await page.keyboard.press('ArrowRight');
    await commands(page, PLAYER);
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    assert.deepStrictEqual(await sent(page, 'act\tseekto'), ['520', '500', '480'].map((v) => 'act\tseekto\t' + v));
    assert.deepStrictEqual(await sent(page, 'act\tprev'), []);
    assert.strictEqual((await sent(page, 'act\twake')).length, 3);
  });

  it('loads pictures near the screen, only from ytimg, and marks the missing ones', async () => {
    const page = await boot();
    const asked = [];
    await page.route('https://i.ytimg.com/**', (route) => {
      const url = route.request().url();
      asked.push(url.split('/vi/')[1].split('/')[0]);
      if (url.includes('broken')) return route.fulfill({ status: 500 });
      return route.fulfill({ contentType: 'image/png', body: png(url.includes('grey') ? 120 : 320) });
    });
    await page.evaluate(() => { guide.style.cssText = 'position:fixed;top:0;left:0;width:400px;height:300px;overflow:auto'; });
    const img = (id, url, top) => `<img id="${id}" data-src="${url}" style="position:absolute;top:${top}px;width:100px;height:90px">`;
    const vi = (name) => `https://i.ytimg.com/vi/${name}/mqdefault.jpg`;
    const html = 'html\tguide\t' + img('a', vi('good'), 0) + img('b', vi('grey'), 100) + img('c', vi('broken'), 200) +
      img('d', vi('near'), 500) + img('e', vi('far'), 3000) + img('f', 'https://evil.example/x.jpg', 0);
    await commands(page, html);
    const missing = () => page.evaluate(() => [...document.querySelectorAll('.is-missing')].map((i) => i.id).sort().join());
    await page.waitForFunction(() => document.querySelectorAll('.is-missing').length === 3 && document.getElementById('d').naturalWidth === 320);
    assert.strictEqual(await missing(), 'b,c,f');
    assert.deepStrictEqual(asked.slice().sort(), ['broken', 'good', 'grey', 'near']);
    await commands(page, html);
    await page.evaluate(() => { guide.scrollTop = 3000; });
    await page.waitForFunction(() => document.getElementById('e').naturalWidth === 320);
    assert.strictEqual(await missing(), 'b', 'the grey one is remembered; the failed one is asked again when near');
    assert.strictEqual(asked.filter((u) => u === 'grey').length, 1);
  });
});

const calls = (page) => page.evaluate(() => __imp.calls);
const hideBoot = (page) => page.evaluate(() => { document.getElementById('boot').hidden = true; });
// The fake core answers `act full` as the real one does.
const fullCore = (page) => page.evaluate(() => {
  let on = false;
  __mymtvTestCore.respond = (e) => {
    if (e === 'act\tfull\t') on = !on; else if (e.startsWith('full\t')) on = e === 'full\t1'; else return '';
    return `full\t${on ? 1 : 0}\ncls\tbody\tis-full\t${on ? 1 : 0}`;
  };
});

describe('full screen', () => {
  async function withButton(o) {
    const page = await boot(o);
    await hideBoot(page);
    await fullCore(page);
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', '<button id="f" data-act="full" style="position:fixed;z-index:50;left:0;top:0;width:60px;height:60px">f</button>');
      window.__turns = [];
      if (screen.orientation) {
        screen.orientation.lock = (how) => { __turns.push(how); return Promise.reject(new Error('not on a desktop')); };
        screen.orientation.unlock = () => __turns.push('unlock');
      }
    });
    return page;
  }

  it('a real tap is enough for the browser, and it asks for landscape', async () => {
    const page = await withButton();
    await page.mouse.click(30, 30);
    await page.waitForFunction(() => document.fullscreenElement === document.documentElement);
    await page.waitForFunction(() => __turns.includes('landscape'));
    assert.deepStrictEqual(await sent(page, 'full\t'), [], 'what was asked for is not news');
    await page.mouse.click(30, 30);
    await page.waitForFunction(() => !document.fullscreenElement);
    assert.deepStrictEqual(await page.evaluate(() => __turns), ['landscape', 'unlock']);
    assert.deepStrictEqual(await sent(page, 'full\t'), []);
    assert.ok(!page.logs.some((l) => /failed|desktop/.test(l)), page.logs.join('\n'));
  });

  it('tells the core when the browser leaves by itself, once', async () => {
    const page = await withButton();
    await page.mouse.click(30, 30);
    await page.waitForFunction(() => document.fullscreenElement);
    await page.evaluate(() => document.exitFullscreen()); // Escape, or a swipe from the edge
    await saw(page, 'full\t0');
    await page.waitForTimeout(200);
    assert.deepStrictEqual(await sent(page, 'full\t'), ['full\t0']);
  });

  it('F asks the core, as the button does', async () => {
    const page = await withButton();
    await page.keyboard.press('f');
    await page.waitForFunction(() => document.fullscreenElement);
    assert.deepStrictEqual(await sent(page, 'act\tfull'), ['act\tfull\t']);
  });

  it('uses the shell when it can, and nothing when the shell is old', async () => {
    for (const has of [true, false]) {
      const page = await withButton({ app: true, init: has ? () => { window.MyMTVHost.fullscreen = (on) => __bridge.push(['full', on]); } : () => {} });
      await page.mouse.click(30, 30);
      await page.mouse.click(30, 30);
      await page.waitForTimeout(100);
      const got = await page.evaluate(() => __bridge.filter((c) => c[0] === 'full'));
      assert.deepStrictEqual(got, has ? [['full', true], ['full', false]] : []);
      assert.strictEqual(await page.evaluate(() => !!document.fullscreenElement), false);
      await page.keyboard.press('f');
      assert.strictEqual((await sent(page, 'act\tfull')).length, 3);
      assert.ok(!page.logs.some((l) => l.includes('failed')), page.logs.join('\n'));
    }
  });

  it('does without where the browser has none (iPhone)', async () => {
    const page = await withButton({ init: () => { delete Element.prototype.requestFullscreen; delete Element.prototype.webkitRequestFullscreen; delete Element.prototype.webkitRequestFullScreen; } });
    await page.mouse.click(30, 30);
    assert.strictEqual(await page.evaluate(() => document.body.classList.contains('is-full')), true);
    assert.ok(!page.logs.some((l) => l.includes('failed')), page.logs.join('\n'));
  });

  it('Back leaves full screen first, but not while driving', async () => {
    const page = await boot({ app: true });
    const back = (c) => page.evaluate((n) => { document.body.className = n; return window.mymtvBack(); }, c);
    assert.strictEqual(await back('is-tv is-full'), true);
    assert.strictEqual(await back('is-full is-driving'), false);
  });
});

describe('later', () => {
  it('is one timer: a new one replaces the old one', async () => {
    const page = await boot({ clock: true });
    await commands(page, 'later\t1000\nlater\t5000');
    await page.clock.runFor(4900);
    assert.deepStrictEqual(await sent(page, 'later'), []);
    await page.clock.runFor(200);
    assert.deepStrictEqual(await sent(page, 'later'), ['later']);
    await page.clock.runFor(10000);
    assert.strictEqual((await sent(page, 'later')).length, 1);
  });
});

// The forms as core/views/importing.blood writes them.
const KEY_FORM = '<form class="plform im-key" data-act="setkey" data-arg="youtube"><input type="password" name="key" autocomplete="off"><button type="submit">Save</button></form>';
const PASTE_FORM = '<form class="im-form" data-act="importtext"><input type="file" id="im-file"><textarea id="im-text" name="text" rows="5"></textarea><button type="submit">Continue</button></form>';

describe('import wiring', () => {
  it('hands its commands to import.js, and boots it right after the boot event', async () => {
    const page = await boot({ init: () => { window.__impKeys = 1; window.addEventListener('DOMContentLoaded', () => window.mymtvShare('early')); } });
    assert.deepStrictEqual((await events(page)).map((e) => e.split('\t')[0]), ['boot', 'keys', 'share']);
    await commands(page, 'ytfind\t1\ta b\nytinfo\t2\tabcdefghijk\ngoto\thttps://www.youtube.com/x');
    assert.deepStrictEqual((await calls(page)).filter((c) => !['boot', 'share'].includes(c[0])),
      [['ytfind', '1', 'a b'], ['ytinfo', '2', 'abcdefghijk'], ['goto', 'https://www.youtube.com/x']]);
  });

  it('starts without import.js', async () => {
    const page = await boot({ noImport: true, query: '?text=hi' });
    await hideBoot(page);
    await page.evaluate((html) => { window.mymtvShare('x'); document.getElementById('guide').innerHTML = html; }, KEY_FORM + PASTE_FORM + '<button data-act="delkey" data-arg="youtube">d</button>');
    await page.fill('input[type=password]', 'SECRET-never-to-the-core');
    await page.press('input[type=password]', 'Enter');
    await page.setInputFiles('#im-file', { name: 'a.csv', mimeType: 'text/csv', buffer: Buffer.from('x') });
    await page.click('[data-act="delkey"]');
    await commands(page, 'text\ttoast\talive');
    assert.strictEqual(await page.evaluate(() => toast.textContent), 'alive');
    assert.deepStrictEqual((await events(page)).filter((e) => !/^(boot|media)/.test(e)), []);
  });

  it('a saved key is in no event to the core and nowhere in the page', async () => {
    const page = await boot({ realImport: true });
    await hideBoot(page);
    const key = 'AIzaSyTOPSECRETtopsecretTOPSECRET123';
    await commands(page, 'html\tguide\t' + KEY_FORM + '<button data-act="delkey" data-arg="youtube">Remove</button><button data-act="goto-guide">g</button>');
    await page.fill('input[type=password]', key);
    await page.press('input[type=password]', 'Enter');
    await saw(page, 'keys\t1');
    const stored = await page.evaluate(() => Object.entries(localStorage));
    assert.ok(stored.some(([k, v]) => k === 'mymtv-key.youtube' && v === key), JSON.stringify(stored));
    assert.ok(stored.every(([k]) => !k.startsWith('mymtv.')));
    assert.ok(!(await events(page)).join('\n').includes(key), 'event');
    assert.ok(!(await page.evaluate(() => document.documentElement.outerHTML + [...document.querySelectorAll('input')].map((i) => i.value).join())).includes(key), 'page');
    assert.ok(!page.logs.join('\n').includes(key), 'log');
    await page.click('[data-act="delkey"]');
    await saw(page, 'keys\t0');
    await page.click('[data-act="goto-guide"]');
    assert.deepStrictEqual((await events(page)).filter((e) => e.startsWith('act\t')), ['act\tgoto-guide\t']);
  });

  it('keeps a half-typed key and a half-written list over a redraw', async () => {
    const page = await boot();
    await hideBoot(page);
    const html = 'html\tguide\t' + KEY_FORM + PASTE_FORM;
    for (const box of ['input[type=password]', 'textarea']) {
      await commands(page, html);
      await page.locator(box).pressSequentially('abba');
      await page.locator(box).evaluate((n) => n.setSelectionRange(2, 2));
      await commands(page, html);
      await page.keyboard.type('X');
      assert.deepStrictEqual(await page.evaluate(() => [document.activeElement.tagName, document.activeElement.value]), [box === 'textarea' ? 'TEXTAREA' : 'INPUT', 'abXba']);
    }
  });

  it('sends a pasted list with its lines and tabs; an empty one not at all', async () => {
    const page = await boot();
    await hideBoot(page);
    await commands(page, 'html\tguide\t' + PASTE_FORM);
    await page.fill('textarea', '  \n ');
    await page.click('#guide button');
    await page.fill('textarea', 'A - One\nB\tTwo\n');
    await page.click('#guide button');
    assert.deepStrictEqual(await sent(page, 'act\t'), ['act\timporttext\tA - One\nB\tTwo\n']);
  });

  it('hands a chosen file to import.js, and the same one again', async () => {
    const page = await boot();
    await hideBoot(page);
    await commands(page, 'html\tsheet\t<div data-act="nothing">' + PASTE_FORM + '</div>');
    const file = { name: 'songs.csv', mimeType: 'text/csv', buffer: Buffer.from('A - One') };
    for (let i = 0; i < 2; i++) {
      await page.setInputFiles('#im-file', file);
      assert.strictEqual(await page.locator('#im-file').inputValue(), '');
    }
    await page.evaluate(() => document.getElementById('im-file').click());
    assert.deepStrictEqual((await calls(page)).filter((c) => c[0] === 'readFile'), [['readFile', 'songs.csv', 7], ['readFile', 'songs.csv', 7]]);
    assert.deepStrictEqual(await sent(page, 'act\t'), []);
  });

  it('a D-pad gets into a text box and out again', async () => {
    const page = await boot({ app: true });
    await hideBoot(page);
    await page.evaluate((html) => { document.body.className = 'is-guide'; document.getElementById('guide').innerHTML = '<button id="up">u</button>' + html; },
      PASTE_FORM.replace('<input type="file" id="im-file">', ''));
    const press = async (key) => { await page.keyboard.press(key); return page.evaluate(() => document.activeElement.id || document.activeElement.textContent); };
    await press('ArrowDown');
    assert.strictEqual(await press('ArrowDown'), 'im-text');
    await page.keyboard.type('one');
    await page.keyboard.press('Enter');
    await page.keyboard.type('two'); // the cursor is at the end
    assert.strictEqual(await press('ArrowUp'), 'im-text', 'up inside the box moves the cursor');
    await page.evaluate(() => document.querySelector('textarea').setSelectionRange(0, 0));
    assert.strictEqual(await press('ArrowUp'), 'up');
    await press('ArrowDown');
    await page.evaluate(() => { const t = document.querySelector('textarea'); t.setSelectionRange(t.value.length, t.value.length); });
    assert.strictEqual(await press('ArrowDown'), 'Continue');
  });

  it('takes text from the Share menu and cleans the address', async () => {
    const page = await boot({ query: '?title=T&text=Look%0Ahere&url=https%3A%2F%2Fyoutu.be%2Fabc&other=keep#x' });
    await saw(page, 'share\tLook\nhere\nhttps://youtu.be/abc');
    assert.strictEqual(await page.evaluate(() => location.pathname.slice(-7) + location.search + location.hash), '/watch/?other=keep#x');
    assert.deepStrictEqual((await events(page)).map((e) => e.split('\t')[0]), ['boot', 'share']);
  });

  it('the page may reach YouTube\'s services, and the manifest is in the Share menu', () => {
    const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
    assert.strictEqual(/connect-src ([^;]*);/.exec(html)[1],
      "'self' https://lrclib.net https://sponsor.ajay.app https://www.googleapis.com https://www.youtube.com");
    assert.ok(html.indexOf('src="import.js"') < html.indexOf('src="app.js"'));
    assert.ok(html.indexOf('href="style.css"') < html.indexOf('href="import.css"'));
    const sw = fs.readFileSync(path.join(WEB, 'sw.js'), 'utf8');
    for (const name of ['import.js', 'import.css']) assert.ok(sw.includes(`'${name}'`), name);
    const manifest = JSON.parse(fs.readFileSync(path.join(WEB, 'manifest.webmanifest'), 'utf8'));
    assert.deepStrictEqual(manifest.share_target, { action: './', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } });
  });
});

describe('shelves', () => {
  const shelf = (name, n) => `<section class="sec shelf"><h2 class="sec-title">${name}</h2><div class="shelf-row">` +
    Array.from({ length: n }, (_, i) => `<div class="cell"><button class="card" data-act="channel" data-arg="${name}${i}">${name}${i}</button></div>`).join('') + '</div></section>';

  it('stay where they were scrolled to when the page is drawn again', async () => {
    const page = await boot({ viewport: { width: 412, height: 915 }, css: true });
    await hideBoot(page);
    const html = 'cls\tbody\tis-guide\t1\nhtml\tguide\t' + shelf('a', 8) + shelf('b', 8);
    await commands(page, html);
    const rows = () => page.evaluate(() => [...document.querySelectorAll('.shelf-row')].map((r) => Math.round(r.scrollLeft)));
    await page.evaluate(() => { document.querySelectorAll('.shelf-row')[1].scrollLeft = 486; });
    const set = await rows();
    assert.ok(set[1] > 300, set.join());
    await commands(page, html);
    assert.deepStrictEqual(await rows(), set);
  });
});

describe('service worker', () => {
  const read = (name) => fs.readFileSync(path.join(WEB, name), 'utf8');
  // A new deploy: another VERSION line, as tools/stamp-sw.mjs would write it, and new files.
  function deploy() {
    override['sw.js'] = read('sw.js').replace(/^var VERSION = '.*';$/m, "var VERSION = 'next';");
    override['app.js'] = read('app.js') + '\n// deploy two';
    catalogText = 'MYMTV1 two';
  }
  const started = (page) => page.waitForFunction(() => window.__mymtvTestCore && __mymtvTestCore.events.length > 0);
  // What this start is really made of.
  const version = (page) => page.evaluate(async () => {
    const script = await fetch('app.js').then((r) => r.text());
    const bytes = await fetch('catalog.gz').then((r) => r.blob());
    const catalog = await new Response(bytes.stream().pipeThrough(new DecompressionStream('gzip'))).text();
    return (script.includes('// deploy two') ? 'two' : 'one') + ' ' + catalog.split(' ')[1];
  });
  const builds = (page) => page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith('mymtv-app-')).length);
  async function newContext() {
    const context = await browser.newContext();
    open.push(context);
    await context.addInitScript({ path: FAKE });
    return context;
  }
  async function firstStart() {
    const context = await newContext();
    const page = await context.newPage();
    await page.goto(base);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await page.reload();
    await started(page);
    return { context, page };
  }
  // The app is closed and opened again.
  async function nextStart({ context, page }) {
    await page.close();
    const next = await context.newPage();
    await next.goto(base);
    await started(next);
    return next;
  }
  const update = (page) => page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration.update().catch(() => {});
    const worker = registration.installing;
    if (worker) await new Promise((r) => worker.addEventListener('statechange', () => worker.state !== 'installing' && r()));
    return registration.waiting ? 'waiting' : 'none';
  });
  afterEach(() => { for (const k of Object.keys(override)) delete override[k]; catalogText = 'MYMTV1 one'; });

  it('starts offline the second time, and leaves other apps alone', async () => {
    const page = await (await newContext()).newPage();
    await page.goto(base.replace(BASE_PATH, '/other/'));
    await page.evaluate(async () => {
      await (await caches.open('another-site')).put('/mymtv/watch/app.js', new Response('throw new Error("foreign")'));
      await caches.open('mymtv-v1');
    });
    await page.goto(base);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await page.waitForFunction(async () => !(await caches.keys()).includes('mymtv-v1'));

    await page.evaluate(() => fetch('/other/thing'));
    down = true;
    await page.reload();
    await started(page);
    for (const asset of ['mymtv.wasm', 'logo.webp', 'icon-maskable-512.png', 'fonts/rubik-400.woff2']) {
      assert.strictEqual(await page.evaluate((a) => fetch(a).then((r) => r.status), asset), 200, asset);
    }
    const got = await page.evaluate(async () => {
      const names = (await caches.keys()).sort(), paths = [];
      for (const name of names.filter((n) => n.startsWith('mymtv-'))) {
        for (const r of await (await caches.open(name)).keys()) paths.push(new URL(r.url).pathname);
      }
      return { names: names.map((n) => n.replace(/app-\w+$/, 'app-N')), paths };
    });
    assert.deepStrictEqual(got.names, ['another-site', 'mymtv-app-N']);
    assert.ok(got.paths.every((p) => p.startsWith('/mymtv/watch/')), got.paths.join());
  });

  it('takes a new build whole, and only at the next start', async () => {
    const first = await firstStart();
    assert.strictEqual(await version(first.page), 'one one');
    deploy();
    assert.strictEqual(await update(first.page), 'waiting');
    await first.page.reload();
    await started(first.page);
    assert.strictEqual(await version(first.page), 'one one', 'the open app keeps its build');
    const page = await nextStart(first);
    await page.waitForFunction(async () => (await caches.keys()).join() === 'mymtv-app-next');
    assert.strictEqual(await version(page), 'two two');
  });

  it('keeps the good copy when a download is cut off or a file is missing', async () => {
    const first = await firstStart();
    deploy();
    for (const fault of ['cut', 404]) {
      override['mymtv.wasm'] = fault;
      assert.strictEqual(await update(first.page), 'none', String(fault));
      assert.strictEqual(await builds(first.page), 1);
    }
    const page = await nextStart(first);
    assert.strictEqual(await version(page), 'one one');
  });

  const bar = (page) => page.locator('#update');

  it('offers a new build and switches only on the tap', async () => {
    override['style.css'] = read('style.css'); // for the size of the button
    const context = await newContext();
    const page = await context.newPage();
    await page.setViewportSize({ width: 412, height: 915 });
    let loads = 0;
    page.on('load', () => loads++);
    await page.goto(base);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await page.waitForTimeout(500);
    assert.strictEqual(loads, 1, 'the first install does not reload');
    assert.strictEqual(await bar(page).isVisible(), false, 'nothing to replace yet');
    deploy();
    assert.strictEqual(await update(page), 'waiting');
    await bar(page).waitFor();
    assert.strictEqual(await version(page), 'one one', 'not before the tap');
    assert.ok((await page.locator('#update button').boundingBox()).height >= 48);
    await Promise.all([page.waitForEvent('load'), page.click('#update button')]);
    await started(page);
    await page.waitForTimeout(500);
    assert.strictEqual(loads, 2, 'once');
    assert.strictEqual(await version(page), 'two two');
    assert.strictEqual(await bar(page).isVisible(), false);
  });

  it('offers a build that was downloaded during an earlier visit', async () => {
    const first = await firstStart();
    deploy();
    assert.strictEqual(await update(first.page), 'waiting');
    await first.page.reload();
    await bar(first.page).waitFor();
  });

  it('looks for a new build when the page is seen again, at most once an hour', async () => {
    const context = await newContext();
    await context.addInitScript(() => {
      window.__later = 0; window.__looks = 0;
      const now = Date.now, look = ServiceWorkerRegistration.prototype.update;
      Date.now = () => now() + window.__later;
      ServiceWorkerRegistration.prototype.update = function () { window.__looks++; return look.call(this); };
    });
    const page = await context.newPage();
    await page.goto(base);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    const seen = (minutes) => page.evaluate((m) => { window.__later = m * 60000; document.dispatchEvent(new Event('visibilitychange')); return window.__looks; }, minutes);
    assert.deepStrictEqual([await seen(0), await seen(59), await seen(61), await seen(90), await seen(122)], [0, 0, 1, 1, 2]);
  });

  it('the build tool gives changed files a new version', () => {
    const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'mymtv-'));
    try {
      fs.cpSync(WEB, tmp, { recursive: true });
      fs.rmSync(path.join(tmp, 'catalog.gz'), { force: true });
      const tool = path.join(__dirname, '..', 'tools', 'stamp-sw.mjs');
      const run = (...args) => require('node:child_process').spawnSync(process.execPath, [tool, tmp, ...args], { encoding: 'utf8' });
      const stamped = () => /^var VERSION = '([0-9a-f]{12})';$/m.exec(fs.readFileSync(path.join(tmp, 'sw.js'), 'utf8'))[1];
      assert.strictEqual(run('--strict').status, 1, 'no catalogue yet');
      fs.writeFileSync(path.join(tmp, 'catalog.gz'), 'a');
      assert.strictEqual(run('--strict').status, 0);
      const a = stamped();
      run();
      assert.strictEqual(stamped(), a);
      fs.writeFileSync(path.join(tmp, 'catalog.gz'), 'b');
      run();
      assert.notStrictEqual(stamped(), a);
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });
});

// The real core and style sheet, with a YouTube player that is slow to get anywhere after a seek.
describe('with the real core', () => {
  // It keeps reporting the old place for 400 ms, then stands still for 3 s while it buffers.
  const LAGGING = `
    window.T = { at: 0, t0: 0, on: false, want: false, turn: 0, states: true, resumed: 0 };
    T.now = function () { return T.on ? T.at + (performance.now() - T.t0) / 1000 : T.at; };
    T.go = function (s) { T.at = s; T.t0 = performance.now(); T.on = true; };
    window.YT = { Player: function (id, o) {
      var p = this, old = document.getElementById(id), frame = document.createElement('div');
      frame.id = id; old.parentNode.replaceChild(frame, old);
      function say(c) { setTimeout(function () { o.events.onStateChange({ data: c }); }, 20); }
      p.loadVideoById = function () { T.want = true; T.go(0); say(1); };
      p.cueVideoById = function () {};
      p.playVideo = function () { T.want = true; T.go(T.now()); T.resumed = performance.now(); say(1); };
      p.pauseVideo = function () { T.want = false; T.at = T.now(); T.on = false; say(2); };
      p.seekTo = function (s) {
        var turn = ++T.turn;
        setTimeout(function () {
          if (turn !== T.turn) return;
          T.at = s; T.on = false;
          if (!T.want) return;
          if (T.states) say(3);
          setTimeout(function () { if (turn === T.turn && T.want) { T.go(s); T.resumed = performance.now(); say(1); } }, 3000);
        }, 400);
      };
      p.getCurrentTime = T.now;
      p.getDuration = function () { return 220; };
      p.getVideoUrl = function () { return ''; };
      p.unloadModule = p.destroy = function () {};
      setTimeout(function () { o.events.onReady({ target: p }); }, 0);
    } };
    window.onYouTubeIframeAPIReady();
  `;
  const CATALOGUE = 'MYMTV1\t2026-12-31\t1\t1\nS\tshows\tShows\nV\tabcdefghij0\tRed Kites\tSolar Song\t1985\nC\t80s\tshows\tThe 80s\t\t\t0\n';
  // Invented lines, one every 4 s; the fifth word is the line's number.
  const LRC = Array.from({ length: 50 }, (_, i) => `[0${Math.floor((2 + i * 4) / 60)}:${String((2 + i * 4) % 60).padStart(2, '0')}.00]made up line number ${i + 1} for testing`).join('\n');
  const INTRO = 20; // seconds without music, so the 200 s recording fits this 220 s video

  async function watch(viewport, o = {}) {
    const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
    open.push(context);
    const page = await context.newPage();
    const open_ = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    await page.route('https://**', (route) => route.abort());
    await page.route('https://www.youtube.com/iframe_api', (route) => route.fulfill({ contentType: 'text/javascript', body: LAGGING }));
    await page.route('https://lrclib.net/**', (route) => route.fulfill({ headers: open_, contentType: 'application/json',
      body: JSON.stringify([{ trackName: 'Solar Song', artistName: 'Red Kites', duration: 200, instrumental: false, syncedLyrics: LRC }]) }));
    await page.route('https://sponsor.ajay.app/**', (route) => route.fulfill({ headers: open_, status: o.intro ? 200 : 404,
      body: JSON.stringify([{ videoID: 'abcdefghij0', segments: [{ category: 'music_offtopic', segment: [0, INTRO], videoDuration: 220 }] }]) }));
    await page.route('**/mymtv.wasm', (route) => route.fulfill({ contentType: 'application/wasm', body: fs.readFileSync(path.join(WEB, 'mymtv.wasm')) }));
    await page.route('**/style.css', (route) => route.fulfill({ contentType: 'text/css', body: fs.readFileSync(path.join(WEB, 'style.css')) }));
    await page.route('**/catalog.gz', (route) => route.fulfill({ body: zlib.gzipSync(o.catalogue || CATALOGUE) }));
    await page.goto(base);
    page.act = (a, v) => page.evaluate(([act, arg]) => {
      const b = document.createElement('button');
      b.setAttribute('data-act', act); b.setAttribute('data-arg', arg);
      document.body.appendChild(b); b.click(); b.remove();
    }, [a, v || '']);
    await page.click('#boot [data-act="power"]');
    await page.evaluate(() => document.querySelector('#nav [data-act="tv"]').click()); // the app opens on Home
    await page.waitForSelector('#lyrics .w', { state: 'attached' });
    return page;
  }

  // How long the words on screen have really been moving, so that the lit place is known.
  const meter = (page) => page.evaluate(() => {
    let ran = 0, last = performance.now(), still = false;
    const box = document.getElementById('lyrics');
    const paused = () => { const w = box.querySelector('.w'); return !!w && getComputedStyle(w).animationPlayState === 'paused'; };
    const step = () => { const n = performance.now(); if (!still) ran += n - last; last = n; still = paused(); };
    new MutationObserver(() => { ran = 0; last = performance.now(); still = paused(); }).observe(box, { childList: true });
    new MutationObserver(step).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    window.lit = () => {
      step();
      const line = box.querySelector('.kl-now'), w = line && line.querySelector('.w');
      return w ? 2 + (line.querySelectorAll('.wb')[4].textContent - 1) * 4 + (ran - parseFloat(w.style.animationDelay)) / 1000 : null;
    };
  });

  // The largest gap between the lit place and the music in the second after playback resumes.
  async function worst(page, shift, what) {
    await page.evaluate(() => { T.go(60); T.resumed = 0; });
    await page.waitForTimeout(700);
    await page.evaluate(() => { T.resumed = 0; });
    await what();
    await page.waitForFunction(() => T.resumed && T.on, null, { timeout: 8000 });
    return page.evaluate((off) => new Promise((done) => {
      let max = 0;
      const t = setInterval(() => {
        const at = lit();
        if (performance.now() - T.resumed > 60 && at !== null) max = Math.max(max, Math.abs(at - (T.now() - off)));
        if (performance.now() - T.resumed > 1000) { clearInterval(t); done(max); }
      }, 30);
    }), shift);
  }

  for (const intro of [false, true]) {
    it(`keeps the words with the player through seeks${intro ? ', with the intro SponsorBlock marks' : ''}`, async () => {
      const page = await watch({ width: 832, height: 384 }, { intro });
      await meter(page);
      const shift = intro ? INTRO : 0;
      const tries = {
        forward: () => page.act('seekto', '600'),
        back: () => page.act('seekby', '-15000'),
        'five quick seeks': async () => { for (const v of ['300', '700', '200', '800', '510']) { await page.act('seekto', v); await page.waitForTimeout(60); } },
        'pause, seek, play': async () => { await page.act('toggle'); await page.waitForTimeout(200); await page.act('seekto', '650'); await page.waitForTimeout(900); await page.act('toggle'); },
        'no state events': async () => { await page.evaluate(() => { T.states = false; }); await page.act('seekto', '700'); },
        'a stall with no seek': () => page.evaluate(() => { const at = T.now(); T.at = at; T.on = false; setTimeout(() => { T.go(at); T.resumed = performance.now(); }, 2000); }),
      };
      for (const [name, what] of Object.entries(tries)) {
        const off = await worst(page, shift, what);
        assert.ok(off < 0.4, `${name}: ${off.toFixed(2)} s apart`);
      }
    });
  }

  for (const viewport of [{ width: 640, height: 360 }, { width: 832, height: 384 }, { width: 1920, height: 1080 }]) {
    it(`has a seek bar in full screen at ${viewport.width}x${viewport.height}`, async () => {
      const page = await watch(viewport);
      const bar = page.locator('#osd input.seek');
      const line = () => page.evaluate(() => getComputedStyle(document.getElementById('stage'), '::after').height);
      await bar.waitFor(); // shown at the start of each song
      await bar.waitFor({ state: 'hidden', timeout: 12000 });
      assert.strictEqual(await line(), '4px');
      for (const state of ['is-pip', 'is-driving']) {
        await page.evaluate((c) => document.body.classList.add(c), state);
        assert.notStrictEqual(await line(), '4px', state);
        await page.evaluate((c) => document.body.classList.remove(c), state);
      }
      await page.mouse.click(viewport.width / 2, viewport.height - 20);
      await bar.waitFor();
      const box = await bar.boundingBox();
      assert.ok(box.height >= 44 && box.y + box.height <= viewport.height, JSON.stringify(box));
    });
  }

  // Every visible button of the bar: on screen, big enough, and not on top of another.
  const barProblems = (page) => page.evaluate(() => {
    const all = [...document.querySelectorAll('#osd .bar button, #osd .bar input')].filter((n) => n.getClientRects().length);
    const boxes = all.map((n) => ({ name: n.getAttribute('data-act') || n.className, b: n.getBoundingClientRect() }));
    const bad = [];
    for (const { name, b } of boxes) {
      if (b.left < -0.5 || b.right > innerWidth + 0.5 || b.top < 0 || b.bottom > innerHeight + 0.5) bad.push(name + ' off screen ' + Math.round(b.left) + '..' + Math.round(b.right));
      if (b.height < 47.5 || b.width < 47.5) bad.push(name + ' small ' + Math.round(b.width) + 'x' + Math.round(b.height));
    }
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((c) => {
      if (a.b.left < c.b.right - 1 && c.b.left < a.b.right - 1 && a.b.top < c.b.bottom - 1 && c.b.top < a.b.bottom - 1) bad.push(a.name + ' over ' + c.name);
    }));
    for (const act of ['full', 'shuffle', 'toggle', 'prev', 'next']) if (!boxes.some((x) => x.name === act)) bad.push('no ' + act);
    if (!boxes.some((x) => x.name === 'seek')) bad.push('no seek bar');
    return bad;
  });
  const showControls = async (page) => {
    if (!(await page.locator('#osd input.seek').isVisible())) await page.act('stage');
    await page.locator('#osd input.seek').waitFor();
  };

  for (const viewport of [[560, 320], [640, 360], [700, 360], [740, 360], [999, 600], [1000, 600], [1024, 600], [1280, 720], [1600, 880], [1920, 1080]].map(([width, height]) => ({ width, height }))) {
    it(`fits seek bar, shuffle and full screen in the bar at ${viewport.width}x${viewport.height}`, async () => {
      const page = await watch(viewport);
      await showControls(page);
      assert.deepStrictEqual(await barProblems(page), []);
      await page.click('#osd [data-act="full"]');
      await page.waitForFunction(() => document.body.classList.contains('is-full') && document.fullscreenElement);
      await showControls(page);
      assert.deepStrictEqual(await barProblems(page), []);
    });
  }

  for (const viewport of [{ width: 412, height: 915 }, { width: 360, height: 640 }]) {
    it(`goes full screen upright at ${viewport.width}x${viewport.height}, and back`, async () => {
      const page = await watch(viewport);
      const box = (sel) => page.locator(sel).first().boundingBox();
      await page.click('#side [data-act="full"]');
      await page.waitForFunction(() => document.body.classList.contains('is-full') && document.fullscreenElement);
      for (const hidden of ['#side', '#nav']) assert.strictEqual(await page.locator(hidden).isVisible(), false, hidden);
      const picture = await box('#player');
      assert.ok(Math.abs(picture.width - viewport.width) < 1 && Math.abs(picture.y + picture.height / 2 - viewport.height / 2) < 1, JSON.stringify(picture));
      await page.locator('#osd').waitFor({ state: 'hidden', timeout: 12000 });
      assert.strictEqual(await page.evaluate(() => getComputedStyle(document.getElementById('stage'), '::after').height), '4px');
      await page.mouse.click(viewport.width / 2, 40); // on the black, above the picture
      await page.locator('#osd input.seek').waitFor();
      assert.deepStrictEqual(await barProblems(page), []);
      for (const mode of ['over', 'under', 'off']) {
        await page.act('lyrics', mode);
        await showControls(page);
        if (mode === 'off') { assert.strictEqual(await page.locator('#lyrics').isVisible(), false); continue; }
        await page.waitForTimeout(400); // the line slides in
        const words = await box('#lyrics .kl-now'), bar = await box('#osd .osd-in');
        assert.ok(words.y >= picture.y && words.y + words.height <= bar.y + 1, mode + ' ' + JSON.stringify([words, bar]));
        await page.locator('#osd').waitFor({ state: 'hidden', timeout: 12000 });
        await page.waitForTimeout(400);
        const alone = await box('#lyrics .kl-now');
        assert.ok(mode === 'over' ? alone.y + alone.height <= picture.y + picture.height + 1 : alone.y >= picture.y + picture.height - 1, mode + ' ' + JSON.stringify([alone, picture]));
      }
      await showControls(page);
      await page.click('#osd [data-act="full"]');
      await page.waitForFunction(() => !document.body.classList.contains('is-full') && !document.fullscreenElement);
      await page.locator('#side').waitFor();
    });
  }

  // Three sections of nine playlists: three shelves on Home.
  const SHELVES = CATALOGUE.replace('\t1\t1\n', '\t1\t27\n').replace('S\tshows\tShows\n', 'S\tshows\tShows\nS\tmood\tMoods\nS\topm\tOPM\n').replace('C\t80s\tshows\tThe 80s\t\t\t0\n',
    ['shows', 'mood', 'opm'].map((s) => Array.from({ length: 9 }, (_, i) => `C\t${s}${i}\t${s}\t${s} list ${i + 1}\t\tA playlist for testing the shelves\t0\n`).join('')).join(''));

  for (const viewport of [[412, 915], [360, 640], [740, 360], [1280, 720], [1920, 1080]].map(([width, height]) => ({ width, height }))) {
    it(`Home has shelves a remote can walk at ${viewport.width}x${viewport.height}`, async () => {
      const page = await watch(viewport, { catalogue: SHELVES });
      await page.act('guide');
      await page.act('tab', 'channels');
      await page.locator('.shelf-row').first().waitFor();
      const cell = viewport.width >= 1600 ? 290 : viewport.width >= 1000 ? 210 : 150;
      assert.deepStrictEqual(await page.evaluate(() => [...new Set([...document.querySelectorAll('.shelf-row .cell')].map((c) => c.getBoundingClientRect().width))]), [cell]);
      // "Made for you" comes first; the three sections follow.
      const full = () => page.evaluate(() => [...document.querySelectorAll('.shelf-row')].filter((r) => r.children.length === 9).length);
      assert.strictEqual(await full(), 3);
      // Only the rows scroll sideways.
      assert.ok(await page.evaluate(() => guide.scrollWidth <= guide.clientWidth && document.querySelectorAll('.shelf-row')[1].scrollWidth > document.querySelectorAll('.shelf-row')[1].clientWidth));
      assert.ok(await page.evaluate(() => {
        const shelf = document.querySelectorAll('.shelf-row')[1], row = shelf.getBoundingClientRect();
        return [...shelf.children].some((c) => { const b = c.getBoundingClientRect(); return b.left < row.right - 20 && b.right > row.right + 20; });
      }), 'a card peeks in at the edge');
      await page.locator('.shelf-row').nth(1).locator('.card').first().focus();
      const focus = () => page.evaluate(() => {
        const a = document.activeElement, row = a.closest('.shelf-row');
        if (!row) return { where: a.getAttribute('data-act') };
        const b = a.getBoundingClientRect(), r = row.getBoundingClientRect();
        return { where: [...document.querySelectorAll('.shelf-row')].indexOf(row), card: [...row.children].indexOf(a.parentNode), whole: b.left >= r.left - 0.5 && b.right <= r.right + 0.5 };
      });
      let at = await focus();
      for (let i = 0; i < 20 && at.card < 8; i++) {
        await page.keyboard.press('ArrowRight');
        at = await focus();
        assert.ok(at.where === 1 && at.whole, JSON.stringify(at));
      }
      assert.strictEqual(at.card, 8);
      for (let i = 0; i < 3; i++) {
        await page.keyboard.press('ArrowRight');
        assert.ok(await page.evaluate(() => !guide.contains(document.activeElement) || !!document.activeElement.closest('.shelf-row')));
      }
      await page.locator('.shelf-row').nth(1).locator('.card').last().focus();
      await page.keyboard.press('ArrowDown');
      at = await focus();
      assert.ok(at.where === 2 && at.whole, JSON.stringify(at));
    });
  }

  for (const viewport of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }]) {
    it(`reaches Sync now with arrows at ${viewport.width}x${viewport.height}`, async () => {
      const page = await watch(viewport);
      await page.act('sheet', '1');
      // Every place arrows can go from every button they have got to.
      const items = () => page.evaluate(() => document.querySelectorAll('#sheet button').length);
      const reached = new Set([0]);
      const todo = [0];
      const count = await items();
      while (todo.length) {
        const from = todo.pop();
        for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
          await page.evaluate((i) => document.querySelectorAll('#sheet button')[i].focus(), from);
          await page.keyboard.press(key);
          const to = await page.evaluate(() => [...document.querySelectorAll('#sheet button')].indexOf(document.activeElement));
          if (to >= 0 && !reached.has(to)) { reached.add(to); todo.push(to); }
        }
      }
      const missed = await page.evaluate((got) => [...document.querySelectorAll('#sheet button')].filter((b, i) => !got.includes(i))
        .map((b) => b.getAttribute('data-act') + ':' + b.getAttribute('data-arg')), [...reached]);
      assert.deepStrictEqual(missed, [], `${reached.size} of ${count} buttons`);
    });
  }
});
