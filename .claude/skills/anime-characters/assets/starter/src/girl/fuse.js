// Parts painted alike are drawn in one go. She is made of some 240 pieces, and telling the card about each of them, four times in every picture, took most of the time of the processor; what is drawn stays the same.
// All pieces of one kind lie one after another in common numbers, and every paint has only its own list of the triangles it paints.
import * as THREE from 'three/webgpu';

// what differs between pieces of the same paint, written to their points: the number of the piece, and the colour and width of its line
export function mark(geo, number, line = null, thick = 1) {
  const n = geo.attributes.position.count,
    fill = (name, v) => {
      if (geo.attributes[name]) return;
      const a = new Float32Array(n * v.length);
      for (let i = 0; i < a.length; i++) a[i] = v[i % v.length];
      geo.setAttribute(name, new THREE.BufferAttribute(a, v.length));
    };
  fill('number', [number]);
  if (line) fill('line', [line.r, line.g, line.b, thick]);
}
const kindOf = (g) =>
  Object.entries(g.attributes)
    .filter(([k]) => k !== 'line')
    .map(([k, a]) => k + a.itemSize)
    .sort()
    .join(' ');

// list: meshes that are seen and hidden together. Gives back the shorter list that takes their place in the parent; the pieces themselves are kept in fuse.pieces, for the tool that compares both
export function fuse(list) {
  const groups = new Map(),
    pools = new Map(),
    out = [];
  for (const m of list) {
    const g = m.geometry,
      fixed = !g.attributes.rank && !m.material.transparent && g.index && g.attributes.position.usage === THREE.StaticDrawUsage;
    const key = fixed ? [m.material.id, m.renderOrder, m.userData.part, m.parent.id, kindOf(g)].join('|') : m;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  }
  for (const same of groups.values())
    if (same.length > 1)
      for (const { geometry: g } of same) {
        const k = kindOf(g);
        if (!pools.has(k)) pools.set(k, { at: new Map(), n: 0 });
        const p = pools.get(k);
        if (!p.at.has(g)) {
          p.at.set(g, p.n);
          p.n += g.attributes.position.count;
        }
      }
  for (const p of pools.values()) {
    const all = [...p.at.keys()],
      names = new Map(all.flatMap((g) => Object.entries(g.attributes).map(([k, a]) => [k, a.itemSize])));
    p.attributes = [...names].map(([k, size]) => {
      const a = new Float32Array(p.n * size);
      for (const g of all) if (g.attributes[k]) a.set(g.attributes[k].array, p.at.get(g) * size);
      return [k, new THREE.BufferAttribute(a, size)];
    });
  }
  for (const same of groups.values()) {
    if (same.length === 1) {
      out.push(same[0]);
      continue;
    }
    const first = same[0],
      p = pools.get(kindOf(first.geometry)),
      index = new Uint32Array(same.reduce((n, m) => n + m.geometry.index.count, 0)),
      g = new THREE.BufferGeometry();
    let o = 0;
    for (const { geometry } of same) {
      const base = p.at.get(geometry),
        I = geometry.index.array;
      for (let i = 0; i < I.length; i++) index[o++] = I[i] + base;
    }
    for (const [k, a] of p.attributes) g.setAttribute(k, a);
    g.setIndex(new THREE.BufferAttribute(index, 1));
    const m = new THREE.Mesh(g, first.material);
    m.frustumCulled = false;
    m.renderOrder = first.renderOrder;
    m.visible = first.visible;
    m.layers.mask = first.layers.mask;
    Object.assign(m.userData, first.userData);
    const parent = first.parent;
    parent.add(m);
    for (const x of same) parent.remove(x);
    fuse.pieces.push({ whole: m, parts: same });
    out.push(m);
  }
  return out;
}
// The lines first, then what is nearest: so measured, the card is through soonest
export const inOrder = (a, b) =>
  a.groupOrder - b.groupOrder ||
  a.renderOrder - b.renderOrder ||
  (b.object.userData.inked ? 1 : 0) - (a.object.userData.inked ? 1 : 0) ||
  a.z - b.z ||
  a.id - b.id;
fuse.pieces = [];
// once more in pieces, or whole again: only to compare
fuse.apart = (on) => {
  for (const { whole, parts } of fuse.pieces) {
    const parent = whole.parent ?? parts[0].parent;
    if (!parent || !!parts[0].parent === on) continue;
    if (on) {
      for (const m of parts) {
        m.visible = whole.visible;
        m.layers.mask = whole.layers.mask;
        parent.add(m);
      }
      parent.remove(whole);
    } else {
      parent.add(whole);
      for (const m of parts) parent.remove(m);
    }
  }
};
