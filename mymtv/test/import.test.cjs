// Run: node --test mymtv/test/import.test.cjs   (no browser needed)
'use strict';
const { it } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const nodeCrypto = require('node:crypto');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'web', 'import.js'), 'utf8');
const NAMES = ['window', 'localStorage', 'fetch', 'navigator', 'Date', 'setTimeout', 'FileReader'];
const load = new Function(...NAMES, SRC);

const YT = 'AIza_test-key-0123456789abcdef';
const NOW = Date.parse('2026-07-01T12:00:00Z');

function reply(status, body) {
  return { status, text: async () => JSON.stringify(body === undefined ? {} : body) };
}

// Node has Blob but no FileReader.
class Reader {
  readAsArrayBuffer(file) { file.arrayBuffer().then((b) => { this.result = b; this.onload(); }, () => this.onerror()); }
}

// route(url, options) returns a reply, or throws for no network.
function make(o = {}) {
  const t = { events: [], calls: [], opened: [], now: NOW, store: new Map(Object.entries(o.store || {})), route: o.route || (() => reply(500)), broken: false };
  const guard = () => { if (t.broken) throw new Error('blocked'); };
  const storage = {
    getItem: (k) => { guard(); return t.store.has(k) ? t.store.get(k) : null; },
    setItem: (k, v) => { guard(); t.store.set(k, String(v)); },
    removeItem: (k) => { guard(); t.store.delete(k); }
  };
  class Clock extends Date { static now() { return t.now; } }
  const window = { open: (...a) => t.opened.push(a) };
  const fetch = async (url, options) => { t.calls.push({ url, options }); return t.route(url, options); };
  // The 10 s abort timers never fire here.
  load(window, storage, fetch, o.navigator || { onLine: true }, Clock, () => 0, Reader);
  t.api = window.MyMTVImport((e) => t.events.push(e), o.bridge || null);
  t.find = t.api.commands.ytfind;
  t.last = () => t.events[t.events.length - 1];
  return t;
}

it('keys: form checked, trimmed, event after every change', () => {
  const t = make();
  assert.strictEqual(t.api.setKey('youtube', 'short'), false);
  assert.strictEqual(t.api.setKey('other', YT), false);
  assert.strictEqual(t.api.setKey('youtube', '  ' + YT + '\n'), true);
  assert.strictEqual(t.store.get('mymtv-key.youtube'), YT);
  t.api.delKey('youtube');
  assert.deepStrictEqual(t.events, ['keys\t0', 'keys\t0', 'keys\t1', 'keys\t0']);
});

it('boot: sends keys and deletes what an earlier build left', async () => {
  const t = make({ store: { 'mymtv-key.spotify': 'a', 'mymtv-key.spotify-tokens': 'b', 'mymtv-key.spotify-pkce': 'c', 'mymtv-key.youtube': YT } });
  await t.api.boot();
  assert.deepStrictEqual([...t.store.keys()], ['mymtv-key.youtube']);
  assert.deepStrictEqual(t.events, ['keys\t1']);
});

it('throwing localStorage does not break anything', async () => {
  const t = make();
  t.broken = true;
  assert.strictEqual(t.api.setKey('youtube', YT), false);
  t.api.delKey('youtube');
  await t.api.boot();
  await t.find('1', 'q');
  assert.strictEqual(t.last(), 'ytfound\t1\tnokey\t100');
});

it('readFile: UTF-8 and UTF-16 with a BOM, too big and binary refused', async () => {
  const t = make();
  const utf16 = Buffer.from('\ufeffa\tb\n\u00e9', 'utf16le');
  for (const bytes of [Buffer.from('a\tb\n\u00e9'), Buffer.from('\ufeffa\tb\n\u00e9'), utf16, Buffer.from(utf16).swap16()]) {
    assert.strictEqual(await t.api.readFile(new Blob([bytes])), true);
  }
  assert.deepStrictEqual(t.events, Array(4).fill('share\ta\tb\n\u00e9'));
  assert.strictEqual(await t.api.readFile(new Blob(['a\0b'])), false);
  assert.strictEqual(await t.api.readFile(new Blob(['x'.repeat(2 * 1024 * 1024 + 1)])), false);
  assert.strictEqual(await t.api.readFile(undefined), false);
  assert.strictEqual(t.events.length, 4);
});

