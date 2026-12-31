// Three more halos beside the garland of jewels.js, made of the same things (gold thread, stones, clovers that open and close) and moved by the same hand (toon.js, afloat): the ring floats, leans and turns, what has the seat -2 runs the other way.
// sun: two rings with lace between them and long blades of light. moon: a crescent that grows from a thread to a broad plate, with stars that hang from its thin side. four: the ring itself is the outline of her clover.
import { TAU, V, cord, lerp, sheet } from './build.js';

// fine: one thin ring with a small spray of clovers. disc: stands upright behind her head like the rose window of a church. shards: a broken crown of crystals that hover, held by nothing. orbit: two tilted rings that turn against each other round a clover, with small worlds on them.
import { STAGE } from './claude/mascot.js';
import { starHalo } from './vesper/star.js';
export const SEATS = {
  mascot: STAGE,
  star: { at: V(0, 0.6, -1.58), up: V(0, -0.1, 1).normalize(), face: 0.5 } /* clear of the hair behind her, its lower side furthest */,
  disc: { at: V(0, 0.86, -1.16), up: V(0, 0.1, 1).normalize(), face: 3.2 },
  orbit: { at: V(0, 1.68, -0.1), up: V(0, 0.985, 0.17).normalize(), face: 1.4 },
  shards: { at: V(0, 1.5, -0.12), up: V(0, Math.cos(0.26), Math.sin(0.26)), face: 0.8 },
  fine: { at: V(0, 1.5, -0.12), up: V(0, Math.cos(0.38), Math.sin(0.38)), face: 0.7 },
};

