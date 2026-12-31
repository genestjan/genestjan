// Her earrings hang: from the hook in the ear a short chain, under it the pendant, with weight. They know where her hair is (cloth.js, cover) and lie on the outside of it, however she turns; so nothing of them can ever sink into a lock.
// They swing slowly, like something small with real weight, and turn a little about their own chain. A long chain of many joints bent like a worm and trembled: two pieces are enough.
import { V, clamp } from './build.js';
import { CLAUDE, TUCKED, VESPER } from './who.js';
import { earAt } from './head.js';

// top: how far under the hook the first joint is; seg: the chain; after it comes the pendant
export const DROP = {
  lobe: [0.425, -0.7] /* where in the ear */,
  hook: earAt(0.425, -0.7, 0),
  along: 0.425 * earAt(1, 0).distanceTo(earAt(0, 0)),
  top: 0.05,
  seg: TUCKED ? 0.262 : 0.15 /* Claude's hangs lower: her ear lies under her hair, and only a long chain brings the whole card out of it */,
  joints: 3,
};
// the pairs she has. long: from the end of the chain to the end of the pendant; wide: half its width; heavy: how fast it swings, air: how soon it comes to rest, twist: how far it turns about its chain
export const PAIRS = {
  chain: { long: VESPER ? 0.38 : 0.27, wide: 0.11, heavy: 34, air: 1.9, twist: 1 },
  card: { long: CLAUDE ? 0.56 : 0.48, wide: 0.105, heavy: 40, air: 2.1, twist: 1.35 },
};
const HEAD = V(0, -1.1, -0.1);
export const headed = (p, a) => {
  const q = p.clone().sub(HEAD),
    [sx, cx, sy, cy, sz, cz] = a.flatMap((v) => [Math.sin(v), Math.cos(v)]),
    x = q.x * cx + q.z * sx,
    z = q.z * cx - q.x * sx,
    y = q.y * cy + z * sy;
  return q.set(x * cz - y * sz, y * cz + x * sz, z * cy - q.y * sy).add(HEAD);
};
const H = 1 / 120,
  FLAT = 0.8; // FLAT: how much of its length must at least hang down