const hit = (id, title) => ({ id: { videoId: id }, snippet: { title, channelTitle: 'Tom &amp; Jerry' } });
const video = (id, embeddable, privacy, duration) => ({ id, status: { embeddable, privacyStatus: privacy }, contentDetails: { duration } });
const youtube = (url) => (url.includes('/search?')
  ? reply(200, { items: [hit('aaaaaaaaaaa', 'R&#39;n&#x27;B &quot;x&quot; &amp;lt;\tz'), hit('bbbbbbbbbbb', 'no embed'), hit('ccccccccccc', 'private'), hit('ddddddddddd', 'long'), hit('eeeeeeeeeee', 'for kids')] })
  : reply(200, { items: [video('ddddddddddd', true, 'public', 'P1DT1H2M3S'), video('ccccccccccc', true, 'private', 'PT1S'), video('bbbbbbbbbbb', false, 'public', 'PT1S'), video('aaaaaaaaaaa', true, 'public', 'PT3M5S'),
    { id: 'eeeeeeeeeee', status: { embeddable: true, privacyStatus: 'public', madeForKids: true }, contentDetails: { duration: 'PT1S' } }] }));

it('ytfind: two calls, key in the header, entities, filtering, order', async () => {
  const t = make({ store: { 'mymtv-key.youtube': YT }, route: youtube });
  await t.find('7', 'a & b=c');
  assert.strictEqual(t.last(), 'ytfound\t7\tok\t99\naaaaaaaaaaa\tTom & Jerry\tR\'n\'B "x" &lt; z\t185\nddddddddddd\tTom & Jerry\tlong\t90123');
  const first = new URL(t.calls[0].url);
  assert.deepStrictEqual(Object.fromEntries(first.searchParams), { part: 'snippet', type: 'video', videoCategoryId: '10', videoEmbeddable: 'true', maxResults: '5', q: 'a & b=c' });
  assert.ok(t.calls[1].url.includes('videos?part=contentDetails,status&id=aaaaaaaaaaa,'));
  for (const c of t.calls) assert.strictEqual(c.options.headers['X-Goog-Api-Key'], YT);
});

it('ytfind: every status', async () => {
  const error = (status, reason, message) => () => reply(status, { error: { message, errors: [{ reason }] } });
  const cases = [
    [error(400, 'badRequest', 'API key not valid. Please pass a valid API key.'), 'badkey', 99],
    [error(403, 'keyInvalid'), 'badkey', 99],
    [error(403, 'forbidden', 'Requests from referer <empty> are blocked.'), 'badkey', 99],
    [error(403, 'quotaExceeded'), 'quota', 0],
    [error(429, ''), 'offline', 99],
    [error(400, 'invalidParameter'), 'offline', 99],
    [() => reply(500), 'offline', 99],
    [() => { throw new Error('network'); }, 'offline', 99],
    [(url) => (url.includes('/search?') ? youtube(url) : reply(500)), 'offline', 99],
    [() => reply(200, { items: [] }), 'ok', 99]
  ];
  for (const [route, status, left] of cases) {
    const t = make({ store: { 'mymtv-key.youtube': YT }, route });
    await t.find('1', 'q');
    assert.deepStrictEqual(t.events, ['ytfound\t1\t' + status + '\t' + left]);
  }
  const off = make({ store: { 'mymtv-key.youtube': YT }, navigator: { onLine: false } });
  await off.find('1', 'q');
  assert.deepStrictEqual([off.last(), off.calls.length], ['ytfound\t1\toffline\t100', 0]);
});

it('ytfind: at most 100 a day, also side by side', async () => {
  const t = make({ store: { 'mymtv-key.youtube': YT }, route: () => reply(200, { items: [] }) });
  await Promise.all(Array.from({ length: 103 }, (_, i) => t.find(String(i), 'q')));
  assert.strictEqual(t.calls.length, 100);
  assert.strictEqual(t.events.filter((e) => e.includes('\tquota\t0')).length, 3);
});

