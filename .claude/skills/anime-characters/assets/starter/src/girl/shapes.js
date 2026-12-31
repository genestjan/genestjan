// The finished surfaces of her body, head and clothes, worked out once and kept. Growing them out of their formulas takes seconds and only changes when the formulas do, so tools/bake.mjs does it on all cores, the dev server and the build hand the result out as shapes.bin, and the page only reads it.
// Without that file, or where a measure is not the one it was made with (the head variants), everything is worked out here as before: the file can only save time, never change her.
import * as THREE from 'three/webgpu';

const FORM = [
  ['position', 3],
  ['normal', 3],
  ['soft', 3],
  ['aux', 4],
  ['more', 2],
  ['net', 2],
];
let place = null,
  count = 0,
  stock = null;
const hooks = {}; // hooks.make: how the bake shares the work out
export const bakeWith = (make) => {
  hooks.make = make;
};

// everything made while fn runs is counted, so the first surface of the body is always body:0
export function during(name, fn, who = globalThis.__who) {
  place = who && who !== 'clover' ? `${who} ${name}` : name;
  count = 0;
  try {
    return fn();
  } finally {
    place = null;
  }
}
// a surface: from the stock if it is there, else made
export function shape(measures, make) {
  if (!place) return make();
  const id = `${place}:${count++}`,
    sign = JSON.stringify(measures);
  if (hooks.make) return hooks.make(id, sign, make);
  const had = stock?.get(id);
  if (!had || had.sign !== sign) return make();
  stock.delete(id);
  return had.geo();
}
export const empty = () => {
  const g = new THREE.BufferGeometry();
  for (const [n, k] of FORM) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(0), k));
  g.setIndex([]);
  return g;
};

// one file: how long the list is, the list, then all numbers one after another
export function pack(list) {
  let at = 0;
  const parts = [],
    head = list.map(({ id, sign, arrays, index }) => {
      const o = { id, sign, n: arrays[0].length / 3, i: index.length, at };
      for (const a of [...arrays, index]) {
        parts.push(a);
        at += a.length;
      }
      return o;
    });
  const text = new TextEncoder().encode(JSON.stringify(head)),
    skip = 4 + Math.ceil(text.length / 4) * 4,
    out = new Uint8Array(skip + at * 4);
  new DataView(out.buffer).setUint32(0, text.length, true);
  out.set(text, 4);
  let p = skip;
  for (const a of parts) {
    out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), p);
    p += a.byteLength;
  }
  return out;
}
export const arraysOf = (g) => ({ arrays: FORM.map(([n]) => Float32Array.from(g.attributes[n].array)), index: Uint32Array.from(g.index.array) });
export async function loadShapes(from = './shapes.bin') {
  if (location.hash.includes('fresh')) return false; // #fresh: work everything out here, to compare
  try {
    const r = await fetch(from, { cache: 'no-cache' });
    if (!r.ok || !/octet/.test(r.headers.get('content-type') ?? 'octet')) return false;
    const b = await r.arrayBuffer(),
      n = new DataView(b).getUint32(0, true),
      skip = 4 + Math.ceil(n / 4) * 4;
    stock = new Map();
    for (const o of JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))))
      stock.set(o.id, {
        sign: o.sign,
        geo() {
          const g = new THREE.BufferGeometry();
          let at = skip + o.at * 4;
          for (const [name, k] of FORM) {
            g.setAttribute(
              name,
              new THREE.BufferAttribute(new Float32Array(b.slice(at, at + o.n * k * 4)), k),
            ); /* each its own memory: three.js uploads the whole buffer behind a view */
            at += o.n * k * 4;
          }
          g.setIndex(new THREE.BufferAttribute(new Uint32Array(b.slice(at, at + o.i * 4)), 1));
          return g;
        },
      });
    if (location.hash.includes('look=')) for (const k of stock.keys()) if (/(^| )(head|ears)/.test(k)) stock.delete(k);
    /* another face: only the head is different */ return true;
  } catch (e) {
    stock = null;
    console.warn('shapes.bin could not be read, she is worked out anew:', e.message);
    return false;
  }
}
