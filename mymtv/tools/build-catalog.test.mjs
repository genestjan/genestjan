import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import {
  SOURCES, blurb, build, check, clean, headerCount, icon, loadSources, localFile,
  readConfig, songYear, splitTitle, toRanges,
} from './build-catalog.mjs';

const script = fileURLToPath(new URL('./build-catalog.mjs', import.meta.url));
const saved = process.env.MYMTV_SAVED ?? '/tmp/claude-0/s/121014538816/scratchpad/mtv';
const id = (n) => `id-${String(n).padStart(8, '0')}`;

function fixture() {
  return {
    config: {
      info: { a: { name: 'Alpha', icon: '🔴🟢' }, b: { name: 'Beta', icon: '<svg/>' } },
      descriptions: { a: { description: 'Hola', descriptionEn: 'Loved by *NSYNC and *Jaded* fans' } },
      sections: {
        one: { name: '🎬 FIRST', channels: ['thisday', 'a', 'b', 'all'] },
        other: { name: '🎵 OTHER CHANNELS', channels: ['all'] },
      },
      channelCommercials: { a: { ids: [id(9), id(8)] } },
    },
    playlists: {
      a: [id(1), id(2), id(3), id(2), 'bad'],
      b: [id(3), id(1), id(2)],
      thisday: [],
      orphan: [id(4)],
      commercials: [id(8)],
    },
    search: [
      { id: id(1), a: 'Zoë\tKeating', s: 'Exurgency', t: 'x', y: '202' },
      { id: id(2), a: '', s: '', t: 'MuchMusic – Promo', y: '1990-1991' },
      { id: id(3), a: '', s: 'kept', t: 'no separator here', y: '2011' },
      { id: id(10), a: 'Deep', s: 'Cut', t: '', y: '' },
      { id: id(6), a: '', s: 'Song (video)', t: '', y: '' },
    ],
    timeMachine: { 1981: [id(5), id(1)] },
    thisDay: { '01-02': [{ videoId: id(6), artist: 'Day', title: 'Song' }, { artist: 'no id' }] },
    rotation: { pete: { title: 'T', curator: 'Pete', videos: [{ id: id(7), title: 'Rot - Ation' }] } },
    founders: { founders: [{ picks: [{ id: id(11), artist: 'The Cars', song: 'You Might Think' }] }] },
  };
}

function parse(text) {
  const lines = text.split('\n');
  assert.equal(lines.pop(), '');
  const rows = lines.map((l) => l.split('\t'));
  const videos = rows.filter((r) => r[0] === 'V');
  const expand = (s) => s.split(' ').flatMap((part) => {
    const [a, b = a] = part.split('-').map(Number);
    return Array.from({ length: b - a + 1 }, (_, i) => videos[a + i][1]);
  });
  const lists = (tag) => new Map(rows.filter((r) => r[0] === tag).map((r) => [r[1], expand(r.at(-1))]));
  return { rows, videos, C: lists('C'), Y: lists('Y'), D: lists('D'), R: lists('R') };
}

test('fixture: layout, order, titles', () => {
  const out = build(fixture(), '2026-01-01T00:00:00Z');
  const p = parse(out.text);
  assert.deepEqual(p.rows[0], ['MYMTV1', '2026-01-01T00:00:00Z', '11', '5']);
  assert.equal(p.rows.map((r) => r[0]).join('').replace(/(.)\1+/g, '$1'), 'MYMTV1SVCYDR');
  assert.deepEqual(p.rows[1], ['S', 'one', 'FIRST']);
  assert.deepEqual([...p.C.keys()], ['a', 'b', 'orphan', 'commercials', 'extras']);
  assert.deepEqual(p.C.get('a'), [id(1), id(2), id(3)]);
  assert.deepEqual(p.C.get('b'), [id(3), id(1), id(2)]);
  assert.deepEqual(p.C.get('commercials'), [id(8), id(9)]);
  assert.deepEqual(p.C.get('extras'), [id(10), id(11)]);
  assert.deepEqual(p.Y.get('1981'), [id(5), id(1)]);
  assert.deepEqual(p.D.get('01-02'), [id(6)]);
  assert.deepEqual(p.R.get('pete'), [id(7)]);
  const by = new Map(p.videos.map((v) => [v[1], v.slice(2)]));
  assert.deepEqual(by.get(id(1)), ['Zoë Keating', 'Exurgency', '1981']);
  assert.deepEqual(by.get(id(2)), ['MuchMusic', 'Promo', '1990']);
  assert.deepEqual(by.get(id(3)), ['', 'kept', '']);
  assert.deepEqual(by.get(id(5)), ['', '', '1981']);
  assert.deepEqual(by.get(id(6)), ['Day', 'Song', '']);
  assert.deepEqual(by.get(id(7)), ['Rot', 'Ation', '']);
  assert.deepEqual(by.get(id(11)), ['The Cars', 'You Might Think', '']);
  assert.ok(p.rows.every((r) => r[0] !== 'V' || r.length === 5));
  assert.ok(p.rows.every((r) => r[0] !== 'C' || r.length === 7));
  assert.deepEqual(out.untitled.sort(), [id(4), id(5), id(8), id(9)].sort());
  assert.equal(build(fixture(), '2026-01-01T00:00:00Z').text, out.text);
});