it('ytfind: the quota day changes at midnight Pacific, summer and winter', async () => {
  for (const midnight of ['2026-07-02T07:00:00Z', '2026-12-02T08:00:00Z']) {
    const t = make({ store: { 'mymtv-key.youtube': YT }, route: () => reply(403, { error: { errors: [{ reason: 'quotaExceeded' }] } }) });
    t.now = Date.parse(midnight) - 60000;
    await t.find('1', 'q');
    t.route = () => reply(200, { items: [] });
    t.now = Date.parse(midnight) - 1000;
    await t.find('2', 'q');
    assert.strictEqual(t.last(), 'ytfound\t2\tquota\t0');
    t.now = Date.parse(midnight) + 1000;
    await t.find('3', 'q');
    assert.strictEqual(t.last(), 'ytfound\t3\tok\t99');
  }
});

it('ytinfo: every status, no cookies', async () => {
  const cases = [[200, 'ok\tT a\tC'], [400, 'gone\t\t'], [401, 'gone\t\t'], [403, 'gone\t\t'], [404, 'gone\t\t'], [500, 'offline\t\t'], [0, 'offline\t\t']];
  for (const [status, want] of cases) {
    const t = make({ route: () => { if (!status) throw new Error('network'); return reply(status, { title: 'T\na', author_name: 'C' }); } });
    await t.api.commands.ytinfo('3', 'aaaaaaaaaaa');
    assert.strictEqual(t.last(), 'ytinfo\t3\t' + want);
    assert.strictEqual(t.calls[0].url, 'https://www.youtube.com/oembed?format=json&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3Daaaaaaaaaaa');
    assert.strictEqual(t.calls[0].options.credentials, 'omit');
  }
});

it('goto: only https and the listed places', () => {
  const t = make();
  const good = ['https://www.youtube.com/results?search_query=a', 'https://console.cloud.google.com/', 'https://www.tunemymusic.com/', 'https://genestjanramirez.com/mymtv/help'];
  good.forEach(t.api.commands.goto);
  ['http://www.youtube.com/', 'javascript:alert(1)', 'https://youtube.com/', 'https://www.youtube.com.evil.example/', 'https://www.youtube.com@evil.example/',
    'https://evil@www.youtube.com/', 'https://www.youtube.com:444/', 'https://genestjanramirez.com/', 'https://genestjanramirez.com/mymtv/../x', 'nonsense'].forEach(t.api.commands.goto);
  assert.deepStrictEqual(t.opened, good.map((u) => [u, '_blank', 'noopener']));
  const seen = [];
  const app = make({ bridge: { open: (u) => seen.push(u) } });
  app.api.commands.goto(good[1]);
  app.api.commands.goto('https://developer.spotify.com/dashboard');
  assert.deepStrictEqual([seen, app.opened], [[good[1]], []]);
});

it('share: passed on untouched and cut', async () => {
  const t = make();
  await t.api.share('a\tb\nc');
  await t.api.share('x'.repeat(2 * 1024 * 1024 + 1));
  assert.strictEqual(t.events[0], 'share\ta\tb\nc');
  assert.strictEqual(t.events[1].length, 6 + 2 * 1024 * 1024);
});

it('the key is in no address or event, and only the allowed hosts are asked', async () => {
  const t = make({ route: youtube });
  t.api.setKey('youtube', YT);
  await t.find('1', 'q');
  await t.api.commands.ytinfo('2', 'aaaaaaaaaaa');
  assert.ok(!t.events.some((e) => e.includes(YT)));
  assert.ok(!t.calls.some((c) => c.url.includes(YT)));
  for (const c of t.calls) assert.match(new URL(c.url).host, /^(www\.googleapis\.com|www\.youtube\.com)$/);
  assert.ok(!/console\./.test(SRC.replace(/console\.cloud/g, '')), 'no logging');
});

it('shareapp: the app menu, the browser menu, or the share page', () => {
  const page = 'https://genestjanramirez.com/mymtv/share.html';
  const opened = [], shared = [];
  make({ bridge: { open: (u) => opened.push(u), share: (x) => shared.push(x) } }).api.commands.shareapp('hello');
  assert.deepStrictEqual([opened, shared], [[], ['hello']]);
  make({ bridge: { open: (u) => opened.push(u) } }).api.commands.shareapp('hello');
  assert.deepStrictEqual(opened, [page]);
  const old = make({ bridge: {} });
  old.api.commands.shareapp('hello');
  assert.deepStrictEqual(old.events, ['oops\toldapp']);
});