export function createDrops(cloth, U) {
  let pair = PAIRS.chain,
    left = 0;
  const long = (i) => (i === 2 ? pair.long : DROP.seg),
    side = [1, -1].map((s) => {
      const at = V(DROP.hook.x * s, DROP.hook.y - DROP.top, DROP.hook.z),
        p = Array.from({ length: 3 }, (_, i) => at.clone().add(V(0, -DROP.seg * i, 0)));
      return { s, at, p, q: p.map((v) => v.clone()), need: [-9, -9, -9], w: 0, v: 0 };
    });
  // how far out her hair reaches there. The way out is given softly: when a lock swings against it, it is taken along and not struck
  const feel = (o, now) => {
    for (
      let i = TUCKED ? 2 : 1 /* Claude's ears lie under her hair: the chain stays in there, and only the pendant leans out between the locks */;
      i < 3;
      i++
    ) {
      const p = o.p[i],
        m = o.p[i - 1],
        r = i === 2 ? pair.wide : 0.03;
      let n = -9;
      for (const f of i === 2 ? (CLAUDE ? [1, 0.7] : [1, 0.65, 0.3]) : [1])
        n = Math.max(n, cloth.cover(m.x + (p.x - m.x) * f, m.y + (p.y - m.y) * f, m.z + (p.z - m.z) * f, r, o.s, 0));
      n += i === 2 ? 0.06 : 0.035;
      const was = o.need[i];
      o.need[i] = now || was < -8 || n < -8 ? n : was + (n - was) * (n > was ? 0.22 : 0.035);
    }
  };
  const settle = (o, n) => {
    for (let k = 0; k < n; k++)
      for (let i = 1; i < 3; i++) {
        const a = o.p[i - 1],
          b = o.p[i],
          L = long(i);
        if (b.x * o.s < o.need[i]) {
          const d = o.need[i] - b.x * o.s;
          b.x += o.s * d;
          o.q[i].x += o.s * d;
        }
        const dx = b.x - a.x,
          dy = b.y - a.y,
          dz = b.z - a.z,
          f = L / (Math.hypot(dx, dy, dz) || 1e-6);
        b.set(a.x + dx * f, a.y + dy * f, a.z + dz * f);
        const low = a.y - L * FLAT;
        if (b.y > low) {
          const flat = Math.hypot(b.x - a.x, b.z - a.z) || 1e-6,
            w = (L * Math.sqrt(1 - FLAT * FLAT)) / flat;
          b.set(a.x + (b.x - a.x) * w, low, a.z + (b.z - a.z) * w);
        }
      }
  };
  const send = () => {
    side.forEach((o, k) => o.p.forEach((p, i) => U.drop.array[k * 3 + i].set(p.x, p.y, p.z, o.w)));
  };
  const mid = V(),
    show = () => {
      const k = clamp(left / H);
      side.forEach((o, j) =>
        o.p.forEach((p, i) => {
          if (i && o.p0) mid.lerpVectors(o.p0[i], p, k);
          else mid.copy(p);
          U.drop.array[j * 3 + i].set(mid.x, mid.y, mid.z, o.p0 ? o.w0 + (o.w - o.w0) * k : o.w);
        }),
      );
    }; // more pictures than steps: between the last two (cloth.js, send)
  // the ear moves under them: what hangs stays behind for a moment. x: outward
  const jerk = (x, y) => {
    for (const o of side)
      for (let i = 1; i < 3; i++) {
        o.p[i].x -= x * o.s * 0.8;
        o.p[i].y -= y * 0.5;
      }
  };
  // the song: a push about the chain, and the pendant is tossed out a little; it swings on by itself
  const toss = (k) => {
    for (const o of side) {
      o.v += k * o.s;
      o.p[2].x += Math.abs(k) * 0.011 * o.s;
      o.p[2].y += Math.abs(k) * 0.004;
      o.p[2].z += k * 0.008;
    }
  };
  return {
    side,
    jerk,
    toss,
    wear(name) {
      pair = PAIRS[name];
      for (const o of side) {
        o.p[2].copy(o.p[1]).y -= pair.long;
        o.q[2].copy(o.p[2]);
        o.need.fill(-9);
      }
    },
    update(dt, head, still) {
      const a = [head.x, head.y, head.z];
      for (const o of side) o.p[0].copy(headed(o.at, a));
      if (still) {
        for (const o of side) {
          o.w = o.v = 0;
          for (let i = 1; i < 3; i++) o.p[i].copy(o.p[i - 1]).y -= long(i);
          for (let k = 0; k < 4; k++) {
            feel(o, true);
            settle(o, 4);
          }
          o.p.forEach((p, i) => o.q[i].copy(p));
        }
        send();
        return;
      }
      left = Math.min(left + dt, 0.05);
      const n = Math.floor(left / H);
      left -= n * H;
      const turn = -cloth.spin * H,
        s = Math.sin(turn),
        c = Math.cos(turn),
        f = 1 - pair.air * H;
      for (let k = 0; k < n; k++)
        for (const o of side) {
          if (k === n - 1) {
            o.p0 ||= o.p.map((v) => v.clone());
            o.p.forEach((v, i) => o.p0[i].copy(v));
            o.w0 = o.w;
          }
          for (let i = 1; i < 3; i++) {
            const p = o.p[i],
              q = o.q[i],
              spun = (v) => {
                const x = v.x,
                  z = v.z + 0.1;
                v.x = x * c + z * s;
                v.z = z * c - x * s - 0.1;
              };
            spun(p);
            spun(q);
            const vx = clamp(p.x - q.x, -0.03, 0.03),
              vy = clamp(p.y - q.y, -0.03, 0.03),
              vz = clamp(p.z - q.z, -0.03, 0.03);
            q.copy(p);
            p.x += vx * f;
            p.y += vy * f - pair.heavy * H * H;
            p.z += vz * f;
          }
          if (!(k & 1)) feel(o, false);
          settle(o, 3);
          o.v += (-o.w * 22 - o.v * 1.7 - clamp(cloth.spin, -6, 6) * 1.5 * pair.twist * o.s) * H;
          o.w = clamp(o.w + o.v * H, -0.42, 0.42);
        }
      show();
    },
  };
}