test('helpers', () => {
  assert.equal(toRanges([0, 1, 2, 5, 4, 7, 8]), '0-2 5 4 7-8');
  assert.equal(icon('🔴🟢🔵'), '🔴');
  assert.equal(icon('🐦‍⬛'), '🐦‍⬛');
  assert.equal(icon('<svg viewBox="0 0 1 1"/>'), '❤️');
  assert.equal(icon('abc'), '');
  assert.equal(blurb('Loved by *NSYNC and *Jaded* fans'), 'Loved by *NSYNC and Jaded fans');
  const long = blurb('word '.repeat(80));
  assert.ok(long.length <= 160 && long.endsWith('word…'));
  assert.deepEqual(splitTitle('A: B - C'), ['A', 'B - C']);
  assert.deepEqual(splitTitle('plain'), ['', 'plain']);
});

test('no email addresses', () => {
  assert.equal(clean('Song (ask me: some.one+x@mail.example.com )'), 'Song (ask me: )');
  assert.equal(clean('Live @ Wembley'), 'Live @ Wembley');
});

test('song years, not upload years', () => {
  assert.equal(songYear('2009', [1990], [1980, 1990]), '1990');
  assert.equal(songYear('2009', [1991, 1987], []), '1987');
  assert.equal(songYear('1994', [], []), '1994');
  assert.equal(songYear('2015', [], [2010]), '2015');
  assert.equal(songYear('2009', [], [2000]), '2000s');
  assert.equal(songYear('2009', [], [1990]), '1990s');
  assert.equal(songYear('2009', [], [1980, 1990]), '');
  assert.equal(songYear('2017', [], []), '');
  assert.equal(songYear(undefined, [], []), '');
});

test('config script cannot reach Node', () => {
  const config = readConfig(`window.CHANNEL_CONFIG = { info: {
    x: { name: typeof process + typeof require + typeof fetch } } };`);
  assert.equal(config.info.x.name, 'undefinedundefinedundefined');
  assert.throws(() => readConfig('console.log.constructor("return process")()'));
});

test('size checks and headerCount', () => {
  const big = { videoCount: 110000, channelCount: 121 };
  check(big);
  check(big, 120000);
  assert.throws(() => check({ ...big, videoCount: 99999 }), /videos/);
  assert.throws(() => check({ ...big, channelCount: 114 }), /channels/);
  assert.throws(() => check(big, 130000), /90%/);
  assert.equal(headerCount(gzipSync('MYMTV1\tx\t42\t1\n')), 42);
  assert.throws(() => headerCount(gzipSync('nope\n')));
});

