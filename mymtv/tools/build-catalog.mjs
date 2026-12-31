#!/usr/bin/env node
// Builds catalog.gz (format: ../CONTRACT.md) from the public wantmymtv.org data.
// Node 22, no npm packages.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { gunzipSync, gzipSync } from 'node:zlib';

export const BASE = 'https://wantmymtv.org/';
export const SOURCES = {
  playlists: 'public/mtv-playlists.json',
  search: 'search-index.json',
  thisDay: 'this-day.json',
  timeMachine: 'public/time-machine.json',
  rotation: 'public/rotation-playlists.json',
  founders: 'founders/founders.json',
  config: 'channels-config.js',
};
const USER_AGENT = 'MyMTV-catalogue (+https://genestjanramirez.com/mymtv/)';
const ID = /^[\w-]{11}$/;
export const MIN_VIDEOS = 100000;
export const MIN_CHANNELS = 115;

// Runs the config script in an empty context. Nothing from this realm is passed in,
// and only a string comes back out.
export function readConfig(source) {
  const context = vm.createContext(Object.create(null), {
    codeGeneration: { strings: false, wasm: false },
  });
  const run = (code) => vm.runInContext(code, context, { timeout: 5000 });
  run(`var window = {};
    var localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
    var console = { log() {}, warn() {}, error() {}, info() {}, debug() {} };`);
  run(source);
  const json = run(`JSON.stringify({
    info: window.CHANNEL_CONFIG.info,
    descriptions: window.CHANNEL_CONFIG.descriptions,
    sections: window.CHANNEL_CONFIG.sections,
    channelCommercials: window.CHANNEL_CONFIG.channelCommercials })`);
  return JSON.parse(json);
}

export function clean(value) {
  return String(value ?? '')
    .normalize('NFC')
    .replace(/[\w.%+-]+@[\w-]+(\.[\w-]+)+/g, '') // some titles hold somebody's email address
    .replace(/[\p{Cc}\s]+/gu, ' ')
    .trim();
}

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });

export function icon(value) {
  const text = clean(value);
  if (text.startsWith('<')) return '❤️'; // markup (the eurovision heart)
  const first = segmenter.segment(text)[Symbol.iterator]().next().value?.segment ?? '';
  return /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(first) ? first : '';
}