// k: what jewels.js lends: on(angle, radius, height), X Y Z (the plane of the ring), M (its middle), seated, ball, bloom, twig, drop, and the lists leaves, golden, stones
export const MORE = {
  star: starHalo,
  sun({ on, Y, M, seated, ball, bloom, golden, stones }) {
    const ring = (r, w, y = 0) =>
      golden.push(
        seated(
          cord((t) => on(t * TAU, r, y), w, { loop: true, rows: 200, cols: 8 }),
          M,
          -1,
        ),
      );
    ring(0.595, 0.013);
    ring(0.685, 0.017);
    for (const d of [0, Math.PI])
      golden.push(
        seated(
          cord(
            (t) => {
              const a = t * TAU;
              return on(a, 0.64 + 0.032 * Math.sin(a * 24 + d), 0.012 * Math.cos(a * 24 + d));
            },
            0.0062,
            { loop: true, rows: 480, cols: 6 },
          ),
          M,
          -1,
        ),
      );
    // the blades: a long one, short, middle, short; each has a ridge along its middle, and the long ones rise a little like a crown
    for (let k = 0; k < 48; k++) {
      const a = ((k + 0.5) / 48) * TAU + (TAU / 96) * 5,
        kind = k % 6,
        long = kind === 0 ? 0.27 : kind === 3 ? 0.165 : kind % 2 ? 0.075 : 0.11,
        wide = kind === 0 ? 0.021 : kind === 3 ? 0.016 : 0.011,
        lift = kind === 0 ? 0.07 : 0.02,
        S = on(a + 0.01)
          .sub(on(a - 0.01))
          .normalize();
      golden.push(
        seated(
          sheet(8, 8, (v, u) => {
            const q = u * TAU,
              w = wide * (v < 0.22 ? 0.45 + 2.5 * v : ((1 - v) / 0.78) ** 0.85) + 0.0006;
            return on(a, 0.7 + long * v, lift * v * v)
              .addScaledVector(S, Math.cos(q) * w)
              .addScaledVector(Y, Math.sin(q) * w * 0.5);
          }),
          M,
          -1,
        ),
      );
      if (kind === 0) {
        stones.push(seated(ball(on(a, 0.712, 0.018), 0.021, 1), M, -1));
        golden.push(seated(ball(on(a, 0.985, 0.075), 0.0095), M, -1));
      }
    }
    for (let k = 0; k < 8; k++) bloom(k, on((k / 8) * TAU, 0.7, 0.012), k % 2 ? 0.1 : 0.13);
    // inside, a fine ring of beads that turns against it
    golden.push(
      seated(
        cord((t) => on(t * TAU, 0.5), 0.0075, { loop: true, rows: 160 }),
        M,
        -2,
      ),
    );
    for (let k = 0; k < 32; k++) (k % 4 ? golden : stones).push(seated(ball(on((k / 32) * TAU, 0.5), k % 4 ? 0.011 : 0.02), M, -2));
  },
  moon({ on, Y, M, seated, ball, bloom, twig, golden, stones }) {
    const outer = 0.8,
      inner = (a) => {
        const e = 0.125,
          r = 0.655;
        return -e * Math.cos(a) + Math.sqrt(r * r - (e * Math.sin(a)) ** 2);
      },
      mid = (a) => (outer + inner(a)) / 2; // two circles that do not share their middle: broad in front (a = 0), a thread behind
    golden.push(
      seated(
        sheet(240, 16, (v, u) => {
          const a = v * TAU,
            q = u * TAU,
            w = (outer - inner(a)) / 2,
            c = Math.cos(q),
            s = Math.sin(q);
          return on(a, mid(a) + c * w, s * lerp(0.009, 0.026, w / 0.14) * (1 - 0.35 * c * c));
        }),
        M,
        -1,
      ),
    );
    for (const [r, w] of [
      [() => outer, 0.0125],
      [inner, 0.0095],
    ])
      golden.push(
        seated(
          cord((t) => on(t * TAU, r(t * TAU)), w, { loop: true, rows: 240, cols: 7 }),
          M,
          -1,
        ),
      );
    golden.push(
      seated(
        cord(
          (t) => {
            const a = lerp(-2.0, 2.0, t);
            return on(a, lerp(inner(a), outer, 0.5 + 0.36 * Math.sin(t * TAU * 9)), 0.032 * Math.min(1, (outer - inner(a)) / 0.2));
          },
          0.0052,
          { rows: 340, cols: 6 },
        ),
        M,
        -1,
      ),
    ); // a vine wanders over the plate
    for (const [k, a, size] of [
      [0, 0, 0.2],
      [1, 0.46, 0.145],
      [7, -0.46, 0.145],
      [2, 0.86, 0.115],
      [6, -0.86, 0.115],
      [3, 1.2, 0.088],
      [5, -1.2, 0.088],
    ])
      bloom(k, on(a, mid(a), 0.034), size);
    for (const s of [1, -1])
      for (const a of [0.245, 0.67, 1.04, 1.4]) stones.push(seated(ball(on(s * a, mid(a), 0.03), 0.024 - a * 0.008, 0.8), M, -1));
    for (const s of [1, -1])
      for (const a of [1.55, 1.85, 2.15])
        twig(on(s * a, outer), on(s * (a + 0.02), outer).sub(on(s * a, outer)), s * a, 0.115 - (a - 1.55) * 0.05, 4);
    // the stars hang from the thin side, each on its own thread, like a mobile
    const star = (c, r, a) => {
      const S = on(a + 0.01)
          .sub(on(a - 0.01))
          .normalize(),
        O = c.clone().sub(M).addScaledVector(Y, -c.clone().sub(M).dot(Y)).normalize();
      return sheet(2, 48, (v, u) => {
        const q = u * TAU,
          e = r / (Math.abs(Math.cos(q)) ** 0.62 + Math.abs(Math.sin(q)) ** 0.62) ** 1.62,
          w = v === 0.5 ? 1 : 0;
        return c
          .clone()
          .addScaledVector(S, Math.sin(q) * e * w)
          .addScaledVector(Y, Math.cos(q) * e * w * 1.25)
          .addScaledVector(O, (v - 0.5) * r * 0.5);
      });
    };
    for (const [a, l, r] of [
      [2.32, 0.075, 0.036],
      [2.6, 0.13, 0.048],
      [2.88, 0.085, 0.034],
      [Math.PI + 0.02, 0.17, 0.062],
      [3.42, 0.09, 0.036],
      [3.7, 0.135, 0.046],
      [3.96, 0.07, 0.034],
    ]) {
      golden.push(
        seated(
          cord((t) => on(a, outer - 0.006, -l * t), 0.0034, { rows: 5, cols: 5 }),
          M,
          -1,
        ),
        seated(star(on(a, outer - 0.006, -l - r), r, a), M, -1),
        seated(ball(on(a, outer - 0.006, -l * 0.45), 0.0075), M, -1),
      );
    }
    golden.push(
      seated(
        cord((t) => on(t * TAU, 0.44), 0.0065, { loop: true, rows: 140 }),
        M,
        -2,
      ),
    );
    for (let k = 0; k < 20; k++)
      (k % 5 ? golden : stones).push(seated(ball(on((k / 20) * TAU, 0.44), 0.008 + 0.014 * Math.sin((k / 20) * Math.PI)), M, -2)); // beads that wax and wane
  },
  four({ on, M, seated, ball, bloom, twig, drop, golden, stones }) {
    const way = (a, R) => R * (0.66 + 0.34 * (Math.cos(2 * a) ** 2 + 0.006) ** 0.36),
      at = (t, R, y = 0) => {
        const a = t * TAU;
        return on(a, way(a, R), y);
      },
      line = (R, w, y = 0) =>
        golden.push(
          seated(
            cord((t) => at(t, R, y), w, { loop: true, rows: 320, cols: 8 }),
            M,
            -1,
          ),
        );
    line(0.9, 0.024);
    line(0.815, 0.0095);
    for (const d of [0, Math.PI])
      golden.push(
        seated(
          cord((t) => at(t, 0.9 + 0.036 * Math.sin(t * TAU * 28 + d), 0.036 * Math.cos(t * TAU * 28 + d)), 0.0066, {
            loop: true,
            rows: 560,
            cols: 6,
          }),
          M,
          -1,
        ),
      );
    for (let k = 0; k < 40; k++) {
      const t = (k + 0.5) / 40;
      golden.push(seated(ball(at(t, 0.857), 0.0098), M, -1));
    }
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU,
        b = a + TAU / 8;
      bloom(k * 2, on(a, way(a, 0.9) + 0.02, 0.012), 0.185);
      bloom(k * 2 + 1, on(b, way(b, 0.9) + 0.03, 0.016), 0.125);
      drop(a, way(a, 0.9), k * 2);
      stones.push(seated(ball(on(b, way(b, 0.9) - 0.075, 0), 0.027, 1.2), M, -1));
      golden.push(
        seated(
          cord((t) => on(b, way(b, 0.9) - 0.075 + 0.033 * Math.sin(t * TAU), 0.036 * Math.cos(t * TAU)), 0.0055, { loop: true, rows: 20, cols: 6 }),
          M,
          -1,
        ),
      );
      // the vein of every leaf: a stem from the notch side that runs in and rolls up
      for (const s of [1, -1])
        golden.push(
          seated(
            cord(
              (t) => {
                const w = a + s * 0.5 * (1 - t) ** 1.3,
                  r = lerp(way(w, 0.9), 0.585, Math.sin((t * Math.PI) / 2));
                return on(w, r, 0.012 * Math.sin(t * Math.PI));
              },
              (v) => 0.0085 - 0.004 * v,
              { rows: 30, cols: 6 },
            ),
            M,
            -1,
          ),
        );
      stones.push(seated(ball(on(a, 0.572), 0.021), M, -1));
      golden.push(
        seated(
          cord(
            (t) => on(a, lerp(0.585, way(a, 0.815), t)),
            (v) => 0.0075 - 0.003 * v,
            { rows: 8, cols: 6 },
          ),
          M,
          -1,
        ),
      );
      for (const s of [1, -1])
        for (const q of [0.25, 0.42]) {
          const w = a + s * q,
            p = on(w, way(w, 0.9)),
            ahead = on(w + s * 0.02, way(w + s * 0.02, 0.9)).sub(p);
          twig(p, ahead, w, 0.12, k * 2);
        }
    }
    golden.push(
      seated(
        cord((t) => on(t * TAU, 0.42), 0.0085, { loop: true, rows: 140 }),
        M,
        -2,
      ),
    );
    for (let k = 0; k < 20; k++)
      (k % 5 ? golden : stones).push(seated(ball(on((k / 20) * TAU, 0.42), k % 5 ? 0.012 : 0.023, k % 5 ? 1 : 1.3), M, -2));
  },
  fine({ on, M, seated, ball, bloom, twig, drop, golden }) {
    const R = 0.72,
      m = 0.42;
    golden.push(
      seated(
        cord((t) => on(t * TAU, R), 0.0088, { loop: true, rows: 220, cols: 8 }),
        M,
        -1,
      ),
    );
    // the spray: a large clover, smaller ones to both sides, then leaves, then beads that run out to nothing
    for (const [k, d, size, out] of [
      [0, 0, 0.2, 0.01],
      [1, 0.27, 0.135, 0.02],
      [7, -0.25, 0.145, 0.015],
      [2, 0.47, 0.09, 0.01],
      [6, -0.47, 0.085, 0.01],
    ])
      bloom(k, on(m + d, R + out, 0.012), size);
    for (const s of [1, -1]) {
      for (const [d, size] of [
        [0.62, 0.12],
        [0.76, 0.1],
        [0.89, 0.08],
        [1.0, 0.06],
      ]) {
        const a = m + s * d;
        twig(on(a, R), on(a + s * 0.02, R).sub(on(a, R)), a, size, 3);
      }
      for (let i = 0; i < 6; i++) golden.push(seated(ball(on(m + s * (1.12 + i * 0.13), R), 0.0165 - i * 0.0017), M, -1));
    }
    drop(m, R, 0);
    bloom(4, on(m + Math.PI, R, 0.01), 0.1);
    for (const s of [1, -1]) twig(on(m + Math.PI + s * 0.1, R), on(m + Math.PI + s * 0.12, R).sub(on(m + Math.PI + s * 0.1, R)), 4, 0.075, 4);
  },
  disc({ on, Y, M, seated, ball, bloom, golden, stones }) {
    const ring = (r, w, seat = -1, y = 0) =>
      golden.push(
        seated(
          cord((t) => on(t * TAU, r, y), w, { loop: true, rows: 240, cols: 8 }),
          M,
          seat,
        ),
      );
    ring(0.93, 0.019);
    ring(0.845, 0.0085);
    // pointed arches from clover to clover, as in a window
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU,
        b = a + TAU / 16;
      bloom(k, on(a, 0.93, 0.03), k % 2 ? 0.125 : 0.19);
      for (const s of [1, -1])
        golden.push(
          seated(
            cord(
              (t) => on(b + s * (TAU / 16) * (1 - t) ** 1.0 * Math.cos(t * 0.9), 0.93 + 0.255 * Math.sin((t * Math.PI) / 2)),
              (v) => 0.0125 - 0.005 * v,
              { rows: 34, cols: 7 },
            ),
            M,
            -1,
          ),
        );
      golden.push(seated(ball(on(b, 1.225), 0.014), M, -1));
      stones.push(seated(ball(on(b, 1.055, 0.004), 0.034, 1), M, -1));
      golden.push(
        seated(
          cord((t) => on(b, 1.055).add(on(b + Math.sin(t * TAU) * 0.042, 1.055 + Math.cos(t * TAU) * 0.047).sub(on(b, 1.055))), 0.0062, {
            loop: true,
            rows: 24,
            cols: 6,
          }),
          M,
          -1,
        ),
      );
      // a blade of light over every clover
      golden.push(
        seated(
          sheet(8, 8, (v, u) => {
            const q = u * TAU,
              w = (k % 2 ? 0.014 : 0.019) * (v < 0.25 ? 0.4 + 2.4 * v : ((1 - v) / 0.75) ** 0.9) + 0.0006,
              S = on(a + 0.01)
                .sub(on(a - 0.01))
                .normalize();
            return on(a, 1.02 + (k % 2 ? 0.16 : 0.25) * v)
              .addScaledVector(S, Math.cos(q) * w)
              .addScaledVector(Y, Math.sin(q) * w * 0.5);
          }),
          M,
          -1,
        ),
      );
    }
    // the inner wheel turns the other way: beads, and thin half moons back to back
    ring(0.74, 0.0075, -2);
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * TAU;
      (k % 3 ? golden : stones).push(seated(ball(on(a, 0.74), k % 3 ? 0.0105 : 0.021), M, -2));
      if (k % 3 === 0)
        golden.push(
          seated(
            cord(
              (t) => {
                const q = lerp(-1.15, 1.15, t);
                return on(a + q * 0.115, 0.74 + 0.062 * Math.cos(q * 1.36));
              },
              (v) => 0.002 + 0.0055 * Math.sin(v * Math.PI),
              { rows: 20, cols: 6 },
            ),
            M,
            -2,
          ),
        );
    }
  },
  shards({ on, X, Y, Z, M, seated, ball, bloom, golden, stones }) {
    // a crystal: six sides, a long point above, a short one below, every face flat
    const crystal = (a, r, y, h, w, lean) => {
      const c = on(a, r, y),
        O = X.clone().multiplyScalar(Math.sin(a)).addScaledVector(Z, Math.cos(a)),
        D = Y.clone().addScaledVector(O, lean).normalize(),
        S = V().crossVectors(O, Y).normalize(),
        E = V().crossVectors(D, S),
        at = (i, q, k) => {
          const b = (i / 6) * TAU + 0.26;
          return c
            .clone()
            .addScaledVector(D, q * h)
            .addScaledVector(S, Math.cos(b) * w * k)
            .addScaledVector(E, Math.sin(b) * w * k * 0.8);
        },
        rows = [
          [-0.42, 0.001],
          [-0.2, 0.86],
          [0.14, 1],
          [0.58, 0.001],
        ];
      stones.push(
        ...Array.from({ length: 6 }, (_, i) =>
          rows.slice(1).map((_, j) => {
            const [y0, k0] = rows[j],
              [y1, k1] = rows[j + 1],
              mid = c;
            const g = sheet(
                1,
                1,
                (v, u) => {
                  const y = v < 0.5 ? y0 : y1,
                    k = v < 0.5 ? k0 : k1;
                  return at(i + (u < 0.5 ? 0 : 1), y, k);
                },
                { closed: false, flip: false },
              ),
              n = g.attributes.normal,
              p = V(n.getX(0) + n.getX(3), n.getY(0) + n.getY(3), n.getZ(0) + n.getZ(3)).normalize(),
              out = at(i + 0.5, (y0 + y1) / 2, 1)
                .sub(mid)
                .addScaledVector(D, (-(y0 + y1) / 2) * h);
            if (p.dot(out) < 0) {
              p.negate();
              const x = g.index.array;
              for (let q = 0; q < x.length; q += 3) [x[q + 1], x[q + 2]] = [x[q + 2], x[q + 1]];
            }
            for (const name of ['normal', 'soft']) for (let q = 0; q < n.count; q++) g.attributes[name].setXYZ(q, p.x, p.y, p.z);
            return seated(g, c, -3);
          }),
        ).flat(),
      );
    };
    const N = 10;
    for (let k = 0; k < N; k++) {
      const a = (k / N) * TAU,
        big = k % 2 === 0,
        tall = k === 0 ? 0.52 : big ? 0.4 : 0.25;
      crystal(a, 0.76, big ? 0.05 : 0.0, tall, big ? 0.05 : 0.034, big ? 0.2 : 0.3);
      if (big) for (const s of [1, -1]) crystal(a + s * 0.13, 0.775, -0.02, 0.15, 0.022, 0.45);
    }
    // what is left of the ring: arcs that run out thin at both ends, a second one under them, and buds in the gaps
    for (let k = 0; k < 5; k++) {
      const m = ((k + 0.5) / 5) * TAU;
      for (const [r, y, half, w] of [
        [0.69, -0.02, 0.5, 0.0145],
        [0.63, -0.045, 0.34, 0.0075],
      ])
        golden.push(
          seated(
            cord(
              (t) => on(m + lerp(-half, half, t), r, y),
              (v) => 0.0015 + w * Math.sin(v * Math.PI) ** 0.5,
              { rows: 50, cols: 8 },
            ),
            M,
            -1,
          ),
        );
      bloom(k * 2 + 1, on(m, 0.7, 0.005), 0.115);
      for (const s of [1, -1]) golden.push(seated(ball(on(m + s * 0.57, 0.69, -0.02), 0.0125), M, -1));
    }
  },
  orbit({ on, X, Y, Z, M, seated, ball, bloom, twig, golden, stones }) {
    // a tilted circle: r its size, tilt how steep, to where it rises
    const way = (r, tilt, to) => {
      const A = X.clone().multiplyScalar(Math.cos(to)).addScaledVector(Z, Math.sin(to)),
        B = V().crossVectors(Y, A).multiplyScalar(Math.cos(tilt)).addScaledVector(Y, Math.sin(tilt));
      return (a) =>
        M.clone()
          .addScaledVector(A, Math.cos(a) * r)
          .addScaledVector(B, Math.sin(a) * r);
    };
    const one = way(0.7, 0.5, 0.45),
      two = way(0.54, -0.8, 1.9),
      small = way(0.33, 0.1, 0),
      thread = (f, w, seat) =>
        golden.push(
          seated(
            cord((t) => f(t * TAU), w, { loop: true, rows: 200, cols: 8 }),
            M,
            seat,
          ),
        );
    thread(one, 0.0125, -1);
    thread(two, 0.0095, -2);
    thread(small, 0.006, -1);
    for (let k = 0; k < 16; k++) golden.push(seated(ball(small((k / 16) * TAU), k % 4 ? 0.0085 : 0.015), M, -1));
    bloom(0, M.clone().addScaledVector(Y, 0.0), 0.25);
    golden.push(seated(ball(M.clone().addScaledVector(Y, -0.05), 0.03, 0.8), M, -1));
    // the worlds: stones, one with a ring of its own, one a small moon beside it, and a clover that rides along
    const world = (f, a, r, seat, belt) => {
      const c = f(a);
      stones.push(seated(ball(c, r, 1), M, seat));
      if (belt) {
        const P = V()
            .crossVectors(X, V(0.35, 1, 0.2).normalize())
            .normalize(),
          Q = V().crossVectors(V(0.35, 1, 0.2).normalize(), P);
        for (const [k, w] of [
          [1.62, 0.0065],
          [1.95, 0.0035],
        ])
          golden.push(
            seated(
              cord(
                (t) =>
                  c
                    .clone()
                    .addScaledVector(P, Math.cos(t * TAU) * r * k)
                    .addScaledVector(Q, Math.sin(t * TAU) * r * k),
                w,
                { loop: true, rows: 40, cols: 6 },
              ),
              M,
              seat,
            ),
          );
      }
    };
    world(one, 0.7, 0.062, -1, true);
    world(one, 2.9, 0.036, -1);
    golden.push(seated(ball(one(3.12), 0.017), M, -1));
    world(two, 4.0, 0.045, -2, true);
    golden.push(seated(ball(two(1.2), 0.03), M, -2), seated(ball(two(1.38), 0.013), M, -2));
    bloom(3, one(4.7), 0.13);
    for (const d of [-0.16, 0.16]) twig(one(4.7 + d), one(4.7 + d * 1.2).sub(one(4.7 + d)), 0, 0.085, 3);
    // small marks along the great ring, as on an instrument
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * TAU,
        p = one(a),
        O = p.clone().sub(M).normalize(),
        l = k % 4 ? 0.014 : 0.03;
      golden.push(
        seated(
          cord(
            (t) => p.clone().addScaledVector(O, t * l + 0.008),
            (v) => 0.0042 * (1 - 0.6 * v),
            { rows: 3, cols: 5 },
          ),
          M,
          -1,
        ),
      );
    }
  },
};
