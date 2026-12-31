// Works the surfaces of her body, head and clothes out on all cores and keeps them: node tools/bake.mjs [--again]. The dev server and the build call it by themselves (src/girl/shapes.js says why).
// The result belongs to the exact text of the files the shapes come from; change one of them and it is made anew.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { TWINS } from './twins.mjs';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'),
  KEEP = join(ROOT, 'node_modules/.cache/shapes'),
  COST = join(KEEP, 'cost.json');
const wardrobe = (who) => (existsSync(join(ROOT, `src/girl/${who}/outfit.js`)) ? who : 'clover'); // whoever has no clothes of her own yet wears Clover's
const LEAVE = /[\\/](toon|sun|paint|face-art|iris|hair|settle|drape|eyes|mouth)\.js$/; // colours, light and hair: nothing in them changes a surface of the body or the head
export const SOURCES = () => {
  const seen = new Set(),
    go = (f) => {
      if (seen.has(f) || LEAVE.test(f)) return;
      seen.add(f);
      for (const [, q] of readFileSync(f, 'utf8').matchAll(/from '(\.[^']+)'/g)) go(resolve(dirname(f), q));
    };
  for (const f of ['head', ...new Set(['clover', ...Object.keys(TWINS)].map((who) => `${wardrobe(who)}/outfit`))]) go(join(ROOT, `src/girl/${f}.js`));
  return [...seen].sort();
};
const stampOf = () => {
  const h = createHash('sha1');
  for (const f of [...SOURCES(), fileURLToPath(import.meta.url)]) h.update(readFileSync(f));
  h.update(Object.keys(TWINS).join());
  return h.digest('hex').slice(0, 16);
};

let running = null;
export async function bake(again = false) {
  const file = join(KEEP, `${stampOf()}.bin`);
  if (!again && existsSync(file)) return file;
  if (running?.file === file) return running.done;
  const done = (async () => {
    mkdirSync(KEEP, { recursive: true });
    const n = Math.max(1, Math.min(10, availableParallelism() - 2)),
      cost = existsSync(COST) ? JSON.parse(readFileSync(COST)) : {},
      load = Array(n).fill(0),
      whose = {};
    for (const [id, ms] of Object.entries(cost).sort((a, b) => b[1] - a[1])) {
      const k = load.indexOf(Math.min(...load));
      whose[id] = k;
      load[k] += ms;
    } // the longest first, each to whoever has least to do
    const got = (
      await Promise.all(
        Array.from(
          { length: n },
          (_, me) =>
            new Promise((ok, no) => {
              const w = new Worker(fileURLToPath(import.meta.url), { workerData: { me, n, whose } });
              w.once('message', ok);
              w.once('error', no);
            }),
        ),
      )
    ).flat();
    const { pack } = await import(pathToFileURL(join(ROOT, 'src/girl/shapes.js')).href + `?${Date.now()}`);
    writeFileSync(COST, JSON.stringify(Object.fromEntries(got.map((g) => [g.id, g.ms]))));
    writeFileSync(file, pack(got));
    for (const f of readdirSync(KEEP)
      .filter((f) => f.endsWith('.bin'))
      .map((f) => join(KEEP, f))
      .filter((f) => f !== file)
      .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs) /* the newest stay: another program may just be reading one */
      .slice(6))
      rmSync(f, { force: true });
    return file;
  })();
  running = { file, done };
  done.catch(() => {
    if (running?.done === done) running = null;
  });
  return done;
}

if (!isMainThread && workerData?.whose) {
  const { me, n, whose } = workerData,
    { bakeWith, during, empty, arraysOf } = await import('../src/girl/shapes.js'),
    { createBody } = await import('../src/girl/clover/outfit.js'),
    { headGeometry, earGeometry } = await import('../src/girl/head.js'),
    out = [];
  let turn = 0;
  bakeWith((id, sign, make) => {
    const k = whose[id] ?? turn++ % n;
    if (k !== me) return empty();
    const t = performance.now(),
      g = make();
    out.push({ id, sign, ms: performance.now() - t, ...arraysOf(g) });
    return g;
  });
  const none = () => ({}),
    toon = new Proxy({ GOLD: ['#e6c06c', '#a87440'] }, { get: (o, k) => o[k] ?? none }),
    cloth = new Proxy({}, { get: () => () => {} }); // only shapes count here, not what they are painted with
  during('body', () => createBody(toon, cloth));
  during('head', headGeometry);
  during('ears', earGeometry);
  // and once more for everyone else: the same files as twins (twin.mjs does it for the page)
  const { tagOf, whoIs } = await import('./twin.mjs'),
    SHARED = /[\\/](values|pulse|build|shapes|fuse)\.js$/;
  registerHooks({
    resolve: (q, o, next) => {
      const TAG = tagOf(q) ?? (q.startsWith('.') ? tagOf(o.parentURL) : null);
      if (!TAG) return next(q, o);
      const r = next(q.replace(TAG, ''), { ...o, parentURL: o.parentURL?.replace(TAG, '') });
      return !SHARED.test(r.url) ? { ...r, url: r.url + TAG } : r;
    },
    load: (url, o, next) => {
      const TAG = tagOf(url);
      return !TAG
        ? next(url, o)
        : /[\\/]who\.js\?/.test(url)
          ? { format: 'module', shortCircuit: true, source: whoIs(TAG) }
          : { ...next(url.slice(0, -TAG.length), o) };
    },
  });
  for (const who of Object.keys(TWINS)) {
    const { createOutfit, createSuit, createBody } = await import(`../src/girl/${wardrobe(who)}/outfit.js?${who}`),
      her = await import(`../src/girl/head.js?${who}`);
    during('body', () => (createSuit ?? createOutfit ?? createBody)(toon, cloth), who);
    during('head', her.headGeometry, who);
    during('ears', her.earGeometry, who);
  }
  parentPort.postMessage(out);
}
if (isMainThread && process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const t = Date.now(),
    f = await bake(process.argv.includes('--again'));
  console.log(f, `${(readFileSync(f).length / 1e6).toFixed(1)} MB in ${Date.now() - t} ms`);
}
