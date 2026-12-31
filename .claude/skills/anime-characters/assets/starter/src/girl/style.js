// A hairstyle is data: layers, and in every layer locks, each with its own measures (public/hair/<name>.json). Whoever builds it (girl/hair.js) or changes it reads the same lines.
// Measures left out of a lock come from its layer, and from the kind of the layer after that.
export const KINDS = {
  // lies on the round of the head from the crown to its tip
  shell: {
    at: 0,
    wide: 10,
    end: -0.2,
    bend: 0,
    wave: 0,
    lift: 0,
    puff: 0,
    turn: 0,
    tip: 0.6,
    taper: 0.7,
    round: 0.08,
    slant: 0,
    split: 1,
    step: 0.1,
    gap: 0.05,
    bulge: 0.04,
    thick: 0.045,
    depth: 0,
    fade: 0,
    swell: 0,
    coil: 1.2,
    stiff: 1,
  },
  // leaves the head at the temple and falls through the air
  hang: {
    at: 80,
    wide: 9,
    full: 0.16,
    end: -1.4,
    out: 0,
    bow: 0,
    fwd: 0,
    lift: 0.04,
    tip: 0.8,
    taper: 0.5,
    round: 0.08,
    slant: 0,
    split: 2,
    step: 0.15,
    gap: 0.06,
    bulge: 0.05,
    thick: 0.045,
    depth: 0,
    fade: 0,
    swell: 0,
    coil: 1.2,
    stiff: 1,
  },
  // the same, but it comes to rest on the shoulder and the chest
  drape: {
    at: 90,
    wide: 9,
    full: 0.15,
    end: -3,
    out: 0,
    land: 0.1,
    bow: 0.03,
    lift: 0.03,
    tip: 0.8,
    taper: 0.5,
    round: 0.08,
    slant: 0,
    split: 2,
    step: 0.25,
    gap: 0.06,
    bulge: 0.05,
    thick: 0.045,
    depth: 0,
    fade: 0,
    stiff: 1,
  },
  // one thin strand on the round of the head; with `on` it runs along another lock instead (beside: how far next to its middle, reach: how much of its length)
  strand: { at: 0, from: 0.5, end: -0.3, bend: 0, wave: 0, lift: 0.05, puff: 0.03, full: 0.011, beside: 1, reach: 1, stiff: 2 },
  // one thin strand that leaves the head and falls by itself, in the empty places between the locks: over the shoulder, where the clothes carry it (land), or with `fwd` down behind it
  stray: { at: -100, end: -2.4, out: 0.1, land: -0.1, bow: 0.02, wave: 1, lift: 0.03, full: 0.011, stiff: 1.6 },
};
// what a panel shows: name, smallest, largest, step
export const FIELDS = {
  at: ['Position', -180, 260, 0.5],
  wide: ['Width', 2, 24, 0.25],
  full: ['Width below', 0.004, 0.32, 0.002],
  end: ['Length', -6.4, 0.4, 0.01],
  from: ['Starts at', -4, 1.1, 0.01],
  bend: ['Bend', -30, 30, 0.25],
  wave: ['Wave', 0, 8, 0.1],
  out: ['Sideways', -0.5, 0.5, 0.005],
  fwd: ['Forward', -0.8, 0.6, 0.01],
  land: ['On the shoulder', -0.3, 0.35, 0.01],
  bow: ['Bow', -0.2, 0.2, 0.005],
  lift: ['Height above', -0.05, 0.25, 0.002],
  puff: ['Volume', 0, 0.15, 0.002],
  turn: ['Tip in / out', -0.15, 0.25, 0.002],
  curl: ['Curl in / out', -0.4, 0.4, 0.005],
  roll: ['Curl, how far', 20, 300, 5],
  swell: ['Ringlets, size', 0, 0.12, 0.002],
  coil: ['Ringlets, turns', 0.3, 4, 0.1],
  tip: ['Tip width', 0.03, 1, 0.01],
  taper: ['Narrows from', 0.1, 0.95, 0.01],
  round: ['Tip shape', 0, 1, 0.01],
  slant: ['Tip angle', -0.4, 0.4, 0.005],
  split: ['Pieces', 1, 5, 1],
  step: ['Layered', 0, 1, 0.01],
  gap: ['Slit', 0, 0.3, 0.005],
  bulge: ['Fullness', 0, 0.16, 0.002],
  depth: ['Shade', 0, 1, 0.01],
  fade: ['Tip colour', 0, 1, 0.01],
  thick: ['Thickness', 0.01, 0.12, 0.002],
  beside: ['Beside', -2, 2, 0.02],
  reach: ['Reach', 0.2, 1.4, 0.01],
  stiff: ['Stiffness', 0.4, 8, 0.1],
};
export const GROUPS = [
  ['Place', ['at', 'end', 'from', 'bend', 'out', 'fwd', 'land', 'bow', 'wave', 'beside', 'reach']],
  ['Shape', ['wide', 'full', 'lift', 'puff', 'bulge', 'thick', 'depth', 'fade']],
  ['Tip', ['tip', 'taper', 'split', 'step', 'gap', 'round', 'slant', 'turn', 'curl', 'roll', 'swell', 'coil']],
  ['Movement', ['stiff']],
];

export const full = (layer, lock) => ({ ...KINDS[layer.kind], ...layer.base, ...lock });
export const find = (style, id) => {
  for (const layer of style.layers) {
    const lock = layer.locks.find((l) => l.id === id);
    if (lock) return { layer, lock };
  }
  return null;
};
export const freshId = (style, layer) => {
  let n = 1;
  while (find(style, `${layer.id}-${n}`)) n++;
  return `${layer.id}-${n}`;
};
// a number of its own for every lock, always the same for the same name: its shade, its wave and its strands hang on it
export const seedOf = (id) => {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return ((h >>> 0) % 99991) / 99991;
};
// the same lock on the other side of her head
export const mirrored = (layer, lock) => {
  const m = { ...lock },
    back = layer.back;
  if ('at' in m) m.at = back ? 360 - m.at : -m.at;
  for (const k of ['bend', 'slant']) if (m[k]) m[k] = -m[k];
  return m;
};

export const loadStyle = async (who) => (await fetch(`${import.meta.env.BASE_URL}hair/${who}.json`, { cache: 'no-cache' })).json();
// one lock to a line, so a change can be read
export const written = (s) =>
  `{\n  "name": ${JSON.stringify(s.name)},\n  "layers": [\n${s.layers
    .map((l) => {
      const { locks, ...o } = l;
      return `    ${JSON.stringify(o).slice(0, -1)}, "locks": [\n${locks.map((k) => '      ' + JSON.stringify(k)).join(',\n')}\n    ]}`;
    })
    .join(',\n')}\n  ]\n}\n`;
