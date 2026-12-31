// Vesper's eyes: the morning star. A dark wine ring, inside it scarlet that glows from below, and on it an eight-pointed star, every ray folded along its middle like a cut stone, one half lit, one half in shade. Her pupil is the night it stands in, and in that night hangs the same star again, small and alive.
// Few flat shapes with clean edges, as in the other two pairs of eyes; what moves is reckoned (dawn), what stands still is painted.
import { abs, atan, cos, exp, float, floor, fract, length, max, min, mix, sin, smoothstep, step, vec2, vec3 } from 'three/tsl';
const TAU = Math.PI * 2;
// the rays: which way, how long, how broad at the root. The upright one is the longest: that is what makes it a morning star and no compass
export const RAYS = [
  [1, 0.62, 0.15],
  [3, 0.62, 0.15],
  [5, 0.62, 0.15],
  [7, 0.62, 0.15],
  [2, 0.86, 0.19],
  [6, 0.86, 0.19],
  [4, 1, 0.2],
  [0, 1, 0.2],
].map(([k, l, w]) => ({ a: (k / 8) * TAU, k, l, w }));

// Her iris is cut like a stone: straight facets, dark under the lid, lit from below. Round crescents and round lights made a cartoon of it
export function paintGaze({ g, RX, RY, oval }) {
  const poly = (color, ...p) => {
    g.beginPath();
    p.forEach(([x, y], i) => (i ? g.lineTo(x * RX, y * RY) : g.moveTo(x * RX, y * RY)));
    g.closePath();
    g.fillStyle = color;
    g.fill();
  };
  oval(g, 1);
  g.fillStyle = '#1d030a';
  g.fill();
  g.save();
  oval(g, 0.915, 0, 0, 0.895);
  g.clip();
  const l = g.createLinearGradient(0, RY * 0.6, 0, -RY * 0.95);
  l.addColorStop(0, '#3d0511');
  l.addColorStop(0.38, '#86091d');
  l.addColorStop(0.7, '#c4142b');
  l.addColorStop(1, '#ec4a3d');
  g.fillStyle = l;
  g.fillRect(-1, -1, 2, 2);
  // facets on both sides of the pupil, the left ones lit
  poly('#ff5a5038', [-0.2, 0.1], [-1, 0.42], [-1, -0.12]);
  poly('#3a03102e', [0.2, 0.1], [1, 0.42], [1, -0.12]);
  poly('#ff766238', [-0.16, -0.2], [-1, -0.3], [-0.72, -0.86]);
  poly('#ff766224', [0.16, -0.2], [1, -0.3], [0.72, -0.86]);
  // light gathers below in a blunt wedge, a thinner one lies in it
  poly('#ff6f55d0', [-0.8, -0.56], [0, -0.42], [0.8, -0.56], [0.62, -1], [-0.62, -1]);
  poly('#ffb394e0', [-0.52, -0.68], [0, -0.58], [0.52, -0.68], [0.4, -1], [-0.4, -1]);
  // the shade of the lid: two straight steps
  poly('#4a0512c0', [-1, 0.3], [0, 0.2], [1, 0.3], [1, 1.1], [-1, 1.1]);
  poly('#22030ae0', [-1, 0.46], [0, 0.38], [1, 0.46], [1, 1.1], [-1, 1.1]);
  g.restore();
}
export const NIGHT = 0.31,
  TALL = 0.52,
  EDGE = 1.45; // how far the pupil goes, in radii of the iris: an upright shard, pointed above and below (EDGE: 2 an oval, 1 a lozenge)
export const paintNight = (g, oval) => {
  oval(g, TALL * 1.08, 0, 0, NIGHT * 1.16, EDGE);
  g.fillStyle = '#170207';
  g.fill();
};
// on the cornea: one slanted pane of light above, a small lozenge below on the other side
export function paintLights(g) {
  const poly = (...p) => {
    g.beginPath();
    p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q)));
    g.closePath();
    g.fill();
    g.stroke();
  };
  g.fillStyle = g.strokeStyle = '#fffaf7';
  g.lineJoin = 'round';
  g.lineWidth = 0.007;
  poly([-0.071, 0.041], [-0.034, 0.047], [-0.027, 0.004], [-0.06, -0.004]);
  g.lineWidth = 0.003;
  poly([0.045, -0.046], [0.056, -0.06], [0.045, -0.076], [0.034, -0.06]);
}

