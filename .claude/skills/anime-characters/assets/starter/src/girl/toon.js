// Light and lines: two tones with a clean edge, shade that turns to another colour instead of grey, a soft breath of colour inside each tone, ink in the colour of the part. Matt: nothing shines but glass and gold.
import * as THREE from 'three/webgpu';
import { CLAUDE, TUCKED, VESPER } from './who.js';
import { HORN } from './vesper/horns.js';
import { NIGHT, TALL, EDGE, falls, lives as ruby, breathes, dawn, hang } from './vesper/gaze.js';
import { reel } from './claude/reel.js';
import { burst, lives, spark, speaking, waiting } from './claude/gaze.js';
import { letter } from './claude/card.js';
import { danced } from './claude/mascot.js';
import {
  Discard,
  Fn,
  If,
  abs,
  atan,
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  cos,
  cross,
  dFdx,
  dFdy,
  dot,
  float,
  floor,
  fract,
  frontFacing,
  fwidth,
  length,
  max,
  min,
  mix,
  normalize,
  normalView as flatView,
  positionGeometry,
  positionView,
  positionWorld,
  screenUV,
  sign,
  sin,
  smoothstep,
  step,
  texture,
  transformNormalToView,
  int,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { SCALE, stickerArt } from './clover/stickers.js';
import { PULSE, noteOf, ripple } from './pulse.js';
import { uniform, uniformArray } from './values.js';
import { BOX } from './drape.js';
import { SLIM } from './build.js';
import { FLAT, SHAPE } from './mouth.js';
import { FRINGE } from './hair.js';
import { NETS } from './cloth.js';
import { createPaint } from './paint.js';
import { createSun } from './sun.js';
import { FACE, IRIS } from './face-art.js';
import { posed } from './arm.js';
import { DROP } from './drops.js';
import { HALO } from './jewels.js';
import { ARCH } from './mouth.js';
import { HIGH as VEINS_HIGH, veins } from './veins.js';
import { createFigure } from './figure.js';
import { earAt } from './head.js';
import { RX, RY } from './iris.js';
import { EYE, HIGH, IRIS_AT, LIDS, TILT, WIDE } from './eyes.js';

export const col = (c) => vec3(...new THREE.Color(c).toArray());
// how far the body stands under the head: the length of the neck
export const LIFT = 0,
  GHOST = [-8.62, -9.75]; // GHOST: between these heights she runs out below the cut
export const LIGHT = new THREE.Vector3(-0.5, 0.52, 0.8).normalize();
const BACK = new THREE.Vector3(0.75, 0.35, -0.6).normalize(),
  BEHIND = new THREE.Vector3(-0.6, 0.42, -0.68).normalize();
// Every colour of her hair, in one place. Light and shade of the same height go together: change hue and lightness of all at once.
export const HAIR = {
  ink: '#173a38', // the lines round it
  top: '#27857a', // at the crown, in the light
  up: '#5dbb8e', // upper half
  low: '#4cb293', // lower half
  ends: '#b4e6ac', // the last piece
  tip: '#e2f8c6',
  tipShade: '#a5dfa6', // the ends of the two free locks beside the face, which are meant to be seen
  topShade: '#1f6462', // the same four in shade
  upShade: '#348474',
  lowShade: '#2d7a78',
  endsShade: '#62b199',
  dark: '#1d4f50', // between the locks, and further down
  darkLow: '#2f6e68',
  deep: '#163c40', // the inside behind her neck
  deepLine: '#143a3e',
  stroke: '#86d3a0', // brush strokes in the light, and at the ends
  strokeEnds: '#cdf3bd',
  cool: '#3d8f9a', // the blue of the room in the shade
  shine: '#9adfab', // the painted light, and at the ends
  shineEnds: '#d9f7c8',
  core: '#dff7d2', // its brightest middle
  fine: [0.05, 0.08, 0.05], // added to some of the loose strands, so that they differ
};
// Claude: burnt orange at the crown that runs out into apricot and cream
if (CLAUDE)
  Object.assign(HAIR, {
    ink: '#5e2519',
    top: '#c9582f',
    up: '#e67d44',
    low: '#f0975a',
    ends: '#ffd09a',
    tip: '#ffe8c4',
    tipShade: '#f4b684',
    topShade: '#97402f',
    upShade: '#b9573d',
    lowShade: '#cb6d4e',
    endsShade: '#e59f73',
    dark: '#7e3328',
    darkLow: '#9c4636',
    deep: '#60271f',
    deepLine: '#4f1f19',
    stroke: '#f9ab6b',
    strokeEnds: '#ffe4ba',
    cool: '#a95c6c',
    shine: '#ffbd7e',
    shineEnds: '#ffeccb',
    core: '#fff1d6',
    fine: [0.08, 0.05, 0.02],
  });
// Vesper: black. Not one flat hole but blue-black in the light and warm black in the shade, with one cold silver band of light; every lock is kept apart by a line that is lighter than itself
if (VESPER)
  Object.assign(HAIR, {
    ink: '#050508',
    top: '#1b1b26',
    up: '#363749',
    low: '#2a2a39',
    ends: '#413f50',
    tip: '#8f1a2c',
    tipShade: '#4d0f1c',
    topShade: '#0e0e15',
    upShade: '#15151e',
    lowShade: '#13131b',
    endsShade: '#1b1a23',
    dark: '#0a0a10',
    darkLow: '#0f0f16',
    deep: '#08080c',
    deepLine: '#040406',
    stroke: '#474758',
    strokeEnds: '#5a5768',
    cool: '#232c44',
    shine: '#777d98',
    shineEnds: '#5f6076',
    core: '#bcc3da',
    fine: [0.03, 0.03, 0.045],
  });
export const over = (x) => {
  const w = fwidth(x).max(1e-5);
  return smoothstep(w.mul(-0.7), w.mul(0.7), x);
};
export const line = (x, wide) => {
  const w = fwidth(x).max(1e-5);
  return smoothstep(w, 0, abs(x).sub(max(float(wide), w.mul(0.4))));
};

// The light stands still round her; the camera goes round. A second light from behind keeps the same side bright from there too, so light and shade never change places.
const fractOf = (x) => x - Math.floor(x);
const earMid = (t) => earAt(t, 0).y,
  EARWAY = (() => {
    const a = earMid(0),
      m = earMid(0.5) - a,
      e = earMid(1) - a;
    return [4 * m - e, 2 * e - 4 * m];
  })(); // how the middle line of an ear rises, from its root to its point
export function createToon(cloth) {
  const U = {
    stir: uniform(0) /* how much she is being turned, and a little while after */,
    sweep: uniform(0) /* how far the light on her glasses has run meanwhile, in rounds */,
    word: uniform(new THREE.Vector2(200, 1)) /* Claude's words: claude/gaze.js, toBeat */,
    work: uniform(0) /* Claude's eyes: 0 her burst, 1 the words she is at work with (claude/gaze.js) */,
    px: uniform(1e-3),
    view: uniform(1) /* how much of her fills the height of the picture */,
    breath: uniform(0),
    pair: uniform(1) /* which earrings: 1 the crescent, 0 the card */,
    lean: uniform(new THREE.Vector3()) /* she leans over as a whole, from the knees: which way (x, z) and how far (y, as an angle) */,
    body: uniform(new THREE.Vector2()),
    head: uniform(new THREE.Vector3()),
    eye: uniform(new THREE.Vector3(0, 0, 14)),
    ink: uniform(0.01),
    gaze: uniform(new THREE.Vector2()),
    lid: uniform(new THREE.Vector2()),
    low: uniform(new THREE.Vector2()),
    glad: uniform(0),
    lipA: uniform(new THREE.Vector4(SHAPE.y, SHAPE.bow, FLAT, SHAPE.tilt)),
    lipB: uniform(new THREE.Vector4(SHAPE.half, 0, 0, 0)),
    blush: uniform(0),
    nod: uniform(0) /* how far she looks down */,
    drop: uniformArray(
      Array.from({ length: DROP.joints * 2 }, () => new THREE.Vector4()),
      'vec4',
    ) /* the joints of her earrings, left and right (drops.js) */,
    puff: uniform(0) /* her cheeks full of air */,
    rank: uniform(0.2),
    raised: uniform(0) /* how far her right arm is up */,
    glow: uniform(0.5),
    close: uniform(0),
    alive: uniform(0.6),
    swing: uniform(0),
    beat: uniform(1),
    pupil: uniform(1),
    sign: uniform(new THREE.Vector2()) /* the clover in her eyes: how far it has opened, how far it is turned */,
    time: uniform(0),
    key: uniform(LIGHT.clone()),
    lead: uniform(new THREE.Vector4(0, 14, 0.25, 0.25)),
    pick: uniform(-1),
    dim: uniform(0),
    toward: uniform(new THREE.Vector2()),
    dot: uniform(new THREE.Vector2()),
    slope: uniform(new THREE.Vector4()),
    wide: uniform(new THREE.Vector2()),
  };
  const vessels = veins(),
    figure = createFigure();
  Object.assign(U, {
    jig: {
      a: uniform(new THREE.Vector4()),
      arms: uniform(new THREE.Vector2()),
      legs: uniform(new THREE.Vector2()),
      eyes: uniform(1),
      look: uniform(0),
    } /* the dance of Claude's mascot over her head (claude/mascot.js) */,
    bloom: uniform(0) /* 1 while only what glows is drawn (../bloom.js) */,
    halo: uniform(new THREE.Vector4()) /* the halo: how far it is turned, how it leans to the side and to the front, how high it floats */,
    ghost: uniform(1) /* 1: she ends at the cut; 0: all of her is seen, while one works on her figure */,
    crownAt: uniform(HALO.at.clone()),
    crownUp: uniform(new THREE.Vector3(0, Math.cos(HALO.lean), Math.sin(HALO.lean))),
    crownFace: uniform(0.55) /* where the halo she wears has its middle, which way is up for it, and how far its clovers turn that way */,
    freckle: uniform(1),
    shiny: uniform(1) /* how much a halo glows: a broad one less, or it is only a white patch */,
    worn: uniform(1) /* one halo draws itself in before the next one opens */,
  });
  const L = vec3(...LIGHT.toArray()),
    H = vec3(...BEHIND.toArray()),
    B = vec3(...BACK.toArray()),
    aux = attribute('aux', 'vec4'),
    more = attribute('more', 'vec2'),
    P = positionGeometry,
    ARMS = { shoulder: 1, arm: 1, hand: 1, left: 1 },
    armed = (b) => b.material?.userData.arm,
    turned = (name) => Fn((b) => normalize(armed(b) ? posed(armed(b), attribute(name, 'vec3'), true).toVarying() : attribute(name, 'vec3')))(),
    N = turned('soft'),
    T = turned('normal') /* what moves with her arms takes the light where it is, not where it was built */,
    normalView = Fn((b) => (armed(b) ? transformNormalToView(T) : flatView))(),
    eye = normalize(cameraPosition.sub(positionWorld));
  // the head turns on the neck; hair and neck follow less and less further down
  let mode = 'head';
  const headed = (p) => {
    const w = smoothstep(-1.62, -0.98, p.y),
      a = U.head.mul(w),
      q = p.sub(vec3(0, -1.1, -0.1)),
      s = sin(a),
      c = cos(a),
      x = q.x.mul(c.x).add(q.z.mul(s.x)),
      z = q.z.mul(c.x).sub(q.x.mul(s.x)),
      y = q.y.mul(c.y).add(z.mul(s.y)),
      z2 = z.mul(c.y).sub(q.y.mul(s.y));
    return vec3(x.mul(c.z).sub(y.mul(s.z)), y.mul(c.z).add(x.mul(s.z)), z2).add(vec3(0, -1.1, -0.1));
  };
  // her weight goes slowly from one foot to the other: the feet stay, the hips and all above them drift, the shoulders turn a little
  const drift = (p) => {
    const w = smoothstep(-12, -5.6, p.y),
      a = U.body.y.mul(smoothstep(-5.5, -2, p.y));
    return vec3(
      p.x.add(p.z.mul(a)).add(U.body.x.mul(w)),
      p.y.add(
        p.x
          .mul(U.body.x)
          .mul(-0.16)
          .mul(smoothstep(-8.5, -5.8, p.y)),
      ),
      p.z.sub(p.x.mul(a)),
    );
  };
  const FOOT = vec3(0, -8.6, 0); // what she leans over from
  // an earring: the ring sits in the ear, everything under it goes along the joints of its chain
  // Claude's: the burst in the crescent goes round like a small wheel, a little on with every note
  const wheel = (o) => {
    if (!TUCKED) return o;
    const l = Math.hypot(0.9, 0.72),
      s = sign(P.x),
      F = vec3(s.mul(0.9 / l), 0, 0.72 / l),
      R = vec3(F.z, 0, F.x.negate()),
      y = o.y.add(DROP.top + DROP.seg + 0.122),
      x = dot(o, R),
      z = dot(o, F),
      on = step(length(vec2(x, y)), 0.0895)
        .mul(step(0.0015, z))
        .mul(
          U.pair,
        ) /* only in the pair that has the crescent: at the card it took hold of the clasp and crushed it into a dark rag over the picture */,
      w = U.time.mul(0.9).add(PULSE.cone.mul(0.35)).mul(s).mul(on),
      c = cos(w),
      n = sin(w),
      x1 = x.mul(c).sub(y.mul(n)),
      y1 = x.mul(n).add(y.mul(c));
    return o.add(R.mul(x1.sub(x))).add(vec3(0, y1.sub(y), 0));
  };
  const hung = (p) => {
    const H = vec3(...DROP.hook.toArray()).mul(vec3(sign(p.x), 1, 1)),
      q0 = wheel(p.sub(H)),
      d = q0.y.negate().sub(DROP.top).toVar(),
      base = step(p.x, 0).mul(DROP.joints).toVar(),
      tw = U.drop
        .element(int(base))
        .w.mul(smoothstep(0, 0.3, d))
        .toVar() /* it turns a little about its chain */,
      q = vec3(q0.x.mul(cos(tw)).add(q0.z.mul(sin(tw))), q0.y, q0.z.mul(cos(tw)).sub(q0.x.mul(sin(tw)))).toVar(),
      k = d
        .div(DROP.seg)
        .floor()
        .clamp(0, DROP.joints - 2)
        .toVar(),
      at = (j) => U.drop.element(int(base.add(j))).xyz,
      A = at(k).toVar(),
      D = normalize(
        at(k.add(1))
          .sub(A)
          .add(vec3(0, -1e-5, 0)),
      ).toVar(),
      side = headed(H.add(vec3(q.x, 0, q.z)))
        .sub(headed(H))
        .toVar(),
      flat = side.sub(D.mul(dot(side, D))).toVar();
    return mix(headed(p), A.add(D.mul(d.sub(k.mul(DROP.seg)))).add(flat.mul(length(side).div(length(flat).max(1e-5)))), step(1e-4, d)).add(
      figure.U.hook.mul(vec3(sign(p.x), 1, 1)),
    );
  };
  // the halo: it floats, sways a little about its own axis, and its clovers and leaves fold up to buds and open again, one after the other round the ring; when the clover opens in her eyes they all open. seat: where a leaf is hinged, and its turn (under 0: does not move)
  const afloat = (p) => {
    const seat = attribute('seat', 'vec4'),
      C = seat.xyz,
      M = U.crownAt,
      Y = U.crownUp,
      out = normalize(
        C.sub(M)
          .div(length(C.sub(M)).max(1e-3))
          .add(Y.mul(U.crownFace)),
      ),
      turnOf = seat.w.floor(),
      own = seat.w.sub(turnOf).mul(0.75).toVar() /* the leaves of one clover open one after the other */,
      note = noteOf(fract(turnOf.mul(0.25).add(0.05))).toVar() /* every clover of it has its pitch, and is thrown open by its notes */,
      beat = U.time
        .mul(0.62)
        .sub(turnOf.div(8).mul(Math.PI * 2))
        .sub(own),
      o1 = max(smoothstep(-0.5, 0.25, sin(beat)), smoothstep(0, 0.6, max(U.sign.x, PULSE.burst)))
        .max(note.mul(0.85))
        .toVar(),
      o = o1.add(sin(o1.mul(Math.PI)).mul(o1).mul(0.22)).toVar() /* a little too far, then back */,
      q = p.sub(C),
      h = dot(q, out).toVar(),
      d = q.sub(out.mul(h)).toVar(),
      r = length(d).max(1e-6).toVar(),
      a = o.oneMinus().mul(1.22).toVar(),
      k = mix(float(0.62), float(1), o).mul(note.mul(0.2).add(1)),
      folded = C.add(
        d
          .div(r)
          .mul(r.mul(cos(a)).sub(h.mul(sin(a))))
          .add(out.mul(r.mul(sin(a)).add(h.mul(cos(a)))))
          .mul(k),
      ),
      p1 = mix(p, folded, step(0, seat.w)).sub(M).toVar();
    const about = (v, k, w) =>
        v
          .mul(cos(w))
          .add(cross(k, v).mul(sin(w)))
          .add(k.mul(dot(k, v)).mul(cos(w).oneMinus())),
      way = mix(float(1), float(-0.55), step(seat.w, -1.5).mul(step(-2.5, seat.w))) /* the fine inner ring turns the other way */,
      r1 = about(p1, Y, U.halo.x.mul(way)).toVar(),
      r2 = about(about(r1, vec3(0, 0, 1), U.halo.y), vec3(1, 0, 0), U.halo.z);
    const alone = step(seat.w, -2.5).mul(
      sin(U.time.mul(0.9).add(dot(C, vec3(5, 3, 4))))
        .mul(0.026)
        .add(noteOf(fract(dot(C, vec3(5, 3, 4)))).mul(0.05)),
    ); /* -3: a piece that hovers for itself */
    return r2
      .add(Y.mul(alone))
      .mul(U.worn)
      .mul(PULSE.thump.mul(0.035).add(1))
      .add(M)
      .add(vec3(0, U.halo.w, 0));
  };
  // her cheeks when she blows them up: two soft rounds beside the mouth; glasses and all that lies there go with them
  const blown = (p) => {
    const x = abs(p.x).sub(0.35).div(0.2),
      y = p.y.add(0.655).div(0.185),
      k = x
        .mul(x)
        .add(y.mul(y))
        .negate()
        .exp()
        .mul(smoothstep(0, 0.3, p.z))
        .mul(U.puff);
    return p.add(vec3(p.x.div(0.3).clamp(-1, 1).mul(0.9), 0, 0.24).mul(k.mul(TUCKED ? 0.062 : 0.125)));
  };
  const kindOf = (net) =>
      ARMS[mode] || net === 'cuff'
        ? 'arm'
        : mode === 'glass' || mode === 'pin' || mode === 'horn' || mode === 'halo'
          ? 'head'
          : mode === 'body'
            ? 'body'
            : null,
    shaped = (net, p) => (mode === 'ring' ? p : figure.bend(p, kindOf(net))); // figure.js: her measures
  // An earring on the far side hangs outside of her long lock. From across her face only its thin gold edge would show in the slit between two locks, like something caught there: it draws in to the ear before that, while the lock still covers it
  const besideIt = () => dot(normalize(vec3(sign(P.x), 0, -0.25)), normalize(vec3(U.eye.x, 0.0001, U.eye.z)));
  // Vesper's: seen from her face they hang behind the jaw, in the open space before her long hair; from the side they hang outside on it. Between the two they are drawn in, while a lock covers them anyway
  const inFront = () => step(besideIt(), 0.075);
  const seenAt = (q) => {
    if (VESPER) {
      const H = vec3(...DROP.hook.toArray()).mul(vec3(sign(P.x), 1, 1)),
        k = max(smoothstep(0.06, 0.0, besideIt()), smoothstep(0.26, 0.36, besideIt()).mul(smoothstep(-0.8, -0.6, normalize(U.eye).z)));
      return mix(
        H.mul(vec3(0.6, 1, 1)).add(vec3(0, 0.35, 0)) /* drawn in, it is nowhere: inside her head */,
        mix(q, mix(headed(P), q, 0.18), inFront()),
        k,
      ).add(vec3(sign(P.x).mul(-0.31), -0.04, 0.16).mul(inFront()).mul(k));
    }
    if (!TUCKED) return q;
    const H = vec3(...DROP.hook.toArray()).mul(vec3(sign(P.x), 1, 1)),
      k = smoothstep(-0.6, -0.47, dot(normalize(vec3(sign(P.x), 0, -0.25)), normalize(vec3(U.eye.x, 0.0001, U.eye.z))));
    return mix(H, q, k);
  };
  const place = (net, p0) => {
    const p = drift(
        shaped(
          net,
          net
            ? cloth.bend(net, p0, { many: net === 'back' || net === 'tail' || net === 'fall' || net === 'cuff' })
            : ARMS[mode]
              ? posed(mode, p0)
              : mode === 'body'
                ? p0
                : mode === 'ring'
                  ? seenAt(hung(p0))
                  : mode === 'halo'
                    ? headed(CLAUDE ? danced(p0, U, U.jig, noteOf) : afloat(p0))
                    : headed(
                        mode === 'glass' || mode === 'pin' || mode === 'horn'
                          ? mode === 'glass'
                            ? p0.add(vec3(0, 0.045, 0.05).mul(U.puff)) /* her cheeks push them up */
                            : p0
                          : blown(mode === 'ear' ? figure.ear(p0) : p0),
                      ),
        ),
      ),
      up = smoothstep(-4.4, -2.4, p.y),
      ribs = smoothstep(-1.3, -2.1, p.y).mul(up),
      q = p
        .add(vec3(p.x.mul(0.011).mul(ribs), up.mul(0.022), p.z.add(0.35).mul(0.034).mul(ribs)).mul(U.breath))
        .sub(FOOT)
        .toVar(),
      k = vec3(U.lean.z, 0, U.lean.x.negate()),
      co = cos(U.lean.y),
      si = sin(U.lean.y);
    return q
      .mul(co)
      .add(k.cross(q).mul(si))
      .add(k.mul(k.dot(q)).mul(co.oneMinus()))
      .add(FOOT);
  }; // breathing in, her ribs grow wide and deep and her shoulders and head are lifted
  // the lamp goes along with whoever looks, a little behind: so the shades wander over her as one goes round (main.js)
  const bright = (n = N) => max(dot(n, U.key), dot(n, vec3(0.93, 0.36, 0.06)).sub(0.72)),
    tone = (n = N, edge = 0.1) => over(bright(n).sub(edge));

  // ---- Which lock lies over which. Two locks that lie on each other also run a little into each other, more so when they swing; where they do, the border is a torn edge without a line. So every lock has a rank (hair.js), and what counts for hiding is not where it is but where it would be a little nearer to the eye by its rank: the outer one covers the inner one whole, with its own clean end and its ink line. Only the depth changes, never the picture of the lock itself, and only on the side of her one looks at.
  // Her ears and what hangs from them come out between two locks and lie on the hinder one: they are put before it in the same way, on the side one looks from.
  // The same small step nearer for what always lies on her hair: ears, earrings, the pin, and her hand and forearm while they are raised. It only decides what is nearly equal; that they really lie outside is the work of cloth.js (solids, cover).
  // U.rank: the highest rank any lock has now (index.js); these come after all of them.
  const EARLY = { ear: 1, ring: 1, pin: 1, hand: 1, arm: 1, horn: 1 },
    onSide = () => smoothstep(-0.1, 0.25, dot(normalize(vec3(sign(P.x), 0, -0.25)), normalize(vec3(U.eye.x, 0.0001, U.eye.z)))),
    before = () =>
      mode === 'ear'
        ? onSide()
            .mul(smoothstep(0.1, 0.32, aux.w))
            .mul(0.14)
        : mode === 'ring'
          ? (VESPER ? inFront().oneMinus() : float(1))
              .mul(
                TUCKED
                  ? onSide()
                      .oneMinus()
                      .mul(
                        -0.5,
                      ) /* her ears lie under her hair: seen from her face the back of an earring lies behind the locks there, not between them */
                  : float(0),
              )
              .add(
                onSide()
                  .mul(
                    mix(
                      TUCKED
                        ? U.rank
                            .add(0.03)
                            .add(
                              smoothstep(0.3, 0.5, dot(normalize(vec3(sign(P.x), 0, -0.25)), normalize(vec3(U.eye.x, 0.0001, U.eye.z)))).mul(0.2),
                            ) /* from the side it lies on her hair whole, also while the locks swing */
                        : float(0.14),
                      TUCKED
                        ? U.rank
                            .add(0.03)
                            .add(smoothstep(0.3, 0.5, dot(normalize(vec3(sign(P.x), 0, -0.25)), normalize(vec3(U.eye.x, 0.0001, U.eye.z)))).mul(0.2))
                        : U.rank.add(0.03),
                      smoothstep(0.045, 0.085, float(DROP.hook.y).sub(P.y)),
                    ),
                  )
                  .mul(
                    TUCKED
                      ? smoothstep(DROP.top + DROP.seg - 0.2, DROP.top + DROP.seg - 0.06, float(DROP.hook.y).sub(P.y))
                          .mul(1.15)
                          .sub(
                            0.15,
                          ) /* her ear is under her hair, and so are the hook and the first links; the last ones come out of it, and the card hangs before the locks as a whole: cut across its picture it looked broken */
                      : float(1),
                  ) /* the ring itself is as near as the ear, so the ear hides the half behind it */,
              )
          : mode === 'horn'
            ? /* free of her hair but for the root: no lock may be drawn over it */ smoothstep(
                -0.15,
                0.25,
                dot(normalize(vec3(sign(P.x), 0.4, 0.1)), normalize(U.eye)),
              )
                .mul(smoothstep(0.2, 0.32, length(vec3(abs(P.x), P.y, P.z).sub(vec3(...HORN.base.toArray())))))
                .mul(U.rank.add(0.04))
            : mode === 'pin'
              ? smoothstep(-0.1, 0.3, dot(normalize(vec3(-0.62, 0.45, 0.62)), normalize(U.eye))).mul(U.rank.add(0.04))
              : U.raised.mul(U.rank.add(0.06)).mul(mode === 'arm' ? smoothstep(-3.98, -5.3, P.y) : float(1));
  const HAIRY = { front: 1, fall: 1, back: 1, fine: 1 },
    rise = (net) =>
      !net && EARLY[mode]
        ? before()
        : HAIRY[net]
          ? attribute('rank', 'float')
              .mul(smoothstep(0.06, 0.4, aux.y))
              .mul(smoothstep(-0.12, 0.35, dot(normalize(vec3(P.x, 0.0001, P.z.add(0.3))), normalize(U.eye))))
          : float(0);
  const over3 = (net, m) => {
    if (HAIRY[net] || (!net && EARLY[mode])) {
      const near1 = rise(net);
      /* asked here and not inside: the function runs only when the shader is made, and by then the mode is another one, so for a long time nothing but the hair had this step */ m.vertexNode =
        Fn(() => {
          const v = positionView,
            c = cameraProjectionMatrix.mul(vec4(v, 1)).toVar(),
            q = cameraProjectionMatrix.mul(vec4(v.xy, v.z.add(near1), 1)).toVar();
          return vec4(c.xy, q.z.div(q.w).mul(c.w), c.w);
        })();
    }
    return m;
  };
  const depthOf = (net) => positionView.z.negate().sub(HAIRY[net] || (!net && EARLY[mode]) ? rise(net).toVarying() : 0);
  // Below the cut of the portrait she is not there: she runs out into the room like a ghost. The room behind her is drawn once by itself (behind, main.js), and there her cloth takes on its colour; so nothing of her inside shows through, as it would if she were made transparent.
  const behind = new THREE.RenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }),
    low = (net) => mode === 'body' || net === 'tail' || net === 'cuff',
    gone = () => smoothstep(GHOST[0], GHOST[1], positionWorld.y).mul(U.ghost);
  const material = (net, fn, opt = {}) => {
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, ...opt.set });
    if (ARMS[mode]) m.userData.arm = mode;
    m.positionNode = place(net, P);
    over3(net, m);
    const kind = kindOf(net),
      marked = HAIRY[net] || ['ring', 'pin', 'horn', 'halo', 'glass'].includes(mode) || opt.sun === false ? null : figure.mark(P, kind).toVarying(),
      glow = opt.glow ?? 0.12;
    // glow: how much of what is bright in it blooms. While that is drawn everything else is black, so it hides what lies behind it
    const fade = low(net),
      tucked = TUCKED && mode === 'ring';
    m.colorNode = Fn(() => {
      const c = (opt.sun === false ? vec3(fn()) : sun.shine(vec3(fn()).toVar(), T, opt.sun)).toVar();
      if (tucked) {
        /* where it comes out of her hair the lock above lies in its shade upon it */ const d = float(DROP.hook.y)
          .sub(P.y)
          .add(sin(P.z.mul(34)).mul(0.012));
        c.mulAssign(mix(vec3(0.5, 0.33, 0.36), vec3(1), smoothstep(0.375, 0.381, d)));
      }
      if (marked) c.assign(mix(c, mix(c, vec3(0.3, 1, 0.62), 0.6).add(vec3(0.06, 0.22, 0.13)), marked.mul(figure.pulse)));
      const top = max(c.x, max(c.y, c.z)),
        end = (x) => (fade ? mix(x, texture(behind.texture, screenUV).rgb.mul(U.bloom.oneMinus()), gone()) : x);
      return end(
        mix(
          c,
          c
            .mul(smoothstep(opt.from ?? 0.62, (opt.from ?? 0.62) + 0.5, top))
            .mul(
              opt.glow === undefined ? smoothstep(0.12, 0.4, top.sub(min(c.x, min(c.y, c.z)))).mul(1.6) : float(1),
            ) /* cloth: only its gold and its jade, not the white */
            .mul(glow)
            .min(1.6),
          U.bloom,
        ),
      );
    })();
    return m;
  };
  // ---- What hangs in front throws its shade on what lies behind it. The hair is drawn once more beforehand, only how near it is; every point then looks a little way toward the light and asks whether hair stands there in front of it.
  // It is asked anew in every picture, so the shade has the exact outline of the lock that throws it and goes with it.
  // Red: the hair alone, for its shade. Green: all of her, for the sun.
  const near = new THREE.RenderTarget(4, 4, {
      type: THREE.FloatType,
      format: THREE.RGFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    }),
    fore = new THREE.Scene(),
    sun = createSun(near);
  fore.background = new THREE.Color(0, 0, 0);
  const nearness = (net, hair = 1) => {
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
    m.positionNode = place(net, P);
    over3(net, m);
    const d = depthOf(net).reciprocal();
    m.colorNode = low(net)
      ? Fn(() => {
          gone().greaterThan(0.6).discard();
          return vec3(d.mul(hair), d, 0);
        })()
      : vec3(d.mul(hair), d, 0);
    return m;
  };
  const behindHair = (gap = 0.035, far = 1.4, of = 'r', net = null) => {
    const z = depthOf(net),
      n = normalView,
      lean = dot(n.xy.mul(-1), U.slope.xy)
        .div(max(abs(n.z), 0.12))
        .max(0)
        .mul(U.slope.z)
        .min(0.35),
      at = screenUV.add(U.toward);
    let sum = float(0);
    for (const [x, y] of [
      [-0.75, -0.25],
      [0.25, -0.75],
      [0.75, 0.25],
      [-0.25, 0.75],
    ]) {
      const d = z.sub(
        texture(near.texture, at.add(vec2(x, y).mul(U.dot)))
          .level(0)
          [of].max(1e-4)
          .reciprocal(),
      );
      sum = sum.add(step(lean.add(gap), d).mul(step(d, far)));
    }
    return sum.mul(0.25);
  };
  // The same for cloth and the neck, with a soft edge: many looks, strewn over a small round. The hair also throws a second, longer shade, as it hangs further off.
  const softShade = () => {
    const z = positionView.z.negate(),
      n = normalView,
      look = (of, k, r, gap, far) => {
        const lean = dot(n.xy.mul(-1), U.slope.xy)
          .div(max(abs(n.z), 0.12))
          .max(0)
          .mul(U.slope.z)
          .mul(k)
          .min(0.35);
        let sum = float(0);
        for (let i = 0; i < 8; i++) {
          const a = i * 2.4 + 0.4,
            q = Math.sqrt((i + 0.5) / 8),
            d = z.sub(
              texture(
                near.texture,
                screenUV.add(U.toward.mul(k)).add(
                  vec2(Math.cos(a) * q, Math.sin(a) * q)
                    .mul(U.wide)
                    .mul(r),
                ),
              )
                .level(0)
                [of].max(1e-4)
                .reciprocal(),
            );
          sum = sum.add(smoothstep(lean.add(gap), lean.add(gap + 0.03), d).mul(step(d, far)));
        }
        return sum.div(8);
      };
    return max(look('g', 1, 1.5, 0.07, 1.6), look('r', 2.6, 2.6, 0.1, 1.7).mul(0.85));
  };
  // Only gold and drawn lines of light shine, never the cloth itself: bands of light on silk, leather and tights were too much. way: how the light lies across it, per: how many lights to a unit, turn: how far they slide when one goes round her, pace: how fast they creep by themselves, soft and hard: half the width of the broad and of the narrow light, dim and flash: how strong these two are
  const GLEAM = {
    metal: {
      way: [0.3, 0.42, 0.22],
      per: 1.1,
      turn: 0.38,
      pace: 0.008,
      soft: 0.11,
      hard: 0.03,
      dim: 0.5,
      flash: 0.8,
      tint: '#ffe9a8',
      white: '#fffbea',
    },
    thread: {
      way: [0.8, 0.5, 0.35],
      per: 1.3,
      turn: 0.45,
      pace: -0.016,
      soft: 0.08,
      hard: 0.02,
      dim: 0.32,
      flash: 0.55,
      tint: '#fbdc8c',
      white: '#fff2c2',
    },
  };
  let piece = 0; // no two pieces have their lights at the same place or creep equally fast
  const gleam = (kind, p, id = 0) => {
    const g = GLEAM[kind],
      own = typeof id === 'number' ? float(fractOf(id * 0.618)) : fract(id.mul(0.618)),
      x = dot(p, vec3(...g.way))
        .add(dot(eye, vec3(0.85, 0.5, 0.35)).mul(g.turn))
        .add(U.time.mul(own.mul(0.6).add(0.7).mul(g.pace)))
        .mul(g.per)
        .add(own.mul(3)),
      q = abs(fract(x).sub(0.5)),
      r = abs(fract(x.add(0.17)).sub(0.5));
    return vec2(over(q.sub(0.5 - g.soft)).mul(g.dim), max(over(q.sub(0.5 - g.hard)), over(r.sub(0.5 - g.hard * 0.45))).mul(g.flash));
  };
  const shone = (c, kind, p, id, k) => {
    const g = gleam(kind, p, id);
    return mix(mix(c, col(GLEAM[kind].tint), g.x.mul(k)), col(GLEAM[kind].white), g.y.mul(k));
  };
  // the narrow dark seam all round whatever lies on top, also on the side of the light: there no light gets in between
  const seam = (gap = 0.045, net = null) => {
    const z = depthOf(net),
      r = U.slope.w;
    let sum = float(0);
    for (const [x, y] of [
      [1, 0.3],
      [-0.3, 1],
      [-1, -0.3],
      [0.3, -1],
    ]) {
      const d = z.sub(
        texture(near.texture, screenUV.add(vec2(x, y).mul(U.wide)))
          .level(0)
          .r.max(1e-4)
          .reciprocal(),
      );
      sum = max(sum, step(max(gap, float(r).div(max(abs(normalView.z), 0.15))), d).mul(step(d, 1.4)));
    }
    return sum;
  };
  // Parts painted alike share one shader; what differs, the number of the piece and the colour and width of its line, comes with its points (fuse.js, mark). One shader for every part took most of the start.
  const PIECE = attribute('number', 'float').toVarying().setInterpolation('flat'),
    LINE = attribute('line', 'vec4').xyz.toVarying().setInterpolation('flat'),
    THICK = attribute('line', 'vec4').w,
    once = new Map(),
    shared = (name, make) => {
      const k = `${name} ${mode}`;
      if (!once.has(k)) once.set(k, make());
      return once.get(k);
    };
  const dark = (c) => c.mul(U.bloom.oneMinus());
  const lines = (net) =>
    shared(`ink ${net}`, () => {
      const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide });
      m.positionNode = place(net, P.add(attribute('normal', 'vec3').mul(U.ink.mul(THICK).mul(more.y.min(1)))));
      over3(net, m);
      const fade = low(net);
      m.colorNode = Fn(() => {
        const c = dark(sun.burn(LINE));
        return fade ? mix(c, texture(behind.texture, screenUV).rgb.mul(U.bloom.oneMinus()), gone()) : c;
      })();
      return m;
    });
  const inkOf = (net, color, k = 1) => {
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide });
    m.positionNode = place(net, P.add(attribute('normal', 'vec3').mul(U.ink.mul(k).mul(more.y.min(1)))));
    over3(net, m);
    m.colorNode = Fn(() => dark(sun.burn(col(color))))();
    return m;
  };

  // ---- skin, with the warm red seam between light and shade
  const SKIN = CLAUDE ? '#ffe7d4' : '#fbe6da',
    DEEP = CLAUDE ? '#dd927e' : '#d58f8a',
    skinTone = (t) => {
      const g = grain(P),
        c = mix(col(CLAUDE ? '#f0b59d' : '#e9b3a8'), col(SKIN), t).add(vec3(0.03, -0.05, -0.05).mul(t.mul(t.oneMinus()).mul(4)));
      return c.mul(mix(vec3(1), vec3(1, 0.93, 0.915), g.x)).add(vec3(0.022, 0.02, 0.018).mul(g.y));
    };
  // Her skin is painted, not poured: broad soft blotches as of a wet brush, a little warmer, and close to it a fine grain of paper. Both so faint that one feels them more than one sees them.
  const cell3 = (p) => {
    const i = floor(p).toVar(),
      f = p.sub(i).toVar(),
      u = f.mul(f).mul(f.mul(-2).add(3)).toVar(),
      h = (x, y, z) => fract(sin(dot(i.add(vec3(x, y, z)), vec3(127.1, 311.7, 74.7))).mul(43758.5));
    return mix(
      mix(mix(h(0, 0, 0), h(1, 0, 0), u.x), mix(h(0, 1, 0), h(1, 1, 0), u.x), u.y),
      mix(mix(h(0, 0, 1), h(1, 0, 1), u.x), mix(h(0, 1, 1), h(1, 1, 1), u.x), u.y),
      u.z,
    );
  };
  const grain = (p) => {
    const size = fwidth(p.y).max(1e-5),
      a = cell3(p.mul(6.5)),
      b = cell3(p.mul(vec3(19, 27, 19)).add(7)),
      wet = smoothstep(0.42, 0.72, a.mul(0.62).add(b.mul(0.38))),
      fine = cell3(p.mul(vec3(150, 120, 150)))
        .sub(0.5)
        .mul(smoothstep(0.006, 0.0022, size));
    return vec2(wet.mul(0.5).add(fine.mul(0.55)), fine.add(b.sub(0.5).mul(0.5)));
  };
  // freckles: fine ones, scattered over the bridge of her nose and the tops of her cheeks as if with a dry brush: many tiny, some small, hardly any larger, no two of one strength, and thinning out softly to the sides. p: the place on her face
  const freckles = (p) => {
    let s = float(0);
    for (const [n, some, big, off, k] of [
      [31, 0.26, 0.0032, 0, 1],
      [47, 0.42, 0.0022, 5.3, 0.9],
      [72, 0.36, 0.0014, 11.7, 0.8],
    ]) {
      const g = p.mul(n).add(off),
        id = floor(g),
        r = (k) => fract(sin(dot(id, vec2(127.1, 311.7)).add(k * 17.3 + off)).mul(43758.5)),
        e = fract(g)
          .sub(0.5)
          .sub(vec2(r(1), r(2)).sub(0.5).mul(0.66)),
        way = r(3).mul(6.28),
        d = length(
          vec2(
            e.x
              .mul(cos(way))
              .add(e.y.mul(sin(way)))
              .mul(r(7).mul(0.35).add(0.9)),
            e.y.mul(cos(way)).sub(e.x.mul(sin(way))),
          ),
        ).div(n),
        w = fwidth(d).max(0.0007),
        at = id.add(0.5).sub(off).div(n),
        ax = abs(at.x),
        high = at.y.add(0.46).sub(ax.mul(0.12)),
        zone = smoothstep(0.52, 0.1, ax)
          .mul(high.mul(high).mul(-95).exp())
          .mul(smoothstep(0.0, 0.1, ax).mul(0.35).add(0.65))
          .toVar(),
        rad = r(4).pow(1.6).mul(0.75).add(0.5).mul(big);
      s = max(
        s,
        smoothstep(rad.add(w), rad.sub(w).max(0), d)
          .mul(rad.div(w).min(1))
          .mul(step(r(5), zone.mul(some * 1.7)))
          .mul(r(6).mul(0.6).add(0.4))
          .mul(k),
      );
    }
    return s;
  };
  const hidden = () =>
    max(
      smoothstep(0.86, 0.835, abs(P.x))
        .mul(smoothstep(0.74, 0.77, abs(P.x)))
        .mul(step(P.z, -0.1))
        .mul(step(-0.5, P.y))
        .mul(smoothstep(0.86, 0.93, eye.z)) /* the root of the ear from the front: a thread of red between fringe and side lock */,
      smoothstep(DROP.hook.x - 0.14, DROP.hook.x - 0.17, abs(P.x))
        .mul(smoothstep(0.38, 0.44, abs(P.x)))
        .mul(smoothstep(-0.05, -0.2, N.z))
        .mul(step(P.y, -0.1))
        .mul(smoothstep(-1.05, -0.95, P.y)),
    ); // seen from behind, what lies in the gaps between the locks beside her ears
  const SKINNY = { sheer: 0.3, fuzz: 0.3, through: vec3(0.95, 0.32, 0.18) }; // light through skin is red
  // her hands: skin with warm finger ends and quiet nails. aux: -, the nail (over 0 on it), how near the finger end
  const hand = () =>
    material(
      null,
      () => {
        const c = skinTone(tone(N, 0.02))
            .mul(mix(vec3(0.97, 0.93, 0.94), vec3(1), smoothstep(-0.2, 0.7, bright())))
            .toVar(),
          rose = col('#d98a80');
        c.assign(mix(c, c.mul(vec3(1, 0.66, 0.66)), aux.z.mul(aux.z).mul(0.85)));
        c.assign(mix(c, col(VESPER ? '#8e1526' : '#ffd3cf'), over(aux.y).mul(VESPER ? 0.96 : 0.75)));
        c.assign(mix(c, rose, line(aux.y, 0.05).mul(0.4)));
        return c;
      },
      { sun: SKINNY, glow: 0.05, from: 0.9 },
    );
  const skin = (shade = () => float(0)) =>
    material(
      null,
      () =>
        skinTone(tone(N, 0.02).mul(shade(P.sub(vec3(0, LIFT, 0))).oneMinus())).mul(
          mix(vec3(0.97, 0.93, 0.94), vec3(1), smoothstep(-0.2, 0.7, bright())),
        ),
      { sun: SKINNY, glow: 0.05, from: 0.9 },
    );

  // ---- the face
  // a place on the skin or in the eye against the lids: how far under the upper and over the lower one
  const ofEye = (u) => mix(u.y, u.x, step(0, P.x)); // x: her left eye, y: her right one
  const lidsAt = (art, x, y) => {
    const k = texture(art.lids, vec2(x.sub(LIDS.x0).div(LIDS.x1 - LIDS.x0), 0.5)).level(0),
      shut = mix(k.b, k.a, U.glad);
    return vec2(mix(k.r, shut, ofEye(U.lid)).sub(y), y.sub(mix(k.g, shut, ofEye(U.low))));
  };
  // the openings for the eyes and the mouth; the ink round the head has them too, or it stands in front of the eye when she turns
  const openings = (art) => {
    const p = P.div(vec3(SLIM, 1, 1)),
      here = smoothstep(0.1, 0.25, p.z).toVar(),
      ex = abs(p.x).sub(EYE.x).div(WIDE),
      hole = lidsAt(art, ex, p.y.sub(EYE.y).sub(ex.mul(TILT)).div(HIGH));
    Discard(min(hole.x, hole.y).greaterThan(0).and(here.greaterThan(0.5)));
    const A = U.lipA,
      B = U.lipB,
      mx = P.x.sub(B.w),
      my = P.y.sub(A.x).sub(mx.mul(mx).mul(A.y)).add(mx.mul(mx).mul(mx).mul(mx).mul(A.z)).sub(mx.max(0).mul(A.w)),
      arch = mx.div(B.x).pow2().oneMinus().max(1e-6).pow(ARCH);
    Discard(
      my
        .lessThan(arch.mul(B.y))
        .and(my.greaterThan(arch.mul(B.z).negate()))
        .and(here.greaterThan(0.5))
        .and(arch.mul(B.y.add(B.z)).greaterThan(0.0015)),
    );
    return here;
  };
  const faceInk = (art, color) => {
    const m = inkOf(null, color),
      a = abs(P.x),
      aside = abs(U.eye.x).div(length(U.eye.xz)),
      low = smoothstep(-0.5, -0.56, P.y)
        .mul(smoothstep(-0.84, -0.76, P.y))
        .mul(smoothstep(0.2, 0.1, a))
        .mul(smoothstep(0.97, 0.9, aside)),
      cheek = smoothstep(0.02, 0.05, a)
        .mul(smoothstep(0.6, 0.5, a))
        .mul(smoothstep(-0.12, -0.2, P.y))
        .mul(smoothstep(-0.8, -0.7, P.y))
        .mul(smoothstep(0.93, 0.98, aside)); // a line from the nose down the cheek reads as a wrinkle, so there is none
    m.positionNode = place(
      null,
      P.add(
        attribute('normal', 'vec3').mul(
          U.ink.mul(more.y).mul(
            max(low, cheek)
              .mul(smoothstep(0.35, 0.5, P.z))
              .oneMinus(),
          ),
        ),
      ),
    );
    m.colorNode = Fn(() => {
      openings(art);
      return dark(sun.burn(col(color)));
    })();
    return m;
  };
  const face = (art) =>
    material(
      null,
      () => {
        const p = P.div(vec3(SLIM, 1, 1)),
          here = openings(art);
        // it is the fringe's own shade: every lock throws its end, and it moves when the lock moves
        const phi = (x) =>
            atan(x.div(0.825), P.z.div(0.895))
              .div(FRINGE.wide * 2)
              .add(0.5),
          lock = texture(art.fringe, vec2(phi(P.x), 0.5)).level(0).g,
          sway = cloth.bend('front', vec3(P.x, P.y, P.z.add(0.1)), { net: vec2(lock, 8.4) }).sub(vec3(P.x, P.y, P.z.add(0.1))),
          fall = texture(art.fringe, vec2(phi(P.x.sub(sway.x.clamp(-0.2, 0.2)).sub(0.02)), 0.5)).level(0).r,
          thin = fwidth(P.y).max(1e-5),
          low = U.nod.mul(0.27) /* looking down, the shade of the fringe comes down over her eyes */,
          under = smoothstep(thin.mul(-0.7), thin.mul(0.7), P.y.sub(fall).sub(sway.y.clamp(-0.05, 0.1)).add(low));
        // side and underside are one shade with one edge that follows the face: in at the temple, out round the cheekbone, in again below it
        const hill = (m, w) => P.y.sub(m).div(w).pow2().negate().exp();
        // both cheeks have it, narrower on the side of the light: a cheek without any shade is one flat broad plane as soon as one sees it from that side
        const of0 = aux.x,
          lee = step(0, P.x),
          side = dot(N, vec3(mix(float(0.72), float(-0.72), lee), 0.2, 0.66))
            .add(mix(float(0.19), float(0.13), lee))
            .add(
              smoothstep(-0.95, -0.5, P.y)
                .mul(smoothstep(-0.05, -0.45, P.y))
                .mul(0.04),
            )
            .add(hill(-0.4, 0.15).mul(0.1))
            .sub(hill(-0.16, 0.12).mul(0.05))
            .sub(hill(-0.7, 0.16).mul(0.045))
            .sub(
              VESPER
                ? hill(-0.66, 0.2)
                    .mul(0.12)
                    .add(mix(float(0.05), float(0.035), lee))
                    .mul(smoothstep(-1.0, -0.88, P.y))
                    .mul(step(of0, 0.02)) /* lean cheeks: one firm shade from the cheekbone down to beside the chin */
                : float(0),
            ),
          below = P.y.add(P.z.mul(0.7)).add(P.x.mul(P.x).mul(0.12)).add(0.61),
          gap = side.sub(below),
          head = min(side.add(below).sub(gap.mul(gap).add(0.03).sqrt()).mul(0.5), P.z.add(mix(float(0.06), float(0), lee)));
        // The neck: the head throws one soft-edged round shade on it that follows the jaw, longer on the side turned from the light; it is deeper than the shade on the cheek, so the jaw stands out in front of it. A thin shade over the collar.
        const of = aux.x,
          throat = aux.z
            .sub(P.x.mul(0.26))
            .sub(0.165)
            .sub(U.nod.mul(0.24))
            .sub(smoothstep(-0.12, 0.12, P.z).mul(0.1)),
          lit = mix(head, throat, smoothstep(0.35, 0.65, of)),
          t = mix(over(lit), smoothstep(-0.03, 0.045, lit), smoothstep(0.5, 0.8, of))
            .mul(mix(float(1), under.oneMinus(), here))
            .mul(over(P.y.add(VESPER ? 9 : 1.232).sub(P.z.mul(0.05))).max(step(of, 0.5))) /* the shade over a high collar; Vesper's is open */
            .mul(
              behindHair(0.05)
                .mul(over(P.y.negate().sub(0.32)))
                .mul(
                  step(0.29, aux.z)
                    .mul(step(aux.z, 0.31))
                    .mul(step(aux.x, 0.5))
                    .oneMinus() /* not on her ears: there it lay in steps, and they have a shade of their own */,
                )
                .oneMinus(),
            ) /* the locks beside the face */
            .toVar(),
          c = skinTone(t).toVar();
        c.assign(
          mix(
            c,
            col(DEEP),
            smoothstep(0.3, 0.42, of)
              .mul(smoothstep(-0.05, 0.06, P.y.negate().sub(P.z.mul(0.55)).sub(0.68)))
              .mul(t.oneMinus())
              .mul(0.62),
          ),
        );
        // the shell of the ear; where it comes out from between the locks they lay their shade on it, one soft one, deeper at the root. (Two with edges looked like layers lying on her ear.)
        {
          const root = smoothstep(0.02, 0.1, aux.w).mul(step(0.29, aux.z)).mul(step(aux.z, 0.31)).mul(step(aux.x, 0.5)),
            deep = smoothstep(0.56, 0.24, aux.w.sub(P.y.add(0.33).mul(0.32)));
          c.assign(mix(c, mix(col('#d38d86'), col('#a9605f'), deep.mul(deep)), root.mul(deep).mul(0.85)));
        }
        c.assign(
          mix(
            c,
            mix(col(DEEP), col('#e9b3a8'), t),
            mix(over(aux.y), smoothstep(-0.05, 0.12, aux.y).mul(0.8), step(0.29, aux.z).mul(step(aux.z, 0.31)).mul(step(aux.x, 0.5))).mul(0.75),
          ),
        );
        // Against the sun an ear is lit through: the thin rim and the point glow most, the root is thick and stays skin. In that light the tree of her veins comes out (veins.js), dark in the glow; without it there is only a breath of them. Toward the root, where the ear is thick, they sink into the skin; toward the point and the rim, where the light comes through, they stand clear. The red in them flows outward, slowly, in soft waves with a quiet double beat, and turning her pushes it on. It is strongest where one looks toward the sun and where a shaft of light meets the ear.
        {
          const own = step(0.29, aux.z).mul(step(aux.z, 0.31)).mul(step(aux.x, 0.5)).toVar(),
            T1 = aux.w,
            h = P.y.sub(earMid(0)).sub(T1.mul(EARWAY[0]).add(T1.mul(T1).mul(EARWAY[1]))),
            tree = texture(vessels, vec2(T1, h.div(VEINS_HIGH).add(0.5))).toVar(),
            sunny = smoothstep(0.62, 0.97, sun.U.power)
              .mul(0.65)
              .add(sun.beam(positionWorld).mul(0.55).min(0.5))
              .mul(sun.U.through.min(1.6))
              .clamp(0, 1)
              .toVar(),
            thin = smoothstep(0.3, 0.8, T1).mul(0.65).add(0.35),
            glow = own.mul(sunny).mul(thin).toVar(),
            clear = smoothstep(0.36, 0.84, T1).toVar(),
            beat = sin(U.time.mul(1.9))
              .max(0)
              .pow(6)
              .add(sin(U.time.mul(1.9).sub(0.75)).max(0).pow(6).mul(0.6))
              .toVar(),
            flow = sin(
              tree.b
                .mul(1.2 * 9.5)
                .sub(U.time.mul(1.15))
                .sub(atan(U.eye.x, U.eye.z).mul(2.6)),
            )
              .mul(0.5)
              .add(0.5)
              .pow(1.6)
              .mul(beat.mul(0.18).add(0.82))
              .add(beat.mul(0.1))
              .toVar();
          c.assign(mix(c, mix(c.mul(vec3(1.12, 0.72, 0.62)), col('#ff8f6d'), 0.4), glow.mul(0.5)));
          c.assign(mix(c, col('#e8776a'), tree.g.mul(glow).mul(clear.mul(0.85).add(0.15)).mul(flow.mul(0.85).add(0.06))));
          c.assign(
            mix(
              c,
              mix(col('#d98078'), mix(col('#a51b2a'), col('#ff3a42'), flow), sunny),
              tree.r
                .mul(own)
                .mul(
                  clear
                    .mul(0.94)
                    .add(0.06)
                    .mul(smoothstep(0.27, 0.4, T1)),
                )
                .mul(glow.mul(flow.mul(0.6).add(0.72)).add(0.08).min(0.9)),
            ),
          );
        }
        // under her hair the head is as dark as the inside of the hair: a gap beside an ear shows depth and no bare skin
        c.assign(
          mix(
            c,
            col(HAIR.deep),
            smoothstep(0.32, 0.16, aux.w).mul(
              smoothstep(0.24, 0.17, P.z)
                .mul(smoothstep(0.42, 0.5, abs(P.x)).max(smoothstep(-0.2, -0.3, P.z)))
                .mul(smoothstep(-1.02, -0.92, P.y))
                .mul(step(aux.x, 0.5)),
            ),
          ),
        );
        const box = (b) => vec2(p.x.sub(b.x0).div(b.x1 - b.x0), p.y.sub(b.y0).div(b.y1 - b.y0)),
          inside = (b) => {
            const q = box(b);
            return smoothstep(0, 0.01, q.x)
              .mul(smoothstep(1, 0.99, q.x))
              .mul(smoothstep(0, 0.01, q.y))
              .mul(smoothstep(1, 0.99, q.y))
              .mul(here);
          };
        const s = texture(art.skin, box(FACE));
        c.assign(
          mix(
            c,
            s.rgb.mul(mix(vec3(0.88, 0.74, 0.76), vec3(1), t)),
            s.a.mul(inside(FACE)).mul(smoothstep(0.03, 0.045, abs(p.x)).max(smoothstep(0.92, 0.8, abs(U.eye.x).div(length(U.eye.xz))))),
          ),
        ); // the mark of the nose belongs to the front: on the outline it is a red spot
        c.assign(
          mix(
            c,
            mix(c.mul(vec3(0.9, 0.68, 0.58)), col('#c07a58'), 0.4),
            freckles(p.xy)
              .mul(here)
              .mul(smoothstep(0.2, 0.45, P.z))
              .mul(VESPER ? 0 : 0.62)
              .mul(U.freckle),
          ),
        );
        c.assign(
          mix(
            c,
            c.mul(vec3(0.84, 0.72, 0.78)),
            U.nod
              .mul(smoothstep(-1.15, -0.2, P.y))
              .mul(here)
              .mul(0.75),
          ),
        );
        c.assign(mix(c, col(HAIR.deep), hidden()));
        // the blush of a mood: a round of colour and three quick strokes of a pen
        {
          const dx = abs(p.x).sub(0.425),
            dy = p.y.add(0.545),
            q = dx.add(dy.mul(0.5)).mul(P.x.sign()),
            hatch = over(float(0.0052).sub(abs(fract(q.div(0.05)).sub(0.5)).mul(0.05)))
              .mul(over(float(0.074).sub(abs(q))))
              .mul(over(float(0.032).sub(abs(dy))));
          c.assign(
            mix(
              c,
              c.mul(vec3(1, 0.7, 0.7)),
              smoothstep(1, 0.1, length(vec2(dx.div(0.19), dy.div(0.1))))
                .mul(U.blush)
                .mul(here),
            ),
          );
          c.assign(mix(c, col('#d5606c'), hatch.mul(U.blush).mul(here).mul(0.8)));
        }
        return c;
      },
      {
        sun: { ...SKINNY, sheer: hidden().oneMinus().mul(SKINNY.sheer) },
        glow: 0.05,
        from: 0.9 /* the root of an ear lies under her hair, no sun comes through there: from behind it was a red slit */,
      },
    );
  // The white and the iris. The iris is a flat disc deep behind the opening: it is looked for along the line of sight, so going round her the lids cover it, it grows narrow and it stays where an eye has it. Its lights lie nearer, on the cornea.
  const eyes = (art) =>
    material(
      null,
      () => {
        const s = aux.z,
          a = IRIS_AT.turn,
          C = IRIS_AT.p,
          n = vec3(Math.sin(a), 0, Math.cos(a)),
          side = vec3(Math.cos(a), 0, -Math.sin(a)),
          cam = vec3(U.eye.x.mul(s), U.eye.yz),
          ray = normalize(vec3(P.x.mul(s), P.yz).sub(cam)),
          face = dot(ray, n).negate().max(0.02);
        const at = (out, k) => {
          const o = vec3(C[0] + Math.sin(a) * out, C[1], C[2] + Math.cos(a) * out),
            h = cam.add(ray.mul(dot(o.sub(cam), n).div(face.negate()))).sub(o);
          return vec2(dot(h, side).mul(s).div(SLIM), h.y)
            .sub(U.gaze.mul(k))
            .div(IRIS * 2)
            .add(0.5);
        };
        // the white is a ball: it turns away toward the corners, warm at the corners, cool under the lid
        const under = lidsAt(art, aux.x, aux.y),
          white = mix(
            col('#f9faf5'),
            mix(col('#cfdde0'), col('#e6cfc9'), smoothstep(-0.1, -0.22, aux.x)),
            smoothstep(0.06, 0.27, abs(aux.x))
              .mul(0.75)
              .max(smoothstep(0.035, 0, under.y).mul(0.5)),
          ),
          c = mix(
            white,
            col('#9db3bd'),
            over(float(0.034).add(U.nod.mul(0.03)).add(aux.x.mul(0.05)).sub(under.x))
              .mul(0.85)
              .max(smoothstep(0.075, 0.02, under.x).mul(0.45)),
          ).toVar();
        // Read four times inside one point, each time from a finer picture: read once, the drawing was softened as it got smaller and the eye looked out of focus.
        const sharp = (map, uv) => {
            const X = dFdx(uv).toVar(),
              Y = dFdy(uv).toVar(),
              get = (x, y) => {
                const s = texture(map, uv.add(X.mul(x)).add(Y.mul(y))).grad(X.mul(0.45), Y.mul(0.45));
                return vec4(s.rgb.mul(s.a), s.a);
              };
            return get(-0.125, -0.375).add(get(0.375, -0.125)).add(get(0.125, 0.375)).add(get(-0.375, 0.125)).mul(0.25).toVar();
          },
          lay = (s) => c.assign(c.mul(s.a.oneMinus()).add(s.rgb));
        const flat = at(0, 1).toVar(),
          i = sharp(art.iris, flat);
        lay(i);
        const q = flat
            .sub(0.5)
            .mul(IRIS * 2)
            .add(vec2(0, 0.02))
            .div(vec2(RX, RY))
            .toVar(),
          r = length(q).toVar(),
          t = U.time,
          near = VESPER ? U.alive.mul(0.0) : U.alive; /* hers have a life of their own: ruby, below */
        if (VESPER)
          ruby({
            c,
            q,
            t,
            eye,
            sweep: smoothstep(
              0.42,
              0.05,
              abs(
                q.x
                  .mul(0.8)
                  .add(q.y.mul(0.6))
                  .sub(mix(float(-1.9), float(1.9), U.beat)),
              ),
            ).toVar(),
            on: i.a.mul(U.alive.min(1)),
            over,
            col,
          });
        // The eye is alive: light wanders from ray to ray, its green outlines catch a reflection that goes round with whoever looks and now and then runs right across both eyes, and small sparks rise in it. All of it flat shapes with clean edges, as the drawing itself. (A ring that ran out from the pupil was not liked.)
        {
          const turn = atan(q.x, q.y)
              .div(Math.PI * 2)
              .add(0.5),
            n = 26,
            cell = turn.mul(n),
            id = cell.floor(),
            rnd = (k) => fract(sin(id.mul(k)).mul(43758.5)),
            side = abs(cell.fract().sub(0.5)),
            free = smoothstep(0.92, 0.86, r).mul(smoothstep(0.4, -0.05, q.y)),
            inner = rnd(12.9).mul(0.1).add(0.44),
            outer = rnd(7.3).mul(0.26).add(0.62),
            m = r.sub(inner).div(outer.sub(inner));
          const sweep = smoothstep(
              0.42,
              0.05,
              abs(
                q.x
                  .mul(0.8)
                  .add(q.y.mul(0.6))
                  .sub(mix(float(-1.9), float(1.9), U.beat)),
              ),
            ).toVar(),
            wave = sin(t.mul(1.1).sub(id.mul(0.62)).add(rnd(3.1).mul(1.6))),
            lit = over(
              float(0.4)
                .mul(m.mul(m.oneMinus()).mul(4).max(0))
                .mul(smoothstep(0.1, 0.9, wave).max(sweep))
                .sub(side),
            )
              .mul(step(0, m))
              .mul(step(m, 1));
          c.assign(mix(c, col('#efffb4'), lit.mul(free).mul(near).mul(0.8)));
          const about = sin(
              turn
                .mul(Math.PI * 2)
                .add(t.mul(0.45))
                .add(eye.x.mul(4))
                .add(eye.y.mul(3)),
            ),
            spot = smoothstep(0.35, 0.95, about).max(smoothstep(0.75, 1, about.negate()).mul(0.6)),
            rim = max(over(float(0.022).sub(abs(r.sub(0.9)))), over(float(0.012).sub(abs(r.sub(0.8))))),
            collar = over(float(0.016).sub(abs(r.sub(0.4).sub(abs(turn.mul(20).fract().sub(0.5)).mul(0.1)))));
          c.assign(
            mix(
              c,
              col('#c9ff9e'),
              rim
                .mul(spot.mul(0.75).max(sweep))
                .mul(smoothstep(0.75, 0.3, q.y))
                .mul(near),
            ),
          );
          c.assign(
            mix(
              c,
              col('#fbffc8'),
              collar
                .mul(
                  sin(t.mul(0.9).add(turn.mul(12.6)))
                    .mul(0.3)
                    .add(0.35)
                    .max(sweep),
                )
                .mul(near),
            ),
          );
          // a fine ring of ticks that turns slowly like the works of a watch, brighter where the light passes; and at the bottom, where light gathers, slow bright waves as on the ground of clear water
          {
            const w = turn.add(t.mul(0.006)).mul(72),
              tick = over(float(0.16).sub(abs(w.fract().sub(0.5)))).mul(
                over(
                  float(0.018)
                    .add(step(5.5, w.floor().mod(6).add(0.5)).mul(0.016))
                    .sub(abs(r.sub(0.715))),
                ),
              );
            c.assign(
              mix(
                c,
                col('#f1ffc0'),
                tick
                  .mul(
                    smoothstep(0.2, 0.95, sin(turn.mul(6.283).sub(t.mul(0.5))))
                      .mul(0.6)
                      .add(0.16)
                      .max(sweep.mul(0.9)),
                  )
                  .mul(smoothstep(0.5, 0.1, q.y))
                  .mul(near),
              ),
            );
            const wx = q.x.mul(7),
              wy = q.y.mul(9),
              net = sin(wx.add(sin(wy.add(t.mul(0.9))).mul(1.1)).add(t.mul(0.35))).add(
                sin(
                  wy
                    .mul(0.9)
                    .sub(wx.mul(0.5))
                    .add(sin(wx.sub(t.mul(0.6))).mul(1.2)),
                ),
              ),
              caustic = over(float(0.16).sub(abs(net.mul(0.5))))
                .mul(smoothstep(-0.32, -0.62, q.y))
                .mul(smoothstep(0.88, 0.8, r));
            c.assign(mix(c, col('#fbffd2'), caustic.mul(near).mul(0.42)));
          }
          for (let k = 0; k < 9; k++) {
            const f = fract(t.mul(0.07 + 0.017 * (k % 4)).add(k * 0.377)),
              p = vec2(Math.sin(k * 2.4 + 0.7) * 0.66, f.mul(1.4).sub(0.85)).add(vec2(sin(t.mul(0.7).add(k * 1.9)).mul(0.06), 0)),
              e = abs(q.sub(p)),
              wink = sin(f.mul(Math.PI))
                .mul(
                  sin(t.mul(1.7 + 0.3 * (k % 3)).add(k * 2.1))
                    .mul(0.35)
                    .add(0.65),
                )
                .mul(near)
                .toVar(),
              shape =
                k % 3
                  ? wink.mul(0.026 + 0.01 * (k % 2)).sub(e.x.add(e.y.mul(0.8)))
                  : wink.mul(0.15).max(1e-4).sqrt().sub(e.x.mul(1.35).sqrt()).sub(e.y.sqrt());
            c.assign(
              mix(
                c,
                col(k % 2 ? '#fbffe0' : '#c4ffd6'),
                over(shape)
                  .mul(step(0.06, wink))
                  .mul(smoothstep(0.9, 0.84, r)),
              ),
            );
          }
        }
        const mid = vec2(0.5, 0.5 - 0.02 / (IRIS * 2)),
          pupilAt = at(-0.016, 1.02).sub(mid).div(U.pupil).add(mid).toVar(),
          g = pupilAt
            .sub(mid)
            .mul(IRIS * 2)
            .toVar();
        lay(sharp(art.pupil, pupilAt).mul(i.a));
        // In the dark of the pupil it is night. Deep down lies a small lit window, set like a stone: a ring of points, a fine broken line that turns, her clover in the middle. Before it a few stars, and every now and then one falls: a small clover that tumbles down with a tail of light.
        if (VESPER) {
          // hers: the night, a broken ring that turns in it, a few far stars, and the morning star itself
          const dark = over(
              float(1).sub(
                abs(g.x)
                  .div(RX * NIGHT)
                  .max(1e-4)
                  .pow(EDGE)
                  .add(
                    abs(g.y)
                      .div(RY * TALL)
                      .max(1e-4)
                      .pow(EDGE),
                  ),
              ),
            )
              .mul(i.a)
              .mul(smoothstep(0.25, 0, U.sign.x))
              .toVar(),
            night = (paint, on) => c.assign(mix(c, paint, on.mul(dark))),
            l = length(g.div(vec2(RX, RY))).toVar(),
            way = atan(g.x, g.y).div(Math.PI * 2),
            cone = PULSE.cone.mul(PULSE.dance);
          night(mix(col('#3a0512'), col('#0d0105'), smoothstep(-0.05, 0.02, g.y)), float(1));
          {
            const u = g.mul(120).add(4),
              id = floor(u),
              h = (j) => fract(sin(dot(id, vec2(127.1, 311.7)).add(j * 17.3)).mul(43758.5)),
              e = length(fract(u).sub(vec2(h(1), h(2)).mul(0.6).add(0.2))),
              soft = fwidth(u.x).max(1e-3);
            night(
              col('#ffb9a4'),
              smoothstep(soft.negate(), soft, float(0.08).sub(e))
                .mul(step(h(4), 0.3))
                .mul(
                  sin(t.mul(h(5).add(0.5)).add(h(6).mul(20)))
                    .mul(0.4)
                    .add(0.6),
                ),
            );
          }
          falls(g, t, { over, col, night });
          const s = hang(g, { t, R: 0.044, cone, over, col });
          night(s.colour, s.on);
          night(col('#fffaf4'), over(float(0.0036).sub(length(g))));
        } else if (!CLAUDE) {
          const dark = over(float(1).sub(length(g.div(vec2(RX * 0.284, RY * 0.338)))))
              .mul(i.a)
              .mul(smoothstep(0.25, 0, U.sign.x))
              .toVar(),
            night = (paint, on) => c.assign(mix(c, paint, on.mul(dark))),
            rho = (p, w) => {
              const x = p.x.mul(cos(w)).sub(p.y.mul(sin(w))),
                y = p.x.mul(sin(w)).add(p.y.mul(cos(w))),
                l = length(p).max(1e-5),
                k = abs(x.mul(x).sub(y.mul(y)).div(l.mul(l)));
              return l.div(k.mul(k).add(0.012).pow(0.21).mul(0.6).add(0.42));
            };
          night(mix(col('#06262a'), col('#041518'), smoothstep(-0.045, 0.01, g.y)), float(1));
          for (const [n, k] of [
            [95, 0.32],
            [150, 0.24],
          ]) {
            const u = g.mul(n).add(k * 9),
              id = floor(u),
              h = (j) => fract(sin(dot(id, vec2(127.1, 311.7)).add(j * 17.3)).mul(43758.5)),
              e = length(fract(u).sub(vec2(h(1), h(2)).mul(0.6).add(0.2))),
              soft = fwidth(u.x).max(1e-3);
            night(
              mix(col('#bff5cf'), col('#fff3c4'), step(0.6, h(3))),
              smoothstep(soft.negate(), soft, float(0.075).sub(e))
                .mul(step(h(4), k))
                .mul(
                  sin(t.mul(h(5).add(0.5)).add(h(6).mul(20)))
                    .mul(0.4)
                    .add(0.6),
                ),
            );
          }
          const W = vec2(0.0268, 0.0208),
            m0 = g.add(vec2(0, RY * 0.165)).div(W),
            m = m0
              .mul(float(1).sub(PULSE.cone.mul(0.3).mul(smoothstep(1.02, 0.1, length(m0)))))
              .toVar() /* the round is the membrane of a loudspeaker: the bass pushes it out at one, most in the middle */,
            re = length(m).toVar(),
            turn = atan(m.x, m.y).div(Math.PI * 2),
            pit = (r) => over(float(r).sub(re));
          // from every great beat two rings run out into the dark
          for (const late of [0, 0.13]) {
            const s = PULSE.since.sub(late),
              r0 = length(m0).sub(s.max(0).mul(4.2).add(0.98));
            night(
              col('#58c89a'),
              over(ripple(late).mul(0.07).sub(abs(r0)))
                .mul(ripple(late).min(1))
                .mul(step(0.02, PULSE.dance)),
            );
          }
          night(col('#0a3634'), pit(1));
          night(col('#58c89a'), over(float(0.026).sub(abs(re.sub(0.93)))).mul(step(abs(turn.add(t.mul(0.012)).mul(3).fract().sub(0.5)), 0.41)));
          night(col('#125048'), pit(0.84));
          night(col('#1c7762'), pit(0.84).mul(over(length(m.sub(vec2(0, 0.34))).sub(0.86))));
          night(col('#2c9c78'), pit(0.84).mul(over(length(m.sub(vec2(0, 0.5))).sub(1.06))));
          {
            const w = turn.mul(18).sub(t.mul(0.09)),
              long = step(0.5, w.floor().mod(2).add(0.01)).mul(0.09).add(0.12);
            night(
              col('#6fdca6'),
              over(
                float(0.3)
                  .mul(float(0.8).sub(re).div(long))
                  .min(0.3)
                  .sub(abs(w.fract().sub(0.5))),
              )
                .mul(over(re.sub(float(0.78).sub(long))))
                .mul(over(float(0.78).sub(re)))
                .mul(
                  sin(turn.mul(12.566).add(t.mul(0.8)))
                    .mul(0.3)
                    .add(0.6),
                ),
            );
          }
          {
            const breath = sin(t.mul(0.9)).mul(0.03).add(0.46).add(PULSE.cone.mul(0.075)),
              flat2 = vec2(m.x, m.y).toVar(),
              a = t.mul(0.13).add(0.4),
              r = rho(flat2, a).div(breath).toVar();
            night(col('#07302e'), over(float(1.2).sub(r)));
            night(
              mix(col('#4fc48c'), col('#c8f7b0'), over(flat2.y.add(flat2.x.mul(0.5)))).mul(PULSE.cone.max(0).mul(0.45).add(1)),
              over(float(1).sub(r)),
            );
            night(col('#fbffd8'), over(float(0.075).sub(re)));
          }
          for (const [k, every, life] of [
            [0, 3.7, 0.95],
            [1, 5.3, 1.15],
            [2, 7.9, 0.8],
          ]) {
            const T0 = t.div(every).add(k * 0.37),
              id = T0.floor(),
              h = (j) => fract(sin(id.mul(12.9898).add(k * 7.7 + j * 3.31)).mul(43758.5)),
              f = T0.fract()
                .mul(every / life)
                .toVar(),
              on = step(f, 1),
              a = h(1).sub(0.5).mul(0.55).add(-2.45),
              dir = vec2(cos(a), sin(a)),
              side = vec2(dir.y.negate(), dir.x),
              run = f.mul(f).mul(0.35).add(f.mul(0.65)),
              head = dir.mul(run.mul(0.125).sub(0.062)).add(side.mul(h(2).sub(0.5).mul(0.05))),
              d = g.sub(head).toVar(),
              back = dot(d, dir).negate().toVar(),
              off = abs(dot(d, side)).toVar(),
              show = sin(f.min(1).mul(Math.PI)).toVar(),
              tail = show.mul(0.062).add(0.004),
              size = show.mul(0.0026).add(0.0046);
            const wide = back.div(tail).oneMinus().mul(0.0024),
              lit = step(0, back).mul(on);
            night(col('#1f8f68'), over(wide.sub(off)).mul(lit).mul(0.9));
            night(col('#a5f2b0'), over(wide.mul(0.62).sub(off).sub(back.mul(0.012))).mul(lit));
            night(col('#fbffd6'), over(wide.mul(0.3).sub(off).sub(back.mul(0.018))).mul(lit));
            const r = rho(d, f.mul(5).add(h(3).mul(6)))
              .div(size)
              .toVar();
            night(col('#0b5a43'), over(float(1.28).sub(r)).mul(on));
            night(mix(col('#b8f79c'), col('#f6ffc8'), over(d.y.add(d.x))), over(float(1).sub(r)).mul(on));
          }
        }
        // Now and then her sign opens in both pupils: a four-leaved clover, leaf after leaf unfolds along its vein while the whole turns into place, and folds up again (main.js says when). It is reckoned, not painted: so its lines stay hair thin from every distance; the painted one with its thick outline looked cheap.
        const leafy = float(0).toVar(),
          P0 = U.sign.x;
        {
          const hit = PULSE.cone.mul(P0).toVar() /* in time with the song: a loudspeaker, its clover comes at one with the bass */,
            rr = length(g.div(vec2(VESPER ? 0.078 : CLAUDE ? 0.071 : 0.083, VESPER ? 0.082 : CLAUDE ? 0.075 : 0.088).mul(hit.mul(0.06).add(1)))),
            room = smoothstep(0, 0.45, P0)
              .mul(over(smoothstep(0, 0.5, P0).sub(rr)))
              .mul(i.a);
          c.assign(mix(c, mix(col('#031a1a'), col('#0a4b3d'), smoothstep(0.35, 1, rr)), room));
          c.assign(
            mix(
              c,
              mix(col('#1f7f62'), col('#aef5b6'), hit.max(0)),
              max(line(rr.sub(hit.mul(0.05).add(0.86)), 0.013), line(rr.sub(hit.mul(0.02).add(0.95)), 0.007))
                .mul(room)
                .mul(PULSE.dance),
            ),
          );
          if (VESPER) {
            // the star rises: ray after ray comes out while the whole turns upright
            const a = P0.oneMinus().mul(-1.2),
              q1 = vec2(g.x.mul(cos(a)).sub(g.y.mul(sin(a))), g.x.mul(sin(a)).add(g.y.mul(cos(a)))).toVar(),
              s = dawn(
                q1,
                0.071,
                (k) => {
                  const w = P0.mul(1.75)
                    .sub((k / 8) * 0.75)
                    .clamp(0, 1)
                    .sub(1)
                    .toVar();
                  return w
                    .mul(w)
                    .mul(w)
                    .mul(2.2)
                    .add(w.mul(w).mul(1.2))
                    .add(1)
                    .max(0)
                    .mul(breathes(t)(k).mul(0.5).add(0.5))
                    .mul(hit.mul(0.15).add(1));
                },
                { over, col, glow: hit.max(0) },
              ),
              on = s.on.mul(i.a).toVar();
            c.assign(mix(c, s.colour, on));
            leafy.assign(on);
          } else if (CLAUDE) {
            // hers is Claude's burst: twelve spark, its rays shoot out one after the other
            const a = U.sign.y.add(P0.oneMinus().mul(-1.2)).add(sin(t.mul(0.23)).mul(0.16)),
              q1 = vec2(g.x.mul(cos(a)).sub(g.y.mul(sin(a))), g.x.mul(sin(a)).add(g.y.mul(cos(a)))).toVar(),
              alive = lives(t),
              { e, h } = spark(q1, 0.049, (k) => {
                const w = P0.mul(1.75)
                  .sub((k / 12) * 0.75)
                  .clamp(0, 1)
                  .sub(1)
                  .toVar();
                return w
                  .mul(w)
                  .mul(w)
                  .mul(2.2)
                  .add(w.mul(w).mul(1.2))
                  .add(1)
                  .max(0)
                  .mul(alive(k))
                  .mul(hit.mul(0.18).add(1))
                  .mul(
                    noteOf(k / 12)
                      .mul(P0)
                      .mul(0.12)
                      .add(1),
                  );
              }),
              on = over(e).mul(i.a).toVar();
            const ray = mix(col('#ffd9b0'), col('#f58a5e'), smoothstep(0.1, 0.75, h)).toVar();
            ray.assign(mix(ray, col('#ffe6cc'), line(e.sub(0.0011), 0.0006).mul(0.7)));
            ray.mulAssign(hit.max(0).mul(0.3).add(1));
            c.assign(mix(c, ray, on));
            leafy.assign(on);
          } else
            for (const [k, size] of [1.03, 0.95, 1, 0.97].entries()) {
              const o = P0.mul(1.75)
                  .sub(k * 0.25)
                  .clamp(0, 1)
                  .toVar(),
                w = o.sub(1),
                b = w.mul(w).mul(w).mul(2.2).add(w.mul(w).mul(1.2)).add(1).max(1e-3).toVar(),
                len = b
                  .mul(0.066 * size)
                  .mul(hit.mul(0.23).add(1))
                  .mul(
                    noteOf(k / 4 + 0.05)
                      .mul(P0)
                      .mul(0.08)
                      .add(1),
                  )
                  .toVar(),
                a = P0.oneMinus()
                  .mul(-1.2)
                  .add(U.sign.y)
                  .add(Math.PI / 4 + (k * Math.PI) / 2 + 0.05),
                along = vec2(sin(a), cos(a)),
                h = vec2(dot(g, vec2(along.y, along.x.negate())).div(smoothstep(0.1, 1, o).mul(0.86).add(0.1)), dot(g, along))
                  .div(len)
                  .sub(vec2(0, 0.05))
                  .toVar();
              // a heart with its point in the middle: two rounds above a right angle
              const x = abs(h.x).toVar(),
                y = h.y,
                m = x.add(y).max(0).mul(0.5),
                top = length(vec2(x.sub(0.25), y.sub(0.75))).sub(0.3536),
                low = min(length(vec2(x, y.sub(1))), length(vec2(x.sub(m), y.sub(m)))).mul(sign(x.sub(y))),
                e = mix(low, top, step(1, x.add(y)))
                  .mul(len)
                  .toVar(),
                on = over(e.negate()).mul(step(0.02, o)).mul(i.a).toVar(),
                half = step(0, h.x.mul(k % 2 ? 1 : -1));
              const leaf = mix(
                  mix(col('#0f7a52'), col('#3fc47a'), smoothstep(0.05, 0.95, y)),
                  mix(col('#2aa568'), col('#a4f29a'), smoothstep(0.05, 1, y)),
                  half,
                ).toVar(),
                ribs = line(
                  fract(y.sub(x.mul(0.8)).mul(6.5))
                    .sub(0.5)
                    .div(6.5)
                    .mul(len),
                  0.0005,
                ).mul(smoothstep(0.1, 0.2, y)),
                pale = line(y.sub(0.66).add(x.sub(0.24).pow2().mul(2.4)), 0.035);
              leaf.assign(mix(leaf, col('#e9ffd0'), pale.mul(0.62)));
              leaf.assign(mix(leaf, col('#0b5f45'), ribs.mul(0.5)));
              leaf.assign(mix(leaf, col('#eaffc2'), line(h.x.mul(len), 0.0007).mul(step(y, 0.86)).mul(0.9)));
              leaf.assign(mix(leaf, col('#f2ffd2'), line(e.add(0.0015), 0.0009).mul(0.95)));
              leaf.mulAssign(
                hit
                  .max(0)
                  .mul(0.3)
                  .add(noteOf(k / 4 + 0.05).mul(0.25))
                  .add(1),
              );
              c.assign(mix(c, leaf, on));
              leafy.assign(max(leafy, on));
            }
          const l = length(g),
            core = smoothstep(0.2, 0.7, P0);
          c.assign(mix(c, col('#f7ffc4'), over(core.mul(0.0062).sub(l)).mul(step(0.01, P0)).mul(i.a)));
          // as it opens or folds up, a few sparks fly out of it
          const fly = P0.mul(P0.oneMinus()).mul(4).toVar();
          for (let k = 0; k < 6; k++) {
            const a = k * 1.047 + 0.3,
              f = abs(g.sub(vec2(Math.sin(a), Math.cos(a)).mul(P0.mul(0.055 + 0.012 * (k % 3)).add(0.045)))),
              r = fly.mul(k % 2 ? 0.011 : 0.017).max(1e-5);
            c.assign(mix(c, col(k % 2 ? '#d5ffb0' : '#ffffff'), over(r.sqrt().sub(f.x.sqrt()).sub(f.y.sqrt())).mul(step(0.05, fly)).mul(i.a)));
          }
        }
        // Glitter lies on her clover: every flake a little crooked in its own way, so it flashes at one angle and is dark at the next, and a band of changing colour runs over the leaves as one goes round her
        {
          const hue = (h) =>
              cos(h.add(vec3(0.02, 0.3, 0.62)).mul(Math.PI * 2))
                .mul(0.5)
                .add(0.5),
            run = dot(eye, vec3(2.1, 1.7, 0.4))
              .add(g.x.mul(5))
              .add(g.y.mul(3.4))
              .toVar(),
            band = over(float(0.13).sub(abs(fract(run).sub(0.5))));
          c.assign(
            mix(
              c,
              c
                .mul(0.6)
                .add(hue(run.mul(0.7)).mul(0.62))
                .add(0.08),
              leafy.mul(band).mul(0.42),
            ),
          );
          for (const [n, some, k, star] of [
            [130, 0.5, 19, 0],
            [46, 0.42, 12, 1],
          ]) {
            const u = g.mul(n).add(star * 0.4),
              id = floor(u),
              rnd = (j) => fract(sin(dot(id, vec2(127.1, 311.7)).add(j * 17.3)).mul(43758.5)),
              f = abs(
                fract(u)
                  .sub(0.5)
                  .sub(vec2(rnd(1), rnd(2)).sub(0.5).mul(0.4)),
              ),
              tilt = vec3(rnd(3), rnd(4), rnd(5)).sub(0.5).mul(2),
              flash = smoothstep(0.3, 0.95, sin(dot(eye, tilt).mul(k).add(rnd(6).mul(6.28)).add(U.time.mul(0.6)))).toVar(),
              body = star
                ? over(flash.mul(0.5).max(1e-4).sqrt().sub(f.x.add(1e-5).sqrt()).sub(f.y.add(1e-5).sqrt()))
                : over(flash.mul(0.3).sub(f.x.add(f.y)));
            c.assign(
              mix(
                c,
                mix(vec3(1, 1, 0.92), hue(rnd(7).add(run)).add(0.4).min(1), star ? 0.1 : 0.4),
                body
                  .mul(step(rnd(8), some))
                  .mul(step(0.05, flash))
                  .mul(leafy),
              ),
            );
          }
        }
        // Claude's are at work: from near by her iris opens into a dusk in which the words of Claude Code roll by (claude/reel.js), and round them runs the light of a thing that is thinking
        const work = CLAUDE ? U.work.mul(U.sign.x.oneMinus()).toVar() : float(0),
          wide = CLAUDE
            ? (() => {
                const o = smoothstep(0.56, 0.86, work);
                return o
                  .mul(sin(o.mul(Math.PI)).mul(0.09).add(1))
                  .mul(0.88)
                  .toVar();
              })()
            : float(0),
          busy = CLAUDE ? smoothstep(0.55, 0.62, work).toVar() : float(0),
          told = CLAUDE ? smoothstep(0.76, 1, work).toVar() : float(0),
          fine = CLAUDE ? fwidth(g.x).mul(0.7).max(1e-6).toVar() : null,
          one = CLAUDE ? fwidth(q.x).toVar() : null;
        if (CLAUDE)
          If(busy.greaterThan(0.004), () => {
            const dusk = over(wide.sub(r).mul(RX)).mul(i.a).mul(busy).toVar(),
              w = reel(q.div(told.mul(0.35).add(0.65)), one.div(told.mul(0.35).add(0.65)), U.word.x, U.word.y),
              turn = atan(q.x, q.y).div(Math.PI * 2),
              run = fract(turn.sub(t.mul(0.55))).toVar(),
              ring = (at, half) =>
                over(
                  float(half)
                    .sub(abs(r.sub(wide.sub(at))))
                    .mul(RX),
                ).mul(dusk);
            c.assign(
              mix(c, mix(mix(col('#ff8a4a'), col('#c2304a'), smoothstep(-0.95, -0.2, q.y)), col('#3a0f24'), smoothstep(-0.7, 0.35, q.y)), dusk),
            );
            {
              const n = fract(turn.mul(12).add(t.mul(0.12))).sub(0.5),
                l = fract(
                  sin(
                    floor(turn.mul(12).add(t.mul(0.12)))
                      .mod(12)
                      .mul(12.9898),
                  ).mul(43758.5),
                )
                  .mul(0.14)
                  .add(0.62);
              c.assign(
                mix(
                  c,
                  col('#8f2c40'),
                  over(float(0.05).sub(abs(n.mul(r).mul(0.52))))
                    .mul(step(0.16, r))
                    .mul(step(r, l))
                    .mul(dusk)
                    .mul(told)
                    .mul(0.42),
                ),
              );
            }
            c.assign(mix(c, col('#8a2f40'), ring(0.045, 0.012)));
            c.assign(
              mix(
                c,
                mix(mix(col('#ff5f7e'), col('#ff9a4d'), smoothstep(0, 0.6, run)), col('#fff0c8'), run.mul(run).mul(run)),
                ring(0.045, 0.02).mul(over(run.sub(0.45))),
              ),
            );
            {
              const k = turn.mul(48),
                up = step(fract(turn.add(0.5)), fract(t.mul(0.21)));
              c.assign(
                mix(
                  c,
                  mix(col('#8f3444'), col('#ffb870'), up),
                  over(
                    float(0.2)
                      .sub(abs(fract(k).sub(0.5)))
                      .mul(0.05),
                  )
                    .mul(ring(0.115, 0.024))
                    .mul(told),
                ),
              );
            }
            const seen = dusk.mul(told).toVar(),
              room = step(r, wide.sub(0.15));
            c.assign(mix(c, waiting(q, w, col), w.letter.mul(seen).mul(room)));
            c.assign(
              mix(
                c,
                col('#2a0718'),
                w.halo
                  .mul(seen)
                  .mul(0.8)
                  .mul(step(r, wide.sub(0.05))),
              ),
            );
            c.assign(mix(c, speaking(w, col), w.hero.mul(seen).mul(step(r, wide.sub(0.07)))));
          });
        // the burst itself: over the dusk only its heart is left, and that goes as the words come
        if (CLAUDE) {
          const gone = smoothstep(0, 0.6, work).toVar(),
            b = burst(g, {
              t,
              R: 0.041,
              gone: work.div(0.6).min(1),
              cone: PULSE.cone.mul(PULSE.dance),
              over: (x) => smoothstep(fine.negate(), fine, x),
              col,
            }),
            left = step(0.001, gone.oneMinus()).mul(i.a).mul(U.sign.x.mul(4).oneMinus().max(0)).toVar();
          c.assign(mix(c, b.colour, b.ray.mul(left)));
          c.assign(
            mix(
              c,
              b.heart,
              b.core
                .mul(smoothstep(0.78, 0.6, work))
                .mul(i.a)
                .mul(U.sign.x.mul(4).oneMinus().max(0)),
            ),
          );
        }
        const over2 = at(0.03, 0.8).toVar();
        lay(sharp(art.shine, over2).mul(told.mul(0.62).oneMinus()));
        // as one arrives, the light in the eye flashes once into a star with four points
        {
          const e = abs(
              over2
                .sub(0.5)
                .mul(IRIS * 2)
                .sub(CLAUDE ? vec2(-0.058, U.work.mul(0.036).add(0.032)) : vec2(-0.058, 0.032)),
            ),
            z = sin(U.beat.mul(Math.PI))
              .mul(near)
              .mul(CLAUDE ? U.work.mul(-0.055).add(0.085) /* where words stand it must not lie on them */ : 0.085);
          c.assign(
            mix(
              c,
              vec3(1),
              over(z.max(1e-4).sqrt().sub(e.x.mul(1.5).sqrt()).sub(e.y.sqrt()))
                .mul(step(0.004, z))
                .mul(max(i.a, 0.6)),
            ),
          );
        }
        return c;
      },
      { sun: false, glow: 0.35, from: 0.75 },
    );
  // lashes, the edges of the lids and the mouth; aux: place along it, kind, -, what moves it (0 upper lid, 1 lower lid, 2 mouth)
  const lids = (mouth = false) => {
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
    m.positionNode = place(
      null,
      mouth ? P : mix(P, mix(attribute('shut', 'vec3'), attribute('glad', 'vec3'), U.glad), mix(ofEye(U.lid), ofEye(U.low), aux.w.min(1))),
    );
    m.colorNode = Fn(() => {
      const k = aux.y,
        x = aux.x,
        lash = VESPER
          ? mix(col('#2a0f16'), col('#0b0609'), smoothstep(-0.2, -0.1, x))
          : CLAUDE
            ? mix(col('#7a3b2c'), col('#54261f'), smoothstep(-0.2, 0.02, x))
            : mix(mix(col('#33272d'), col('#1b2226'), smoothstep(-0.2, -0.12, x)), col('#183438'), smoothstep(0.16, 0.29, x));
      Discard(
        abs(k.fract().sub(0.25))
          .lessThan(0.1)
          .and(U.eye.x.mul(P.x.sign()).div(length(U.eye.xz)).greaterThan(0.93)),
      );
      const near = smoothstep(0.86, 0.99, U.eye.x.mul(P.x.sign()).div(length(U.eye.xz)));
      Discard(
        k
          .lessThan(2.5)
          .and(abs(k.sub(1)).greaterThan(0.5))
          .and(x.lessThan(mix(float(-1), float(-0.09), near))),
      ); // from the side the inner ends of the lashes would stand as a bar in front of the eye: they draw back
      Discard(
        abs(k.sub(2.25))
          .lessThan(0.1)
          .and(U.eye.x.mul(P.x.sign()).div(length(U.eye.xz)).lessThan(-0.42)),
      ); // the two small lashes below stand like crumbs on the outline of the eye that turns away
      let c = lash;
      for (const [i, q] of [
        '#e6aaa0',
        VESPER ? '#6e3a40' : CLAUDE ? '#6a352b' : '#3a3436',
        '#c98a83',
        '#8a3444',
        '#eebdb0',
        '#6d2836',
        '#fbf3ea',
        '#cf6d74',
        '#ee8f96',
        '#9c3f4c',
      ].entries())
        c = mix(c, col(q), step(i + 0.5, k));
      c = mix(c, lash, step(abs(k.sub(1)), 0.4).mul(over(x.sub(VESPER ? 0.138 : CLAUDE ? 0.172 : 0.105))));
      return dark(c);
    })();
    return m;
  };

  // ---- hair. aux: across the lock (-1 to 1), along it, a number of its own, which layer (0 fringe .. 0.75 long, 1 = the dark inside)
  // All shade is painted on the locks and hangs on them, so it moves with the hair and never over it
  // in the hair panel: the lock that is chosen stands out, the others step back a little
  const chosen = (c, seed) => {
    const on = step(abs(seed.sub(U.pick)), 4e-6);
    return mix(mix(c, c.mul(0.62).add(vec3(0.03, 0.04, 0.045)), U.dim), mix(c, col('#ffd98a'), U.dim.mul(0.38).add(0.14)), on);
  };
  // the locks that lie under the others beside her cheeks get no sun through them: light in patches made rags of them
  const inShade = () => {
    const under = more.x.mod(2).sub(0.05).div(0.9).clamp(0, 1),
      side = smoothstep(0.42, 0.5, abs(P.x))
        .mul(smoothstep(-0.55, -0.3, P.z))
        .mul(smoothstep(-1.75, -1.5, P.y));
    return smoothstep(0.35, 0.6, under).mul(side).mul(0.92);
  };
  const INK = HAIR.ink,
    paint = createPaint(),
    hair = (net) =>
      material(
        net,
        () => {
          const u = aux.x,
            v = aux.y,
            seed = aux.z,
            layer = aux.w,
            own = (k) => fract(seed.mul(k)),
            deep = step(0.9, layer),
            y = P.y,
            big = normalize(P.sub(vec3(0, 0.06, 0)).div(vec3(0.82, 0.88, 0.92))),
            wander = sin(v.mul(4).add(seed.mul(30))).mul(0.08);
          // from the crown to the ends: deep jade, then clear green, the last piece pale like young leaves
          const fade = more.x.mul(0.5).floor().div(20).mul(step(layer, 0.7)).toVar(),
            tips = fade.mul(smoothstep(VESPER ? 0.76 : 0.52, 0.97, v.add(u.mul(own(29).sub(0.5)).mul(0.12)))).toVar(),
            glow = tips.mul(smoothstep(0.55, 0.9, fade)).toVar(),
            ends = max(
              tips,
              smoothstep(-3.2, -5.2, y)
                .add(
                  smoothstep(-0.55, -1.1, y)
                    .mul(smoothstep(0.3, 0.2, layer))
                    .mul(0.55),
                )
                .add(
                  smoothstep(-1.5, -3.3, y)
                    .mul(step(abs(layer.sub(0.45)), 0.02))
                    .mul(0.85),
                ),
            ),
            crown = smoothstep(0.1, 0.98, y),
            down = smoothstep(0.3, -2.4, y);
          // back: how far behind this layer lies in the whole; the deeper, the darker
          const back = more.x.mod(2).sub(0.05).div(0.9).mul(step(layer, 0.7)).clamp(0, 1),
            base = mix(mix(mix(col(HAIR.up), col(HAIR.low), down), col(HAIR.top), crown), col(HAIR.ends), ends).toVar(),
            shade = mix(mix(mix(col(HAIR.upShade), col(HAIR.lowShade), down), col(HAIR.topShade), crown), col(HAIR.endsShade), ends).toVar(),
            dark = mix(col(HAIR.dark), col(HAIR.darkLow), smoothstep(-2, -4.6, y));
          base.assign(mix(base, col(HAIR.tip), glow.mul(0.8)));
          shade.assign(mix(shade, col(HAIR.ends), tips.mul(0.42)));
          shade.assign(mix(shade, col(HAIR.tipShade), glow.mul(0.75))); /* short locks are mostly in shade: their tips have to glow there too */
          if (net) {
            const b0 = base.toVar();
            base.assign(mix(b0, shade, back.mul(0.62).mul(tips.mul(0.6).oneMinus())));
            shade.assign(mix(shade, dark, back.mul(0.6).mul(tips.mul(0.6).oneMinus())));
          }
          // one side of every lock turns from the light, wider at the root, thin in the middle, wider again at the end
          const facing = bright(N),
            wedge = mix(float(0.72), float(0.4), max(smoothstep(0.42, 0.12, v), smoothstep(0.72, 1, v)))
              .add(own(7).sub(0.5).mul(0.5))
              .add(
                step(0.47, layer)
                  .mul(step(own(17), 0.25))
                  .mul(0.5),
              )
              .add(step(layer, 0.1).mul(0.16))
              .sub(step(abs(layer.sub(0.2)), 0.02).mul(0.75)) /* what lies under the fringe is in its shade */,
            t = over(wedge.sub(u.add(wander)))
              .mul(over(facing.sub(own(13).sub(0.5).mul(0.22)).sub(0.03)))
              .toVar();
          // up on the round of the head the locks are still one: the shaded side is only a breath darker there and grows clear on the way down
          const whole = smoothstep(-0.75, 0.25, y).mul(step(layer, 0.85)).mul(0.55);
          if (net === 'fine') {
            const rank = attribute('rank', 'float'),
              free = smoothstep(0.015, 0.02, rank) /* 0: a stray one by the shoulder, which lies over skin and cloth and does not glitter */,
              f = mix(
                shade,
                base,
                own(19)
                  .mul(0.35)
                  .add(0.72)
                  .mul(behindHair(0.035, 1.4, 'r', net).mul(0.8).oneMinus()),
              )
                .add(vec3(...HAIR.fine).mul(own(31)))
                .toVar();
            const run = v.mul(0.9).add(own(37)).add(eye.x.mul(0.9)).add(eye.z.mul(0.4)).add(eye.y.mul(0.7)).add(U.time.mul(0.03)),
              q = abs(fract(run).sub(0.5));
            f.assign(
              mix(
                f,
                col(HAIR.shine),
                over(q.sub(0.2))
                  .mul(VESPER ? 0.16 : 0.5)
                  .mul(free.mul(0.75).add(0.25)),
              ),
            );
            f.assign(
              mix(f, col(VESPER ? '#8e94b4' : '#d6f7cf'), over(q.sub(0.4)).mul(0.35).mul(free)),
            ); /* a white piece in the middle of it was a scratch, not a hair */ // glitter: small beads of light strung on the hair, each flashing at its own angle
            {
              const one = floor(seed.mul(2048).add(0.5)).div(
                  2048,
                ) /* the number comes a hair's breadth different to every point, and the chance made of it was a grain of white and green */,
                g = v.mul(26).add(own(53).mul(9)),
                id = g.floor(),
                rnd = (k) => fract(sin(id.mul(k).add(one.mul(91.7))).mul(43758.5)),
                flash = smoothstep(
                  0.45,
                  0.95,
                  sin(
                    dot(eye, vec3(rnd(3.1), rnd(5.7), rnd(7.9)).sub(0.5).mul(30))
                      .add(rnd(11.3).mul(6.28))
                      .add(U.time.mul(rnd(2.3).add(0.6))),
                  ),
                ),
                bead = over(flash.mul(0.36).sub(abs(g.fract().sub(0.5))))
                  .mul(step(rnd(17.1), 0.1))
                  .mul(step(0.05, flash));
              f.assign(mix(f, mix(col('#c9ffd8'), vec3(1, 1.08, 0.95), rnd(19.7)), bead.mul(0.62).mul(free)));
            }
            f.assign(chosen(f, seed));
            return f.mul(mix(vec3(0.93, 0.95, 0.99), vec3(1), smoothstep(-0.3, 0.7, facing)));
          }
          // the brush: broad strokes along the lock, lighter and darker; the shaded side takes up some blue from the room
          const s = y.sub(length(P.xz)),
            brush = texture(paint, vec2(u.mul(0.1).add(seed.mul(7.31)), s.mul(0.19).add(seed.mul(3.7)))),
            up = over(brush.r.sub(0.7)),
            low = over(float(0.3).sub(brush.r)),
            pen = over(brush.b.sub(0.5));
          base.assign(mix(base, shade, low.mul(0.22)));
          base.assign(mix(base, mix(col(HAIR.stroke), col(HAIR.strokeEnds), ends), up.mul(0.28)));
          shade.assign(mix(shade, col(HAIR.cool), up.mul(0.2).add(0.03)));
          shade.assign(mix(shade, dark, low.mul(0.3)));
          const c = mix(shade, base, max(t, whole)).toVar();
          // deeper where the hair turns in under the ears and lies on the back
          c.assign(
            mix(
              c,
              shade,
              smoothstep(0.35, -0.7, y)
                .mul(smoothstep(-2.6, -1.1, y))
                .mul(step(0.4, layer))
                .mul(0.42),
            ),
          );
          // ---- painted light. The place comes from the brush, so the light has the torn ends of strokes; it hangs on the round of the head, slides a little when one looks from higher or lower, and goes out where the hair turns from the lamp
          const lit = mix(col(HAIR.shine), col(HAIR.shineEnds), ends),
            reach = brush.g.sub(0.5),
            /* square steps, calmer than pointed ends */ lamp = smoothstep(-0.05, 0.6, facing)
              .mul(0.6)
              .add(0.4)
              .mul(t.mul(0.6).add(0.4))
              .mul(deep.oneMinus());
          const h = big.y.sub(back.mul(0.05)).sub(eye.y.mul(0.13)).add(own(23).sub(0.5).mul(0.07)),
            head = step(layer, 0.6).mul(smoothstep(1, 0.82, abs(u)));
          const halo = smoothstep(0.3, 0.6, h).mul(smoothstep(0.95, 0.66, h)),
            band = over(h.sub(float(0.47).sub(reach.mul(0.3)))).mul(over(float(0.715).add(reach.mul(0.1)).sub(h))),
            core = over(h.sub(float(0.585).sub(reach.mul(0.16)))).mul(over(float(0.675).add(reach.mul(0.07)).sub(h)));
          if (VESPER) {
            // hers is cut like glass: a band of slim splinters of light round the head, each of another length, a few with a bright core
            const w = u.add(wander.mul(0.6)).mul(2.1).add(own(47)),
              id = w.floor(),
              one = floor(
                seed.mul(512).add(0.5),
              ) /* a whole number: the seed itself comes a hair's breadth different to every point, and the chance made of it was sand */,
              rnd = (k) => fract(sin(id.mul(12.9 + k).add(one.mul(1.37 + k * 0.11))).mul(4375.85)),
              x = abs(w.fract().sub(0.5)).mul(2),
              mid = float(0.68).add(rnd(1).sub(0.5).mul(0.05)),
              shard = (m, wide, up, dn) => {
                const k = x.div(wide).oneMinus().max(0);
                return over(h.sub(m.sub(k.mul(dn))))
                  .mul(over(m.add(k.mul(up)).sub(h)))
                  .mul(step(0.03, k));
              };
            c.assign(
              mix(
                c,
                lit,
                halo
                  .mul(0.12)
                  .add(shard(mid, 0.85, rnd(2).mul(0.06).add(0.03), rnd(3).mul(0.22).add(0.06)).mul(0.62))
                  .mul(head)
                  .mul(lamp),
              ),
            );
            c.assign(
              mix(
                c,
                col(HAIR.core),
                shard(mid.add(0.008), 0.42, 0.035, rnd(3).mul(0.11).add(0.03))
                  .mul(step(0.45, rnd(4)))
                  .mul(head)
                  .mul(lamp)
                  .mul(0.7),
              ),
            );
            const near = length(vec3(abs(P.x), P.y, P.z).sub(vec3(...HORN.base.toArray())));
            c.assign(mix(c, dark, over(near.sub(0.29)).oneMinus().mul(0.75))); /* the horn throws a small shade round its root */
          } else {
            c.assign(mix(c, lit, halo.mul(0.16).add(band.mul(0.5)).mul(head).mul(lamp)));
            c.assign(mix(c, col(HAIR.core), core.mul(head).mul(lamp).mul(0.72)));
          }
          // the same light once more where the long hair swings out over the shoulders, wide and faint
          const f = s.add(own(11).mul(0.7)).add(eye.y.mul(0.5)),
            fall = smoothstep(-3.7, -3.2, f)
              .mul(smoothstep(-2.5, -2.9, f))
              .mul(0.8)
              .toVar();
          /* a soft band: with torn ends it looked as if one lock came through the other */ c.assign(
            mix(
              c,
              lit,
              fall
                .mul(smoothstep(1, 0.8, abs(u)))
                .mul(lamp)
                .mul(0.36),
            ),
          );
          // drawn strands: one or two fine lines in a lock, that swell and die away
          const strand = (k, a, b) =>
            line(
              u.add(wander.mul(k)).sub(
                own(k * 9)
                  .sub(0.5)
                  .mul(1.3),
              ),
              0.012,
            )
              .mul(smoothstep(a, a + 0.12, v))
              .mul(smoothstep(b, b - 0.2, v));
          c.assign(
            mix(
              c,
              mix(shade, dark, 0.45),
              max(strand(1, 0.2, 0.85).mul(step(own(41), 0.5)), strand(2, 0.45, 1.02).mul(step(0.45, own(43)))).mul(0.4),
            ),
          );
          c.assign(mix(c, mix(shade, dark, 0.3), pen.mul(smoothstep(0.42, 0.3, h)).mul(0.42)));
          // a drawn line down both edges of every lock, thinner where the head is still one round: so sides and back read as single locks from every angle
          if (net)
            c.assign(
              mix(
                c,
                mix(shade, dark, 0.8),
                over(abs(u).sub(float(0.985).sub(fwidth(u).mul(1.5).min(0.14))))
                  .mul(smoothstep(0.04, 0.16, v))
                  .mul(deep.oneMinus())
                  .mul(step(0.3, layer).mul(0.5).add(0.5)),
              ),
            );
          // on sides and back one side of every lock lies in the shade of the next, as between the pieces of the fringe
          if (net)
            c.assign(
              mix(
                c,
                mix(shade, dark, 0.35),
                over(
                  u
                    .mul(sign(own(29).sub(0.5)))
                    .sub(float(0.66).add(own(31).mul(0.14)))
                    .add(wander.mul(0.5)),
                )
                  .mul(smoothstep(0.08, 0.26, v))
                  .mul(deep.oneMinus())
                  .mul(step(0.3, layer))
                  .mul(0.72),
              ),
            );
          if (net) {
            const low = behindHair(0.03, 1.4, 'r', net),
              both = max(low, seam(0.03, net).mul(0.7));
            c.assign(mix(c, mix(shade, dark, float(0.5).add(back.mul(0.2))), both.mul(deep.oneMinus()).mul(0.95)));
          }
          // Glitter, only while she is turned and a little after: small stars and beads of pale green in her hair, each of which flashes at its own angle
          // Every spark sits at a place in the space of the resting hair and lies flat on the lock, so it is as wide as it is high and goes along with the hair
          if (net) {
            const right = normalize(cross(vec3(0.02, 1, 0.03), N)).toVar(),
              high = cross(N, right).toVar();
            for (const [cell, k, some, big, star] of [[0.17, 1, 0.075, 0.032, true]]) {
              const q = P.div(cell)
                  .add(k * 7.7)
                  .toVar(),
                id = floor(q),
                rnd = (n) => fract(sin(dot(id, vec3(127.1, 311.7, 74.7)).add(k * 9.1 + n * 17.3)).mul(43758.5)),
                d = fract(q)
                  .sub(vec3(rnd(1), rnd(2), rnd(9)).mul(0.4).add(0.3))
                  .mul(cell)
                  .toVar(),
                f = vec2(abs(dot(d, right)), abs(dot(d, high))),
                heart = (() => {
                  const X = dFdx(P),
                    Y = dFdy(P),
                    E = dot(X, X),
                    F = dot(X, Y),
                    G = dot(Y, Y),
                    a = dot(d, X),
                    b = dot(d, Y),
                    D = E.mul(G).sub(F.mul(F)).max(1e-14);
                  return u.sub(G.mul(a).sub(F.mul(b)).div(D).mul(dFdx(u))).sub(E.mul(b).sub(F.mul(a)).div(D).mul(dFdy(u)));
                })() /* where on the lock its middle lies: a star over the edge of one would be cut in two */,
                flash = smoothstep(
                  0.55,
                  0.98,
                  sin(
                    dot(eye, vec3(rnd(3), rnd(4), rnd(5)).sub(0.5).mul(30))
                      .add(rnd(6).mul(6.28))
                      .add(U.time.mul(rnd(7).add(0.8))),
                  ),
                )
                  .mul(U.stir)
                  .toVar(),
                size = flash.mul(big),
                body = star ? over(size.max(1e-5).sqrt().sub(f.x.add(1e-6).sqrt()).sub(f.y.add(1e-6).sqrt())) : over(size.sub(length(f)));
              c.assign(
                mix(
                  c,
                  mix(col('#8ff0ac'), col('#dcffd2'), flash),
                  body
                    .mul(step(rnd(8), some))
                    .mul(step(abs(heart), star ? 0.62 : 0.85))
                    .mul(step(0.05, flash))
                    .mul(deep.oneMinus())
                    .mul(0.9),
                ),
              );
            }
          }
          // the fold between two pieces of a lock
          if (net) c.assign(mix(c, mix(shade, dark, 0.75), over(more.y.sub(1.35)).mul(deep.oneMinus()).mul(step(0.3, v))));
          c.assign(mix(c, mix(dark, col(HAIR.deep), smoothstep(-0.6, -1.6, y).mul(smoothstep(-3.4, -1.8, y))), deep));
          // the inside is dark, but one still sees that it is made of locks: each has its own depth, a lighter side and a line along its edge
          {
            const side = over(float(0.25).sub(own(5).mul(0.5)).sub(u).sub(wander)),
              depth = own(3)
                .mul(0.34)
                .add(side.mul(0.26))
                .add(over(brush.r.sub(0.68)).mul(0.1));
            c.assign(
              mix(
                c,
                col(HAIR.lowShade),
                depth.mul(deep).mul(
                  smoothstep(0.35, -0.3, y)
                    .mul(0.35)
                    .add(0.65)
                    .mul(smoothstep(-1.3, -2.2, y).mul(0.5).oneMinus()),
                ),
              ),
            );
            c.assign(
              mix(
                c,
                col(HAIR.deepLine).mul(0.7),
                over(abs(u).sub(float(0.97).sub(fwidth(u).mul(1.4).min(0.2))))
                  .mul(deep)
                  .mul(0.85),
              ),
            );
          }
          // inside of the locks, seen past the face
          c.assign(
            mix(
              c,
              mix(dark, col(HAIR.deep), smoothstep(-1.3, -2.2, y).mul(0.55)) /* seen between her arm and her side it has to lie clearly behind */,
              step(0.02, abs(layer.sub(0.45))).mul(
                step(dot(T, vec3(P.x, 0, P.z.add(smoothstep(0, -2, y).mul(0.6)))), -0.02)
                  .mul(deep.oneMinus())
                  .mul(smoothstep(0.3, 0.4, v)),
              ),
            ),
          );
          c.assign(chosen(c, seed));
          return c.mul(mix(vec3(0.93, 0.95, 0.99), vec3(1), smoothstep(-0.3, 0.7, facing)));
        },
        { sun: { sheer: CLAUDE ? inShade().oneMinus().mul(0.95) : 0.95, fuzz: 0.25, pale: 0.14, k: CLAUDE ? inShade().mul(0.8).oneMinus() : 1 } },
      );

  // ---- cloth: fn gives { base, shade, dark (0..1 more shade), ink (0..1 a drawn line) }
  // the shade of the front hair on what lies under it: its outline, moved away from the light, and moving with it
  const shadow = new THREE.DataTexture(new Uint8Array(384 * 384), 384, 384, THREE.RedFormat);
  shadow.magFilter = shadow.minFilter = THREE.LinearFilter;
  const hairShade = () => {
    const move = cloth
        .bend('fall', P, {
          net: vec2(
            mix(U.lead.x, U.lead.y, step(0, P.x)),
            P.y
              .negate()
              .sub(-NETS.fall.top)
              .div(mix(U.lead.z, U.lead.w, step(0, P.x)))
              .clamp(0, NETS.fall.segs),
          ),
        })
        .sub(P),
      q = P.xy.sub(move.xy).sub(vec2(U.key.x.mul(-0.1), -0.055));
    return over(
      texture(shadow, vec2(q.x.sub(BOX.x0).div(BOX.x1 - BOX.x0), q.y.sub(BOX.y0).div(BOX.y1 - BOX.y0)))
        .level(0)
        .r.sub(0.5),
    )
      .mul(over(N.z.sub(0.02)))
      .mul(step(-0.3, P.z));
  };
  const PB = P.sub(vec3(0, LIFT, 0)),
    stuff = (
      net,
      fn,
      { edge = 0.14, one = false, sheer = net === 'tail' ? 1.15 : 0.5, soft = false } = {},
      id = (piece += 1),
      open = !ARMS[mode] /* the drawn shade of her hair belongs to the body, not to an arm that moves */,
    ) =>
      material(
        net,
        () => {
          const k = fn({ aux, P: PB, front: float(frontFacing) }),
            t = (
              one
                ? soft
                  ? smoothstep(edge - 0.045, edge + 0.045, dot(N, U.key)) /* light cloth: a narrow soft edge, a hard one showed every bump */
                  : over(dot(N, U.key).sub(edge))
                : tone(N, edge)
            )
              .mul(float(k.dark ?? 0).oneMinus())
              .mul(open ? hairShade().mul(0.8).oneMinus() : float(1))
              .mul(softShade().mul(0.85).oneMinus()),
            b = k.base,
            s = k.shade,
            d = bright(),
            c = mix(s, b, t)
              .mul(mix(vec3(0.9, 0.9, 0.95), vec3(1.02), smoothstep(-0.4, 0.8, d)))
              .toVar();
          if (k.ink) c.assign(mix(c, s.mul(0.62), k.ink));
          const pulse = smoothstep(
            0.32,
            0.5,
            abs(
              fract(
                P.y
                  .mul(0.55)
                  .add(U.time.mul(0.038 + 0.022 * fractOf(id * 0.618)))
                  .add(P.x.mul(0.2))
                  .add(id * 0.37),
              ).sub(0.5),
            ),
          ).toVar();
          {
            const rich = smoothstep(0.14, 0.03, length(b.sub(col(GOLD[0])))).toVar(),
              day = t.mul(0.75).add(0.25);
            c.assign(mix(c, shone(c, 'thread', P, id, day), rich));
            // drawn lines of light: a pulse runs down them, on every piece in its own time
            if (k.sheen) c.assign(mix(c, col('#d8ffec'), pulse.mul(0.8).add(0.12).mul(k.sheen)));
          }
          if (k.lit) c.assign(mix(c, mix(col('#58d8ae'), col('#e6fff4'), U.glow.mul(0.7).add(pulse.mul(0.6)).min(1)), k.lit));
          return c;
        },
        { sun: { sheer } },
      );
  const plain = (base, shade) => () => ({ base: col(base), shade: col(shade) });
  const GOLD = ['#e6c06c', '#a87440'];
  // a border along the edges of a panel, a fine second line inside it, and the lining on the other side
  const edged =
    (base, shade, { trim = GOLD, wide = 0.055, sides = true, lining = null, second = 0.1, dark = null, ink = null } = {}) =>
    ({ aux, P, front }) => {
      const e = sides ? min(aux.x, aux.y) : aux.y,
        k = max(over(float(wide).sub(e)), second ? line(e.sub(second), 0.007) : 0).mul(trim ? 1 : 0),
        inner = lining ? step(0.5, aux.z) : float(0),
        out = (a, b, i) =>
          mix(
            mix(col(a), col(trim ? trim[i] : a), k),
            lining ? mix(col(lining[i]), col(trim ? trim[i] : a), over(float(wide).sub(e))) : col(a),
            inner,
          );
      return {
        base: out(base, shade, 0),
        shade: out(shade, shade, 1),
        dark: dark ? dark({ aux, P }) : 0,
        ink: max(line(e.sub(wide), 0.004).mul(trim ? 0.8 : 0), ink ? ink({ aux, P }) : 0),
      };
    };
  // Vesper's horns. aux: the outer side (1) to the inner (-1), along it, where on a ridge, how strong the ridges are. Black like lacquer, every ridge with its own light and its own shade; toward the point it glows red, and in the grooves an ember runs up now and then
  const horn = () =>
    material(
      null,
      () => {
        const v = aux.y,
          saw = aux.z,
          d = bright(N),
          lit = over(d.sub(0.12)),
          red = smoothstep(0.42, 0.98, v.add(aux.x.mul(0.05))).toVar(),
          base = mix(col('#34323f'), col('#b3203a'), red),
          shade = mix(col('#121118'), col('#4c0c1c'), red),
          c = mix(shade, base, lit).toVar();
        c.assign(
          mix(
            c,
            mix(col('#6c6a80'), col('#f0586a'), red),
            over(d.sub(0.62))
              .mul(over(saw.sub(0.3)))
              .mul(0.75),
          ),
        ); // the broad light, broken by the ridges
        c.assign(mix(c, mix(col('#c3c8e2'), col('#ffd0c4'), red), over(dot(T, normalize(L.add(eye))).sub(0.955)))); // the small sharp one
        const groove = over(abs(saw.sub(0.9)).sub(0.075))
            .oneMinus()
            .mul(smoothstep(0.02, 0.2, aux.w)),
          run = fract(v.mul(0.8).sub(U.time.mul(0.16)).add(step(0, P.x).mul(0.5))),
          ember = smoothstep(0.32, 0, abs(run.sub(0.5)))
            .mul(smoothstep(0.2, 0.4, v))
            .toVar();
        c.assign(mix(c, mix(col('#07070b'), vec3(1.25, 0.2, 0.16), ember), groove.mul(0.9)));
        return c;
      },
      {
        sun: { sheer: 0, k: smoothstep(0.45, 0.8, aux.y).mul(0.85).oneMinus() /* the thin end would be nothing but orange edge light */ },
        glow: 0.4,
        from: 0.75,
      },
    );
  // a red stone cut as a star: every flat face has its own depth of red, which changes as one goes round
  const ruby = () =>
    shared(`ruby ${mode}`, () =>
      material(
        null,
        () => {
          const face = sin(dot(T, vec3(9.1, 6.3, 5.7)).add(dot(eye, vec3(3.1, 2.2, 1.4))))
              .mul(0.5)
              .add(0.5),
            d = bright(T),
            beat = sin(U.time.mul(1.1)).mul(0.5).add(0.5).pow(3);
          return mix(
            mix(mix(col('#6d0a1e'), col('#d81f3c'), over(d.sub(0.1))), col('#ff6f74'), over(face.sub(0.72)).mul(0.8)),
            col('#ffece4'),
            over(dot(T, normalize(L.add(eye))).sub(0.94)),
          ).add(vec3(0.28, 0.02, 0.04).mul(beat));
        },
        { sun: { sheer: 0.2 }, glow: 0.7, from: 0.6 },
      ),
    );
  const gold = (net = null, id = PIECE) =>
    shared(`gold ${net}`, () =>
      material(
        net,
        () => {
          const d = bright(T),
            c = mix(col('#8a5a35'), col('#d9ad5a'), over(d.sub(0.05)));
          return shone(mix(c, col('#fbe6a6'), over(d.sub(0.82))), 'metal', P, id, 1);
        },
        { sun: { sheer: 0 }, glow: mode === 'halo' ? U.shiny.mul(0.7) : 0.6, from: 0.55 },
      ),
    );
  // The card of her other pair of earrings: matte enamel with a printed picture (jewels.js) in which everything has its own life, like a little paper theatre. The clover sways on its stalk and lies a little deeper than the border, four rows of waves roll against each other, the stars wink. And every gold has its own light: it runs outward along the rays, round the border one way and round the fine line the other way, from wave to wave; all of them are pushed on by the swing of the card, each differently.
  const card = ({ base, flower }) =>
    material(
      null,
      () => {
        const s = step(0, P.x).mul(2).sub(1),
          tw = mix(U.drop.element(5).w, U.drop.element(2).w, step(0, P.x)).toVar(),
          swing = tw.add(U.swing.mul(0.5)).toVar(),
          t = U.time,
          sung = (k) => noteOf((k % 4) / 4 + 0.05) /* with the song every part of the picture has its own voice */,
          slide = vec2(dot(eye, vec3(0.625, 0, s.mul(-0.781))), eye.y).toVar(),
          X = aux.x.mul(512).toVar(),
          Y = aux.y.oneMinus().mul(1126).toVar(),
          lamp = tone(T, 0.05);
        if (CLAUDE)
          return letter({ X, Y, t, swing, lamp, slide, cone: PULSE.cone.mul(PULSE.dance), sung, col }).mul(
            mix(vec3(0.95, 0.9, 0.95), vec3(1), tone(T, 0.02).mul(0.22).add(0.78)),
          );
        const GOLD = col('#d9a94e'),
          LIT = col('#fff4c4'),
          c = base ? texture(base, vec2(aux.x, aux.y)).rgb.toVar() : vec3(0).toVar(),
          lay = (on, paint) => c.assign(mix(c, paint, on)),
          glint = (x, w) => over(float(w).sub(abs(fract(x).sub(0.5)))),
          ink = col('#0e4a42');
        // the rays and the rings of the sun: light goes round them, and a second one runs outward
        const q = vec2(X.sub(256), float(405).sub(Y)).toVar(),
          l = length(q).toVar(),
          angle = atan(q.x, q.y).div(Math.PI * 2),
          rich = smoothstep(0.17, 0.05, length(c.sub(col('#dcae56')))).toVar();
        lay(
          rich.mul(
            max(glint(angle.mul(2).sub(t.mul(0.16)).sub(swing.mul(1.7)), 0.07), glint(l.div(190).sub(t.mul(0.42)), 0.09).mul(step(204, l)))
              .mul(0.95)
              .max(
                over(
                  ripple(0)
                    .mul(30)
                    .sub(abs(l.sub(PULSE.since.mul(620).add(150)))),
                ),
              ),
          ),
          LIT,
        );
        // the clover
        {
          const w = sin(t.mul(0.8))
              .mul(0.09)
              .add(sin(t.mul(0.37)).mul(0.05))
              .add(swing.mul(0.85))
              .toVar(),
            f = q.add(slide.mul(9)).toVar(),
            r = vec2(f.x.mul(cos(w)).sub(f.y.mul(sin(w))), f.x.mul(sin(w)).add(f.y.mul(cos(w)))).toVar(),
            k = floor(atan(r.y, r.x).div(Math.PI / 2)),
            own = noteOf(fract(k.mul(0.25).add(0.55))).toVar(),
            z = r.div(PULSE.cone.mul(0.1).add(own.mul(0.12)).sub(PULSE.dance.mul(0.12)).add(1)).toVar(),
            inside = step(max(abs(z.x), abs(z.y)), 199).mul(step(l, 196)),
            m = texture(flower, z.div(400).add(0.5)).toVar(),
            leaf = m.rgb.mul(own.mul(0.35).add(1)).toVar();
          const band = dot(r, vec2(0.7, 0.71))
            .div(330)
            .add(k.mul(0.23))
            .sub(t.mul(0.11))
            .add(dot(eye, vec3(0.9, 0.5, 0.2)))
            .add(swing.mul(1.1));
          leaf.assign(
            mix(
              leaf,
              col('#eaffe0'),
              glint(band, 0.035)
                .mul(0.75)
                .add(glint(band.add(0.075), 0.01).mul(0.6)),
            ),
          );
          lay(m.a.mul(inside), leaf);
        }
        // four-pointed stars that wink one after the other
        for (const [x, y, r, k] of [
          [92, 738, 42, 0],
          [428, 676, 34, 1.9],
          [400, 828, 25, 3.7],
          [256, 78, 31, 5.1],
        ]) {
          const e = abs(vec2(X.sub(x), Y.sub(y)).add(slide.mul(-5))),
            beat = sin(t.mul(1.5).add(k))
              .mul(0.5)
              .add(0.5)
              .mul(PULSE.dance.mul(0.6).oneMinus())
              .max(sung(Math.round(k)))
              .toVar();
          lay(
            over(
              float(r)
                .mul(beat.mul(PULSE.dance.mul(0.4).add(0.4)).add(0.72))
                .sqrt()
                .sub(e.x.max(1e-3).sqrt())
                .sub(e.y.max(1e-3).sqrt()),
            ),
            mix(GOLD, LIT, smoothstep(0.55, 0.9, beat)),
          );
        }
        // the waves, row before row
        for (const [row, out, mid] of [
          [0, '#3aa17c', '#4fb886'],
          [1, '#2b8c70', '#3aa17c'],
          [2, '#1f7564', '#2b8c70'],
          [3, '#175f57', '#1f7564'],
        ]) {
          const dir = row % 2 ? 1 : -1,
            pitch = 106.64,
            x0 = sin(t.mul(0.55).add(row * 1.7))
              .mul(11 * dir)
              .add(swing.mul(dir * (30 + row * 16)))
              .add(slide.x.mul(row * 7 - 4))
              .add((row % 2) * 53.3),
            n = X.sub(x0).div(pitch).toVar(),
            u0 = n.fract().sub(0.5).mul(pitch).toVar(),
            dy = Y.sub(976 + row * 46)
              .add(
                sung(row)
                  .mul(sin(n.floor().mul(2.1).add(row)).mul(0.35).add(0.65))
                  .mul(26),
              )
              .sub(sin(t.mul(0.9).add(row * 1.3)).mul(6))
              .toVar(),
            top = dy.min(0),
            next = step(length(vec2(u0.sub(pitch), top)), 62).toVar(),
            u = u0.sub(next.mul(pitch)).toVar(),
            id = n.floor().add(next),
            arch = length(vec2(u, top)).toVar(),
            d = length(vec2(u, dy)).toVar();
          lay(over(float(62).sub(arch)), ink);
          lay(over(float(55.8).sub(arch)), col(out));
          lay(
            over(float(41).sub(d)),
            mix(
              col('#cfeecb'),
              LIT,
              glint(
                id
                  .mul(0.19)
                  .add(row * 0.31)
                  .sub(t.mul(0.24))
                  .add(u.div(420))
                  .sub(swing),
                0.1,
              ),
            ),
          );
          lay(over(float(36).sub(d)), col(mid));
          lay(
            over(float(18.6).sub(d)),
            mix(
              col('#e6c06c'),
              LIT,
              smoothstep(
                0.55,
                0.95,
                sin(
                  id
                    .mul(1.1)
                    .add(row * 0.9)
                    .sub(t.mul(1.7))
                    .add(swing.mul(5)),
                ),
              ),
            ),
          );
        }
        // the double border: a broad line and a fine one, on each a light that runs round, against each other
        {
          const p = vec2(X.sub(256), Y.sub(563)),
            run = atan(p.x, p.y.mul(0.46)).div(Math.PI * 2),
            frame = (w, h, r) => {
              const e = abs(p).sub(vec2(w - r, h - r));
              return length(e.max(0)).add(max(e.x, e.y).min(0)).sub(r);
            },
            metal = mix(col('#b98237'), GOLD, lamp);
          lay(
            over(float(5).sub(abs(frame(222, 529, 26)))),
            mix(
              metal,
              LIT,
              max(
                glint(run.mul(2).add(t.mul(0.09)).add(swing.mul(1.3)), 0.055),
                glint(run.mul(2).add(t.mul(0.09)).add(swing.mul(1.3)).add(0.09), 0.014),
              ),
            ),
          );
          lay(over(float(2).sub(abs(frame(206, 513, 16)))), mix(metal, LIT, glint(run.mul(3).sub(t.mul(0.17)).sub(swing.mul(2.1)), 0.09)));
        }
        c.assign(mix(c.mul(vec3(0.7, 0.74, 0.84)), c, lamp)); // under the enamel all of it lies in one shade; on it slides one clean light
        const run = dot(eye, vec3(1.3, 0.9, 0.4))
            .add(aux.x.mul(0.35))
            .add(aux.y.mul(0.5))
            .add(swing.mul(0.35)),
          w = abs(fract(run).sub(0.5));
        return mix(
          c,
          col('#fffdf0'),
          over(float(0.026).sub(w))
            .mul(0.36)
            .add(over(float(0.008).sub(abs(w.sub(0.045)))).mul(0.3)),
        );
      },
      { sun: { sheer: 0, k: 0.8 } },
    );
  const gem = (net = null, id = PIECE) =>
    shared(`gem ${net}`, () =>
      material(
        net,
        () => {
          const d = dot(T, L),
            r = dot(T, eye).max(0),
            beat = sin(U.time.mul(fract(id.mul(0.618)).mul(0.3).add(0.45)).add(id.mul(1.9)))
              .mul(0.5)
              .add(0.5)
              .pow(3); /* a stone glows up from inside, each in its own time */
          const face = sin(dot(T, vec3(9.1, 6.3, 5.7)).add(dot(eye, vec3(3.1, 2.2, 1.4))))
            .mul(0.5)
            .add(0.5);
          /* every flat face has its own depth of green, which changes as one goes round */ return mix(
            mix(
              mix(col('#0f4f46'), col('#2fae83'), max(smoothstep(0.7, -0.5, d), face.pow(1.4).mul(0.85))),
              col('#9ff0c4'),
              smoothstep(0.88, 0.97, face).mul(0.75),
            ),
            col('#e9fff0'),
            over(dot(T, normalize(L.add(eye))).sub(0.955)),
          )
            .mul(smoothstep(0, 0.6, r).mul(0.5).add(0.6))
            .add(
              vec3(0.05, 0.3, 0.2)
                .mul(
                  beat
                    .mul(PULSE.dance.mul(0.6).oneMinus())
                    .add(noteOf(fract(id.mul(0.618))).mul(1.6))
                    .add(PULSE.thump.mul(0.5)),
                )
                .mul(smoothstep(0.35, 0.95, r))
                .mul(0.8),
            );
        },
        { glow: 1.3, from: 0.3 },
      ),
    );

  // The clover (clover.js), in the green of her stones. aux: across a leaf (-1 to 1), from its root to its rim, which leaf, how near the edge. net and more.x: the way out, as long as a leaf. The leaves hinge at the middle: a breath of air and her turning move them a little, each in its own time.
  const clover = () => {
    const out = vec3(attribute('net', 'vec2'), more.x),
      flex = (p) =>
        p.add(
          out.mul(
            aux.y.mul(aux.y.mul(0.5).add(0.5)).mul(
              sin(U.time.mul(1.15).add(aux.z.mul(1.9)).add(P.y))
                .mul(0.085)
                .add(sin(U.time.mul(0.63).add(aux.z.mul(3.1)).add(P.y)).mul(0.05))
                .add(U.swing.mul(sin(aux.z.mul(1.57).add(0.8)).mul(0.6).add(0.55)))
                .add(noteOf(aux.z.mul(0.25).add(0.05)).mul(0.16))
                .add(PULSE.thump.mul(0.07)),
            ),
          ),
        ),
      at = (grow) => place(null, flex(P.add(attribute('normal', 'vec3').mul(grow))));
    const leaf = shared('clover', () => {
      const m = material(
        null,
        () => {
          const x = abs(aux.x),
            y = aux.y,
            d = bright(T),
            c = mix(col('#125a4c'), col('#2a8f73'), over(d.sub(0.1))).toVar();
          c.assign(mix(c, col('#4bbb96'), over(d.sub(0.72)).mul(0.8)));
          // the pale band of a real clover leaf, the vein down its middle with fine ones that leave it, a light rim
          const mark = y.sub(0.56).add(x.mul(0.34));
          c.assign(
            mix(
              c,
              col('#8be3b8'),
              over(float(0.05).sub(abs(mark)))
                .mul(over(float(0.74).sub(x)))
                .mul(0.8),
            ),
          );
          c.assign(
            mix(
              c,
              col('#0d4238'),
              line(aux.x, 0.016)
                .mul(over(float(0.86).sub(y)))
                .mul(0.6),
            ),
          );
          c.assign(
            mix(
              c,
              col('#14574a'),
              line(fract(y.sub(x.mul(0.42)).mul(6.5)).sub(0.5), 0.05)
                .mul(over(float(0.86).sub(aux.w)))
                .mul(over(x.sub(0.03)))
                .mul(0.42),
            ),
          );
          c.assign(
            mix(
              c,
              col('#a5f0cd'),
              over(aux.w.sub(0.92))
                .mul(over(d.add(0.1)))
                .mul(0.6),
            ),
          );
          const run = dot(P, vec3(0.8, 1.6, 0.3)).add(dot(eye, vec3(0.9, 0.5, 0.2)).mul(0.5));
          return mix(
            c,
            col('#f2fff6'),
            over(float(0.03).sub(abs(fract(run.add(aux.z.mul(0.21))).sub(0.5))))
              .mul(over(float(0.8).sub(aux.w)))
              .mul(mode === 'halo' ? 0.5 : 0.85),
          );
        },
        { sun: { sheer: 0.5 }, glow: mode === 'halo' ? U.shiny.mul(0.62) : 0.6, from: mode === 'halo' ? 0.36 : 0.5 },
      );
      m.positionNode = at(0);
      return m;
    });
    const ink = shared('clover ink', () => {
      const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide });
      m.positionNode = at(U.ink.mul(more.y).mul(0.95));
      over3(null, m);
      m.colorNode = Fn(() => dark(sun.burn(col('#0a312d'))))();
      return m;
    });
    return { leaf, ink };
  };

  // A sticker on her bare arm: her clover, printed on holographic foil and strewn with glitter, with the white edge it was cut out with. aux: the place on it (x, y), how far from its edge, -.
  // The foil breaks light into colours by the angle one looks at it from, so its bands run as one goes round her. Every flake of glitter lies a little crooked in its own way and flashes only at its own angle.
  const sticker = () => {
    const m = material(
      null,
      () => {
        const q0 = aux.xy,
          a = atan(q0.x, q0.y),
          note = noteOf(
            fract(
              floor(a.div(Math.PI / 2))
                .mul(0.25)
                .add(0.55),
            ),
          ).toVar() /* four leaves, each springs out on the notes of its own pitch */,
          q = q0.div(mix(float(1), note.mul(0.33).add(PULSE.cone.mul(0.05)).add(0.7).min(1.04), PULSE.dance)).toVar(),
          r = length(q).toVar(),
          leafs = fract(a.div(Math.PI / 2))
            .sub(0.5)
            .mul(Math.PI / 2)
            .toVar(),
          hx = abs(sin(leafs).mul(r)),
          hy = cos(leafs).mul(r),
          t0 = q.y.negate().sub(0.1).div(1.2).clamp(0, 1),
          stalk = length(vec2(q.x.sub(t0.mul(t0).mul(0.16)), q.y.add(0.1).add(t0.mul(1.2)))).sub(0.05),
          leafIn = min(
            length(vec2(hx.sub(0.275), hy.sub(0.73))).sub(0.29),
            max(max(hx.sub(hy.mul(0.86)).mul(0.76), hy.sub(0.82)), hx.add(hy).sub(1).mul(0.707)),
          ).toVar() /* the same drawing as far() in body.js */,
          look = eye,
          rainbow = (h) =>
            cos(h.add(vec3(0, 0.36, 0.68)).mul(Math.PI * 2))
              .mul(0.5)
              .add(0.5);
        const lie = dot(look, vec3(1.5, 1.2, 0.5)),
          run = lie.add(q.x.mul(0.34)).add(q.y.mul(0.2)).add(r.mul(0.12)).add(note.mul(0.22)).toVar(),
          steps = floor(run.mul(9)).div(9),
          foil = mix(rainbow(steps), rainbow(run), 0.35),
          green = mix(col('#1f9a72'), col('#7fe6b0'), smoothstep(0.15, 1, r));
        const c = mix(green, foil.mul(0.86).add(vec3(0.14, 0.24, 0.2)), 0.72)
          .mul(mix(float(1), note.mul(0.5).add(0.74), PULSE.dance))
          .toVar(); /* what is silent lies in the dark, so one sees which leaf sings */
        // the drawing: a vein down every leaf, finer ones that leave it, a darker middle
        const off = sin(leafs).mul(r),
          way = cos(leafs).mul(r);
        c.assign(
          mix(
            c,
            col('#0e5a48'),
            line(off, 0.011)
              .mul(over(float(0.72).sub(way)))
              .mul(0.75)
              .max(
                line(fract(way.sub(abs(off).mul(0.7)).mul(6)).sub(0.5), 0.04)
                  .mul(over(float(0.78).sub(way)))
                  .mul(0.28),
              ),
          ),
        );
        // glitter in two sizes: small flakes, and here and there a star
        for (const [n, some, k, star] of [
          [17, 0.62, 21, false],
          [6.5, 0.6, 13, true],
        ]) {
          const g = q.mul(n).add(star ? 0.3 : 0),
            id = floor(g),
            rnd = (s) => fract(sin(dot(id, vec2(127.1, 311.7)).add(s * 17.3)).mul(43758.5)),
            f = fract(g)
              .sub(0.5)
              .sub(
                vec2(rnd(1), rnd(2))
                  .sub(0.5)
                  .mul(star ? 0.35 : 0.5),
              ),
            tilt = vec3(rnd(3), rnd(4), rnd(5)).sub(0.5).mul(2),
            flash = smoothstep(star ? 0.55 : 0.35, 0.95, sin(dot(look, tilt).mul(k).add(rnd(6).mul(6.28)).add(U.time.mul(0.35)))).toVar(),
            size = flash.mul(star ? 0.42 : 0.24),
            body = star
              ? over(size.max(1e-4).sqrt().sub(abs(f.x).add(1e-5).sqrt()).sub(abs(f.y).add(1e-5).sqrt()))
              : over(size.sub(abs(f.x).add(abs(f.y))));
          c.assign(
            mix(c, mix(vec3(1), rainbow(rnd(7).add(lie)).add(0.35).min(1), star ? 0.12 : 0.45), body.mul(step(rnd(8), some)).mul(step(0.05, flash))),
          );
        }
        // one broad reflection that slides across it
        c.assign(mix(c, vec3(1), over(float(0.07).sub(abs(fract(run.mul(0.8).add(q.y.mul(0.22))).sub(0.5)))).mul(0.34)));
        c.assign(mix(c, col('#0e5a48'), line(leafIn.add(0.012), 0.011).mul(0.8)));
        c.assign(mix(c, vec3(0.93, 1, 0.9), line(leafIn.add(0.062), 0.009).mul(0.55)));
        const stem = mix(col('#0e5a48'), col('#4fc795'), over(stalk.negate().sub(0.018))),
          day = tone(T, 0.02).mul(0.22).add(0.78);
        return mix(mix(col('#fdfffc'), stem, over(stalk.negate())), c, over(leafIn.negate())).mul(mix(vec3(0.9, 0.9, 0.97), vec3(1), day));
      },
      { sun: { sheer: 0, k: 0.5 } },
    );
    return m;
  };

  // The other stickers (stickers.js): printed, with panes of glass and gold leaf. Every pane lies crooked in its own way and lights up when the light, she and the eye stand right for it, with a breath of rainbow before and after; over the gold a sheen wanders. way: how the sticker lies on her arm (aside, up, out).
  const foil = (kind, way) =>
    material(
      null,
      () => {
        const { colour, light } = stickerArt(kind),
          v = (a) => vec3(...a.toArray()),
          q = aux.xy,
          uv2 = q.mul(SCALE).add(0.5),
          c = texture(colour, uv2).rgb.toVar(),
          m = texture(light, uv2).toVar(),
          what = m.b,
          glass = smoothstep(0.2, 0.42, what)
            .mul(smoothstep(0.86, 0.62, what))
            .toVar(),
          leaf = smoothstep(0.7, 0.92, what).toVar(),
          look = vec3(dot(eye, v(way.x)), dot(eye, v(way.y)), dot(eye, v(way.z))).toVar(),
          rainbow = (h) =>
            cos(h.add(vec3(0, 0.36, 0.68)).mul(Math.PI * 2))
              .mul(0.5)
              .add(0.5);
        const crook = m.rg.mul(2).sub(1).toVar(),
          id = fract(crook.x.mul(7.3).add(crook.y.mul(3.1))),
          lie = normalize(
            vec3(crook.add(vec2(sin(U.time.mul(0.6).add(id.mul(6.28))), cos(U.time.mul(0.47).add(id.mul(12)))).mul(0.07)).mul(0.55), 1),
          ),
          half = normalize(look.add(normalize(vec3(0.25, 0.75, 0.8)))),
          note = noteOf(id).toVar() /* and with the song every pane lights up on its own notes */,
          hit = dot(half, lie).toVar(),
          flash = smoothstep(0.955, 0.985, hit).max(note.mul(0.45)).toVar(),
          near2 = smoothstep(0.8, 0.96, hit).max(note).toVar();
        c.assign(mix(c, c.mul(mix(float(0.74), float(1.12), near2)), glass));
        c.assign(mix(c, c.mul(0.45).add(rainbow(dot(look, vec3(0.9, 0.7, 0)).add(id)).mul(0.6)), glass.mul(near2).mul(0.38)));
        c.assign(mix(c, vec3(0.97, 1, 0.94), glass.mul(flash).mul(0.72)));
        const run = dot(q, vec2(0.42, 0.55))
            .add(dot(look, vec3(0.9, 0.8, 0)))
            .add(U.time.mul(0.06)),
          sheen = over(float(0.055).sub(abs(fract(run).sub(0.5)))).max(over(float(0.012).sub(abs(fract(run.add(0.1)).sub(0.5)))));
        c.assign(mix(c, mix(c.mul(vec3(0.72, 0.6, 0.52)), c.mul(1.12), near2), leaf));
        c.assign(mix(c, col('#fff6cf'), leaf.mul(max(flash.mul(0.85), sheen.mul(0.9)))));
        c.assign(
          mix(
            c,
            vec3(1),
            over(float(0.05).sub(abs(fract(run.mul(0.55).add(0.27)).sub(0.5))))
              .mul(0.2)
              .mul(glass),
          ),
        );
        // here and there a star that flashes at its own angle
        {
          const g = q.mul(5.2).add(0.3),
            n = floor(g),
            rnd = (s) => fract(sin(dot(n, vec2(127.1, 311.7)).add(s * 17.3)).mul(43758.5)),
            f = fract(g)
              .sub(0.5)
              .sub(vec2(rnd(1), rnd(2)).sub(0.5).mul(0.35)),
            on = smoothstep(
              0.6,
              0.96,
              sin(
                dot(look, vec3(rnd(3), rnd(4), rnd(5)).sub(0.5).mul(2))
                  .mul(12)
                  .add(rnd(6).mul(6.28))
                  .add(U.time.mul(0.4)),
              ),
            ).toVar(),
            size = on.mul(0.4);
          c.assign(
            mix(
              c,
              vec3(1, 1, 0.95),
              over(size.max(1e-4).sqrt().sub(abs(f.x).add(1e-5).sqrt()).sub(abs(f.y).add(1e-5).sqrt()))
                .mul(step(rnd(8), 0.55))
                .mul(step(0.05, on))
                .mul(max(glass, leaf)),
            ),
          );
        }
        return c.mul(mix(vec3(0.9, 0.9, 0.97), vec3(1), tone(T, 0.02).mul(0.22).add(0.78)));
      },
      { sun: { sheer: 0, k: 0.5 } },
    );

  // ---- glasses
  // The frame is polished dark metal. What it mirrors runs along the wire in clean stretches and slides when one goes round her: the cool window, a thin second one beside it, the gold of her clothes from below, the sunlight from behind along the top.
  const frame = () =>
    material(
      null,
      () => {
        const g = normalize(aux.xy.add(1e-4)),
          straight = aux.z,
          key = normalize(vec2(eye.x.mul(-1.5).sub(0.55), eye.y.mul(-0.8).add(0.8))),
          on = dot(g, key),
          aside = g.x.mul(key.y).sub(g.y.mul(key.x)),
          run = aux.w.add(eye.x.mul(0.35)),
          face = dot(T, eye);
        const slim = (x, a, b, wide) =>
            over(face.sub(mix(float(1.02), float(wide), smoothstep(a, b, x)))) /* a mirrored light runs out to a point along the wire */,
          stretch = mix(
            max(slim(on, 0.84, 0.95, 0.5), slim(float(0.05).sub(abs(aside.sub(0.7))), 0, 0.03, 0.6).mul(step(0, on))),
            max(slim(float(0.16).sub(abs(run.sub(0.3))), 0, 0.07, 0.55), slim(float(0.03).sub(abs(run.sub(0.52))), 0, 0.02, 0.65)),
            straight,
          ),
          low = mix(slim(dot(g, key.negate()), 0.74, 0.96, 0.78), float(0), straight),
          top = over(bright(T).sub(0.4)),
          ridge = over(dot(T, normalize(eye.add(vec3(-0.15, 0.55, 0)))).sub(0.8));
        const wire = CLAUDE ? smoothstep(0.0, -0.12, g.y).mul(straight.oneMinus()) /* hers is lacquer above and gold wire below */ : float(0),
          c = mix(
            mix(CLAUDE ? col('#34101f') : col('#17161c'), CLAUDE ? col('#8a3350') : col('#57505c'), top),
            mix(col('#a8693a'), col('#f0c069'), top),
            wire,
          ).toVar();
        c.assign(mix(c, mix(CLAUDE ? col('#d0607a') : col('#8d8792'), col('#ffe9b4'), wire), ridge.mul(0.55)));
        c.assign(mix(c, col('#f0c47c'), low.mul(wire.oneMinus())));
        c.assign(mix(c, col('#f4fbff'), stretch));
        return c;
      },
      { sun: { sheer: 0, k: 0.9 } },
    );
  // Glass: a domed lens mirrors the tall windows of the room as clean slanted panes that slide as the camera turns, brighter the flatter one looks at it; a coat with a breath of mint and gold low at the rim; the cut edge of the glass. The middle of the eye stays clear.
  const lens = () => {
    const at = aux.xy,
      r = length(at),
      n = normalize(vec3(at.x.mul(0.2), at.y.mul(0.2).add(0.05), 1)),
      R = eye.negate().add(n.mul(dot(eye, n).mul(2))),
      way = R.x.mul(0.86).add(R.y.mul(0.62)),
      bar = way.div(0.92).add(0.62),
      edge = (a, b) => over(float((b - a) / 2).sub(abs(fract(bar.sub((a + b) / 2).add(0.5)).sub(0.5))));
    const inside = over(float(0.92).sub(r)),
      broad = edge(0.06, 0.25).mul(inside),
      slim = edge(0.3, 0.345).mul(inside),
      fade = smoothstep(-0.55, 0.75, at.y).mul(0.75).add(0.25),
      round = normalize(at.add(1e-4)),
      ring = over(r.sub(0.87)).mul(over(float(0.945).sub(r)));
    const cut = ring.mul(max(smoothstep(0.76, 0.8, dot(round, vec2(-0.7, 0.71))), smoothstep(0.9, 0.92, dot(round, vec2(0.7, -0.71))))),
      coat = smoothstep(0.55, 1, r).mul(smoothstep(-0.1, -0.9, dot(round, vec2(-0.5, 0.86)))),
      slant = smoothstep(0.95, 0.35, abs(dot(T, eye)));
    // A shimmer that runs over the glass while she is turned and dies away a while after: a narrow gleam with a finer one behind it, and where it passes the outer corner, there where the glass sits in its frame, a small star opens
    const run = fract(U.sweep).mul(4.4).sub(2.2),
      lie = at.x.mul(0.8).add(at.y.mul(0.6)).sub(run),
      corner = vec2(step(0, P.x).mul(2).sub(1).mul(0.62), 0.6),
      pass = smoothstep(0.75, 0.0, abs(dot(corner, vec2(0.8, 0.6)).sub(run)))
        .mul(U.stir)
        .toVar(),
      sf = abs(at.sub(corner)),
      star = over(pass.mul(0.5).max(1e-4).sqrt().sub(sf.x.add(1e-5).sqrt()).sub(sf.y.add(1e-5).sqrt())).mul(step(0.03, pass)),
      sheen = over(float(0.13).sub(abs(lie)))
        .mul(0.5)
        .add(over(float(0.035).sub(abs(lie.add(0.24)))).mul(0.7))
        .mul(U.stir)
        .mul(smoothstep(0.2, 0.85, r).mul(0.75).add(0.25)),
      rimLight = over(r.sub(0.86))
        .mul(smoothstep(0.55, 0.2, abs(lie)))
        .mul(U.stir)
        .mul(0.9),
      shimmer = max(max(sheen, rimLight), star).toVar();
    const white = max(max(max(broad, slim), cut), shimmer).min(1),
      m = material(null, () => mix(mix(col('#8ff0cf'), col('#ffd58c'), smoothstep(-0.5, 0.6, at.x)), col('#f6fffb'), white), {
        sun: false,
        set: { transparent: true, depthWrite: false, forceSinglePass: true },
      });
    m.opacityNode = float(1).mul(
      max(
        max(broad.mul(0.48), slim.mul(0.66))
          .mul(U.close.mul(0.4).oneMinus())
          .mul(smoothstep(0.35, 0.85, r).mul(0.7).add(0.3)) /* over the eye itself the glass stays clear */
          .mul(fade)
          .mul(slant.mul(0.5).add(1)),
        max(max(cut.mul(0.95), shimmer), coat.mul(0.26)),
      )
        .add(0.02)
        .mul(smoothstep(0.08, 0.4, abs(dot(T, eye)))),
    );
    return m;
  };
  return {
    U,
    figure,
    eyes,
    lids,
    cast: shadow,
    at: () => mode,
    mode: (m) => {
      mode = m;
    },
    body: (on) => {
      mode = on ? 'body' : 'head';
    },
    sticker,
    foil,
    INK,
    GOLD,
    skin,
    hand,
    face,
    hair,
    stuff,
    plain,
    edged,
    gold,
    gem,
    horn,
    ruby,
    card,
    clover,
    frame,
    lens,
    inkOf,
    lines,
    faceInk,
    behind,
    near,
    fore,
    nearness,
    sun,
  };
}