test('refuses a small catalogue with exit 1 and writes nothing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mymtv-'));
  try {
    const f = fixture();
    for (const [key, path] of Object.entries(SOURCES)) {
      const body = key === 'config' ? `window.CHANNEL_CONFIG = ${JSON.stringify(f.config)};` : JSON.stringify(f[key]);
      writeFileSync(join(dir, path.split('/').pop()), body);
    }
    const out = join(dir, 'catalog.gz');
    assert.throws(
      () => execFileSync(process.execPath, [script, '--out', out, '--from', dir], { stdio: 'pipe' }),
      (e) => e.status === 1 && /only \d+ videos/.test(e.stderr),
    );
    assert.ok(!existsSync(out));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('saved data: nothing lost, order kept', { skip: !existsSync(saved) && 'no saved copies' }, async () => {
  const sources = await loadSources(saved);
  const out = build(sources, '2026-01-01T00:00:00Z');
  check(out);
  const p = parse(out.text);
  const all = new Set(p.videos.map((v) => v[1]));
  assert.equal(all.size, p.videos.length);

  // Read the raw files again, independently of the builder.
  const raw = (path) => JSON.parse(readFileSync(localFile(saved, path), 'utf8'));
  const playlists = raw(SOURCES.playlists);
  const commercials = Object.values(sources.config.channelCommercials).flatMap((c) => c.ids);
  const wanted = [
    ...Object.values(playlists).flat(),
    ...raw(SOURCES.search).map((r) => r.id),
    ...Object.values(raw(SOURCES.timeMachine)).flat(),
    ...Object.values(raw(SOURCES.thisDay)).flat().map((r) => r.videoId),
    ...Object.values(raw(SOURCES.rotation)).flatMap((r) => r.videos.map((v) => v.id)),
    ...raw(SOURCES.founders).founders.flatMap((f) => (f.picks ?? []).map((x) => x.id)),
    ...commercials,
  ].filter((x) => /^[\w-]{11}$/.test(x));
  assert.deepEqual(wanted.filter((x) => !all.has(x)), []);
  assert.equal(all.size, new Set(wanted).size);

  const unique = (l) => [...new Set(l.filter((x) => /^[\w-]{11}$/.test(x)))];
  for (const [key, list] of Object.entries(playlists)) {
    if (key !== 'commercials' && list.length) assert.deepEqual(p.C.get(key), unique(list), key);
  }
  assert.deepEqual(p.C.get('commercials'), unique([...playlists.commercials, ...commercials]));
  for (const [y, list] of Object.entries(raw(SOURCES.timeMachine))) assert.deepEqual(p.Y.get(y), unique(list), y);
  for (const [d, rows] of Object.entries(raw(SOURCES.thisDay))) {
    assert.deepEqual(p.D.get(d), unique(rows.map((r) => r.videoId ?? '')), d);
  }
  for (const [k, r] of Object.entries(raw(SOURCES.rotation))) {
    assert.deepEqual(p.R.get(k), unique(r.videos.map((v) => v.id)), k);
  }
  assert.ok(!p.C.has('thisday') && !p.C.has('all'));

  for (const row of p.rows) {
    assert.ok(row.every((field) => !/[\t\r\n]/.test(field)));
    const width = { MYMTV1: 4, S: 3, V: 5, C: 7, Y: 3, D: 3, R: 5 }[row[0]];
    assert.equal(row.length, width, row.join('|'));
    if (row[0] === 'C') assert.ok(row[5].length <= 160);
  }
  const gz = gzipSync(out.text, { level: 9 });
  assert.equal(gunzipSync(gz).toString('utf8'), out.text);
});

test('our playlists replace the source channels, keep every video and hide sound-only uploads', () => {
  const extra = {
    sections: [['videoke', 'Videoke']],
    channels: [{ key: 'mine', section: 'videoke', name: 'Mine', icon: '🎤', blurb: 'x', ids: [id(20), id(1), id(21), id(99)] }],
    videos: [[id(20), 'New', 'Song', '2024'], [id(21), 'Still', 'Picture', '2001'], [id(1), 'Repeat', 'Repeat', '1999']],
    years: { [id(2)]: '1990', [id(3)]: '1990' },
    sound: [id(21)],
    dead: [id(3)],
  };
  const before = parse(build(fixture(), 'T').text);
  const after = parse(build(fixture(), 'T', extra).text);
  assert.deepEqual([...after.C.keys()], ['mine']);
  assert.equal(after.R.size, 0);
  assert.ok(after.D.get('ads').includes(id(8)));
  for (const v of before.videos) assert.ok(after.videos.some((w) => w[1] === v[1]));
  assert.deepEqual(after.C.get('mine'), [id(20), id(1), id(21)]);
  assert.equal(after.videos.filter((v) => v[1] === id(1)).length, 1);
  assert.deepEqual(after.Y.get('2024'), [id(20)]);
  assert.deepEqual(after.Y.get('1990'), [id(2)]); // a dead video is in no year, but still findable
  assert.deepEqual(after.D.get('dead'), [id(3)]);
  assert.equal(after.Y.has('2001'), false);
  assert.deepEqual(after.D.get('sound'), [id(21)]);
});