// What lives in the stone. c: the colour so far, q: a place in radii of the iris, eye: where one looks from, sweep: the light that now and then runs across both eyes, on: how strong.
// Two rows of facets lie round the pupil, a crown and a girdle; every one is a small flat mirror with its own slant, so walking round her they light up one after the other as in a ruby that is turned. Below burn small pointed flames, embers rise from them, and a bright seam runs round the pupil.
export function lives({ c, q, t, eye, sweep, on, over, col }) {
  const lay = (paint, k) => c.assign(mix(c, paint, k.mul(on))),
    hash = (v) => fract(sin(v).mul(43758.5)),
    tri = (v) => abs(fract(v).sub(0.5)).mul(2),
    way = atan(q.x, q.y).div(TAU).add(0.5).toVar(),
    r = abs(q.x)
      .pow(2.3)
      .add(abs(q.y).pow(2.3))
      .pow(1 / 2.3)
      .toVar(),
    p = abs(q.x)
      .div(NIGHT)
      .max(1e-4)
      .pow(EDGE)
      .add(abs(q.y).div(TALL).max(1e-4).pow(EDGE))
      .pow(1 / EDGE)
      .toVar(),
    body = over(float(0.9).sub(r)).toVar();
  // the facets
  const N = 14,
    seam = tri(way.mul(N)).toVar(),
    belt = r.sub(seam.mul(0.13).add(0.56)).toVar(),
    outer = step(0, belt),
    cell = floor(way.mul(N).add(mix(float(0), float(0.5), outer)))
      .mod(N)
      .toVar(),
    a = cell
      .add(mix(float(0.5), float(0), outer))
      .div(N)
      .mul(TAU),
    slant = hash(cell.mul(12.98).add(outer.mul(7.7))).toVar();
  const shine = sin(a.add(eye.x.mul(4.2)).add(eye.y.mul(3.1)).add(t.mul(0.32)).add(slant.mul(2.6)).add(outer.mul(1.9))).toVar(),
    lit = smoothstep(0.42, 0.62, shine),
    flash = smoothstep(0.9, 0.96, shine),
    low = smoothstep(0.5, -0.7, q.y);
  c.assign(mix(c, c.mul(mix(float(0.7), float(1.24), lit).add(slant.mul(0.16))), body.mul(on)));
  lay(col('#ff8a78'), body.mul(flash).mul(0.42).mul(low.mul(0.7).add(0.3)));
  lay(col('#ffd9c8'), body.mul(sweep).mul(lit).mul(0.6));
  // their edges: hair thin, brighter below
  const wide = float(0.011),
    edge = max(
      over(wide.sub(abs(belt))),
      over(
        wide.sub(
          mix(seam, seam.oneMinus(), outer)
            .mul(r)
            .mul(Math.PI / N),
        ),
      ),
    ).toVar();
  lay(
    col('#ff9a86'),
    edge
      .mul(body)
      .mul(low.mul(0.36).add(0.07))
      .mul(over(p.sub(1.3))),
  );
  // flames: seven tongues of unequal height, an outer red one and a pale one in it
  const f = q.x.mul(3.4).add(20),
    id = floor(f),
    tall = sin(t.mul(1.5).add(hash(id.mul(3.7)).mul(6.3)))
      .mul(0.12)
      .add(sin(t.mul(2.7).add(id.mul(1.9))).mul(0.06))
      .add(hash(id.mul(5.3)).mul(0.16))
      .add(0.44),
    lean = sin(t.mul(1.1).add(id)).mul(0.12),
    up = tri(f.add(lean.mul(smoothstep(-1, -0.4, q.y)))).pow(0.8),
    fire = (k, y0) => over(up.mul(tall).mul(k).add(y0).sub(q.y));
  lay(col('#ff5a3c'), fire(1, -0.9).mul(body).mul(0.8));
  lay(col('#ffb07a'), fire(0.72, -0.94).mul(body).mul(0.9));
  lay(col('#fff0d2'), fire(0.4, -0.95).mul(body).mul(0.9));
  // the seam round the pupil, with two bright grains that run along it, one behind the other
  const run = (s, k) => exp(fract(way.mul(s).sub(t.mul(k))).mul(-7));
  lay(col('#ff6a58'), over(float(0.055).sub(abs(p.sub(1.24)))).mul(0.55));
  lay(col('#fff0e2'), over(float(0.055).sub(abs(p.sub(1.24)))).mul(run(2, 0.16).max(sweep)));
  // embers: they leave the flames, sway, glow up and go out before the lid
  for (let k = 0; k < 11; k++) {
    const h = fract(t.mul(0.09 + 0.021 * (k % 4)).add(k * 0.377)).toVar(),
      at = vec2(Math.sin(k * 2.4 + 0.7) * 0.72, h.mul(1.35).sub(0.85)).add(vec2(sin(t.mul(0.8).add(k * 1.9)).mul(0.07), 0)),
      e = abs(q.sub(at)),
      glow = sin(h.mul(Math.PI))
        .mul(
          sin(t.mul(2.1 + 0.4 * (k % 3)).add(k * 2.1))
            .mul(0.3)
            .add(0.7),
        )
        .toVar(),
      size = glow.mul(k % 3 ? 0.045 : 0.085),
      spark = k % 3 ? size.sub(e.x.mul(1.2)).sub(e.y.mul(0.8)) : size.max(1e-4).sqrt().sub(e.x.mul(1.3).sqrt()).sub(e.y.sqrt());
    lay(col(k % 2 ? '#fff2dc' : '#ffb48e'), over(spark).mul(step(0.08, glow)).mul(body));
  }
  return { p };
}
// when the star turns: most of the time it hangs still, then it goes half way round in one easy swing (0..1 within it)
export const swing = (t) => {
  const T = t.div(6.5),
    n = floor(T),
    k = smoothstep(0.78, 1, fract(T));
  return { angle: n.add(k).mul(Math.PI), open: k.mul(k.oneMinus()).mul(4) };
};
// a star that falls through the night of the pupil. g: the place in head units
export function falls(g, t, { over, col, night }) {
  const T = t.div(4.7).add(0.3),
    n = floor(T),
    h = fract(sin(n.mul(12.9898)).mul(43758.5)),
    k = fract(T).mul(5).toVar(),
    on = step(k, 1),
    dir = vec2(-0.5, -0.866),
    at = dir.mul(k.mul(0.15).sub(0.075)).add(vec2(h.sub(0.5).mul(0.03), 0)),
    d = g.sub(at),
    back = d.x.mul(dir.x).add(d.y.mul(dir.y)).negate().toVar(),
    off = abs(d.x.mul(dir.y).sub(d.y.mul(dir.x))),
    show = sin(k.min(1).mul(Math.PI)),
    tail = show.mul(0.05).add(0.003);
  night(col('#ff8a78'), over(back.div(tail).oneMinus().mul(0.0021).sub(off)).mul(step(0, back)).mul(on));
  night(col('#fff6ea'), over(back.div(tail).oneMinus().mul(0.0011).sub(off)).mul(step(0, back)).mul(on));
  night(col('#fff6ea'), over(float(0.0032).mul(show).sub(length(d))).mul(on));
}