export function blurb(description) {
  const text = clean(
    String(description ?? '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\*([^*\s](?:[^*]*[^*\s])?)\*(?![\p{L}\p{N}])/gu, '$1'),
  );
  if (text.length <= 160) return text;
  const cut = text.slice(0, 158);
  const space = cut.lastIndexOf(' ');
  return (space > 0 ? cut.slice(0, space) : cut).replace(/[\s,;:.–-]+$/, '').toWellFormed() + '…';
}

function year(value) {
  return /^(\d{4})(\s*-\s*\d{4})?$/.exec(clean(value))?.[1] ?? '';
}

const DECADES = { '70s': 1970, '80s': 1980, '90s': 1990, '2000s': 2000, '2010s': 2010, '2020s': 2020 };

// The index mostly lists the year of the YouTube upload: "Vogue" says 2009. Checked against the
// time machine, a listed year inside the video's decade is right for 92 to 97% of the 2010s and
// 2020s, but for only 18% of the 2000s. So: the time machine's year, a year from before YouTube,
// a listed year from 2010 on that fits the decade, the decade itself ("1980s"), or nothing.
export function songYear(listed, known, decades) {
  if (known.length) return String(Math.min(...known));
  const y = Number(year(listed));
  if (y && y < 2005) return String(y);
  if (y >= 2010 && decades.some((d) => y >= d && y < d + 10)) return String(y);
  return decades.length === 1 ? `${decades[0]}s` : '';
}

export function splitTitle(title) {
  const match = /^(.+?)(?: - | – |: )(.+)$/.exec(clean(title));
  return match ? [match[1].trim(), match[2].trim()] : ['', clean(title)];
}

const validIds = (list) => [...new Set((list ?? []).filter((id) => ID.test(id)))];

export function toRanges(indexes) {
  const out = [];
  for (let i = 0; i < indexes.length; ) {
    let j = i;
    while (j + 1 < indexes.length && indexes[j + 1] === indexes[j] + 1) j++;
    out.push(i === j ? `${indexes[i]}` : `${indexes[i]}-${indexes[j]}`);
    i = j + 1;
  }
  return out.join(' ');
}

// Our own additions (tools/playlists/extra.json.gz): new videos, the browse categories, song years
// and the owner's playlist. Names and years come from Wikidata, MusicBrainz and the owner.
export const EXTRA = new URL('./playlists/extra.json.gz', import.meta.url);

// `sources` holds the parsed JSON files plus `config` from readConfig(); `extra` is optional.
export function build(sources, builtISO, extra = {}) {
  const { playlists, search, thisDay, timeMachine, rotation, founders, config } = sources;
  const info = config.info ?? {};
  const commercials = validIds([
    ...(playlists.commercials ?? []),
    ...Object.values(config.channelCommercials ?? {}).flatMap((c) => c.ids ?? []),
  ]);

  // Sections and channels in display order.
  const sections = Object.entries(config.sections ?? {}).map(([key, s]) => ({
    key,
    name: clean(clean(s.name).replace(/^[^\p{L}\p{N}]+/u, '')),
    channels: [...(s.channels ?? [])],
  }));
  let other = sections.find((s) => s.key === 'other');
  if (!other) {
    other = { key: 'other', name: 'OTHER CHANNELS', channels: [] };
    sections.push(other);
  }
  const placed = new Set(sections.flatMap((s) => s.channels));
  for (const key of Object.keys(playlists)) {
    if (!placed.has(key) && key !== 'commercials') other.channels.push(key);
  }
  other.channels.push('commercials');

  const channels = [];
  const seen = new Set(['all', 'thisday']);
  for (const section of sections) {
    for (const key of section.channels) {
      if (seen.has(key)) continue;
      seen.add(key);
      const ids = key === 'commercials' ? commercials : validIds(playlists[key]);
      if (!ids.length) continue;
      const d = config.descriptions?.[key];
      channels.push({
        key: clean(key),
        section: section.key,
        name: key === 'commercials' ? 'VINTAGE COMMERCIALS' : clean(info[key]?.name ?? key.toUpperCase()),
        icon: key === 'commercials' ? '📼' : icon(info[key]?.icon),
        blurb: blurb(d?.descriptionEn ?? d?.description),
        ids,
      });
    }
  }

  const years = Object.entries(timeMachine)
    .map(([y, ids]) => ({ key: clean(y), ids: validIds(ids) }))
    .filter((y) => y.ids.length)
    .sort((a, b) => a.key.localeCompare(b.key));
  const days = Object.entries(thisDay)
    .map(([day, rows]) => ({ key: clean(day), ids: validIds(rows.map((r) => r.videoId)) }))
    .filter((d) => d.ids.length)
    .sort((a, b) => a.key.localeCompare(b.key));
  const curators = Object.entries(rotation)
    .map(([key, r]) => ({
      key: clean(key),
      title: clean(r.title),
      curator: clean(r.curator),
      ids: validIds((r.videos ?? []).map((v) => v.id)),
    }))
    .filter((r) => r.ids.length);

  // Titles: search index first, then the other lists.
  const found = new Map();
  for (const row of search) {
    if (ID.test(row.id) && !found.has(row.id)) found.set(row.id, row);
  }
  const fallback = new Map();
  const offer = (id, artist, song) => {
    if (ID.test(id) && !fallback.has(id) && (clean(artist) || clean(song))) {
      fallback.set(id, [clean(artist), clean(song)]);
    }
  };
  for (const r of Object.values(rotation)) {
    for (const v of r.videos ?? []) offer(v.id, ...splitTitle(v.title));
  }
  for (const f of founders.founders ?? []) {
    for (const p of f.picks ?? []) offer(p.id, p.artist, p.song);
  }
  for (const rows of Object.values(thisDay)) {
    for (const r of rows) offer(r.videoId, r.artist, r.title);
  }

  // Video order: first appearance by channel, then the other lists, then the rest.
  const index = new Map();
  const add = (id) => {
    if (!index.has(id)) index.set(id, index.size);
  };
  for (const list of [...channels, ...years, ...days, ...curators]) list.ids.forEach(add);
  const extras = validIds([
    ...search.map((r) => r.id),
    ...(founders.founders ?? []).flatMap((f) => (f.picks ?? []).map((p) => p.id)),
  ]).filter((id) => !index.has(id));
  if (extras.length) {
    extras.forEach(add);
    // Keep it inside the 'other' section's run of C records.
    let at = channels.length;
    const after = sections.slice(sections.indexOf(other) + 1).map((s) => s.key);
    while (at > 0 && after.includes(channels[at - 1].section)) at--;
    channels.splice(at, 0, {
      key: 'extras',
      section: other.key,
      name: 'DEEP CUTS',
      icon: '💿',
      blurb: 'Videos from the catalogue that are not on any other channel.',
      ids: extras,
    });
  }

  const listsOf = (lists, value) => {
    const by = new Map();
    for (const list of lists) for (const id of list.ids) by.set(id, [...(by.get(id) ?? []), value(list)]);
    return (id) => by.get(id) ?? [];
  };
  const known = listsOf(years.filter((y) => /^\d{4}$/.test(y.key)), (y) => Number(y.key));
  const decades = listsOf(channels.filter((c) => DECADES[c.key]), (c) => DECADES[c.key]);

  // With our own playlists, the source's channels and fan playlists only supply videos.
  const sourceChannels = channels.length;
  if (extra.channels) {
    sections.length = 0;
    channels.length = 0;
    curators.length = 0;
    seen.clear();
    if (commercials.length) days.push({ key: 'ads', ids: commercials });
  }
  const own = new Map((extra.videos ?? []).filter((v) => ID.test(v[0]) && !index.has(v[0])).map((v) => [v[0], v]));
  own.forEach((_, id) => add(id));
  const listed = (ids) => validIds(ids).filter((id) => index.has(id)); // a video may have left the source
  for (const [key, name] of extra.sections ?? []) sections.push({ key: clean(key), name: clean(name), channels: [] });
  for (const c of extra.channels ?? []) {
    const ids = listed(c.ids);
    if (!ids.length) continue;
    if (seen.has(c.key)) throw new Error(`two channels called ${c.key}`);
    seen.add(c.key);
    channels.push({ key: clean(c.key), section: clean(c.section), name: clean(c.name), icon: icon(c.icon), blurb: blurb(c.blurb), ids });
  }
  const sound = listed(extra.sound);
  const hidden = new Set(sound);
  const exact = new Map(Object.entries(extra.years ?? {}).filter(([id]) => index.has(id)));
  for (const [id, , , y] of own.values()) if (!hidden.has(id)) exact.set(id, y);
  const byYear = new Map(years.map((y) => [y.key, y]));
  const dated = new Set(years.filter((y) => /^\d{4}$/.test(y.key)).flatMap((y) => y.ids));
  for (const [id, y] of exact) {
    if (!/^(19[5-9]\d|20\d\d)$/.test(y) || dated.has(id)) continue;
    if (!byYear.has(y)) byYear.set(y, { key: y, ids: [] });
    byYear.get(y).ids.push(id);
  }
  // Videos that cannot be played any more stay findable but are not offered by the year lists.
  const dead = new Set(extra.dead ?? []);
  for (const [key, y] of byYear) byYear.set(key, { ...y, ids: y.ids.filter((id) => !dead.has(id)) });
  const allYears = [...byYear.values()].filter((y) => y.ids.length).sort((a, b) => a.key.localeCompare(b.key));
  if (sound.length) days.push({ key: 'sound', ids: sound });
  const away = listed(extra.dead);
  if (away.length) days.push({ key: 'dead', ids: away }); // a found or imported song never points at one

  const untitled = [];
  const videos = [...index.keys()].map((id) => {
    if (own.has(id)) return `V\t${own.get(id).map(clean).join('\t')}`;
    const row = found.get(id);
    let artist = clean(row?.a);
    let song = clean(row?.s);
    if (row && !artist) {
      const [a, s] = splitTitle(row.t);
      if (a) [artist, song] = [a, s];
      else song ||= s;
    }
    song ||= clean(row?.t);
    if (!artist && fallback.get(id)?.[0]) [artist, song] = fallback.get(id);
    if (!artist && !song) song = fallback.get(id)?.[1] ?? '';
    if (!artist && !song) untitled.push(id);
    return `V\t${id}\t${artist}\t${song}\t${known(id).length ? songYear(row?.y, known(id), []) : exact.get(id) || songYear(row?.y, [], decades(id))}`;
  });

  const ranges = (ids) => toRanges(ids.map((id) => index.get(id)));
  const lines = [
    `MYMTV1\t${builtISO}\t${videos.length}\t${channels.length}`,
    ...sections.map((s) => `S\t${clean(s.key)}\t${s.name}`),
    ...videos,
    ...channels.map((c) => `C\t${c.key}\t${c.section}\t${c.name}\t${c.icon}\t${c.blurb}\t${ranges(c.ids)}`),
    ...allYears.map((y) => `Y\t${y.key}\t${ranges(y.ids)}`),
    ...days.map((d) => `D\t${d.key}\t${ranges(d.ids)}`),
    ...curators.map((r) => `R\t${r.key}\t${r.title}\t${r.curator}\t${ranges(r.ids)}`),
  ];
  return {
    text: lines.join('\n') + '\n',
    videoCount: videos.length,
    channelCount: channels.length,
    sourceChannels,
    untitled,
  };
}

// Throws when the result is too small to publish.
export function check({ videoCount, channelCount, sourceChannels = channelCount }, previousCount) {
  if (videoCount < MIN_VIDEOS) throw new Error(`only ${videoCount} videos (need ${MIN_VIDEOS})`);
  if (sourceChannels < MIN_CHANNELS) throw new Error(`only ${sourceChannels} channels (need ${MIN_CHANNELS})`);
  if (previousCount !== undefined && videoCount < previousCount * 0.9) {
    throw new Error(`${videoCount} videos is less than 90% of the previous ${previousCount}`);
  }
}

export function headerCount(gz) {
  const header = gunzipSync(gz).toString('utf8').split('\n', 1)[0].split('\t');
  const count = Number(header[2]);
  if (header[0] !== 'MYMTV1' || !Number.isInteger(count)) throw new Error('not a catalogue file');
  return count;
}

export function localFile(dir, path) {
  const name = basename(path);
  const hit = [join(dir, path), join(dir, name), join(dir, 'data', name), join(dir, '..', name)].find(existsSync);
  if (!hit) throw new Error(`no saved copy of ${name} under ${dir}`);
  return hit;
}

async function download(path) {
  let last;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((done) => setTimeout(done, attempt * 2000));
    try {
      const response = await fetch(new URL(path, BASE), {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(120000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.text();
    } catch (error) {
      last = error;
    }
  }
  throw new Error(`${path}: ${last.message}${last.cause ? ` (${last.cause.message})` : ''}`);
}

export async function loadSources(from) {
  const sources = {};
  for (const [key, path] of Object.entries(SOURCES)) {
    const text = from ? readFileSync(localFile(from, path), 'utf8') : await download(path);
    sources[key] = key === 'config' ? readConfig(text) : JSON.parse(text);
  }
  return sources;
}

async function main(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!['--out', '--from', '--previous'].includes(argv[i]) || argv[i + 1] === undefined) {
      throw new Error('usage: build-catalog.mjs --out <file.gz> [--from <dir>] [--previous <file.gz>]');
    }
    options[argv[i].slice(2)] = argv[i + 1];
  }
  if (!options.out) throw new Error('--out is required');
  const previous = options.previous ? headerCount(readFileSync(options.previous)) : undefined;
  const builtISO = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const extra = JSON.parse(gunzipSync(readFileSync(EXTRA)).toString('utf8'));
  const result = build(await loadSources(options.from), builtISO, extra);
  check(result, previous);
  const raw = Buffer.from(result.text, 'utf8');
  const gz = gzipSync(raw, { level: 9 });
  writeFileSync(`${options.out}.tmp`, gz);
  renameSync(`${options.out}.tmp`, options.out);
  console.log(`videos ${result.videoCount}, channels ${result.channelCount}`);
  console.log(`bytes ${raw.length} raw, ${gz.length} gzip`);
  console.log(`ids without title ${result.untitled.length}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(`build-catalog: ${error.message}`);
    process.exit(1);
  });
}