// The star itself. g: a place measured from its middle, R: how long its rays are, long(k): how far ray k is out. Back come on, how much the place lies in it, the colour there, and h, how far out along its ray
export function dawn(g, R, long, { over, col, glow = float(0) }) {
  const on = float(0).toVar(),
    h = float(0).toVar(),
    c = col('#ffd2ba').toVar();
  for (const { a, k, l, w } of RAYS) {
    const out = long(k).toVar(),
      y = g.x
        .mul(Math.sin(a))
        .add(g.y.mul(Math.cos(a)))
        .toVar(),
      x = g.x
        .mul(Math.cos(a))
        .sub(g.y.mul(Math.sin(a)))
        .toVar(),
      len = out
        .mul(l * R)
        .max(1e-5)
        .toVar(),
      v = y.div(len).toVar(),
      wide = out
        .min(1)
        .mul(w * R)
        .toVar(),
      e = min(v.oneMinus().mul(wide).sub(abs(x)), y.add(wide.mul(0.06))),
      here = over(e).mul(step(0.04, out)).toVar();
    const tone = mix(
      mix(col(l < 0.7 ? '#ff9c82' : '#ffe7d8'), col(l < 0.7 ? '#f0394a' : '#ff8f78'), smoothstep(0.1, 0.9, v)),
      mix(col(l < 0.7 ? '#d01f38' : '#ff6a5c'), col(l < 0.7 ? '#8c0c26' : '#c81430'), smoothstep(0.1, 0.9, v)),
      step(0, x),
    );
    c.assign(mix(c, tone, here));
    h.assign(mix(h, v, here));
    on.assign(max(on, here));
  }
  c.mulAssign(glow.mul(0.4).add(1));
  return { on, h, colour: c };
}
// how it lives: every ray breathes in its own time, and now and then light runs out along all of them
export const breathes = (t) => (k) =>
  sin(t.mul(0.9 + 0.13 * (k % 3)).add(k * 1.7))
    .mul(0.07)
    .add(sin(t.mul(0.55).sub((k / 8) * TAU)).mul(0.06))
    .add(0.94);
export function hang(g, { t, R, cone, over, col }) {
  const go = swing(t),
    turn = sin(t.mul(0.21)).mul(0.07).add(go.angle).toVar(),
    q = vec2(g.x.mul(cos(turn)).sub(g.y.mul(sin(turn))), g.x.mul(sin(turn)).add(g.y.mul(cos(turn)))).toVar(),
    s = dawn(q, R, (k) => breathes(t)(k).add(cone.mul(0.1)).add(go.open.mul(0.34)), { over, col, glow: cone.max(0) });
  s.colour.assign(mix(s.colour, col('#fff4ea'), smoothstep(0.2, 0, abs(s.h.sub(fract(t.mul(0.27)).mul(3.2)))).mul(0.75)));
  return s;
}
