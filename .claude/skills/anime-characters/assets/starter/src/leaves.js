// The clovers in the air round her. All of them real leaves with two sides, the same shape as on her clothes (clover.js): a few drift past, and when the clover opens in her eyes a ring of them bursts open round her head.
// Each begins as a point of gold. The point springs out, holds its breath, and throws open leaf after leaf; at the end the leaves snap shut one by one and the point pops. Nothing in it moves evenly: everything hangs on springs that shoot past their goal.
// Light goes through a leaf: seen from the side the sun does not reach, it glows yellow green with its veins dark in it, so a clover that turns lights up and goes out again.
import * as THREE from 'three/webgpu';
import {
  Fn,
  abs,
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  cos,
  cross,
  dot,
  float,
  fract,
  fwidth,
  length,
  max,
  mix,
  normalize,
  positionGeometry,
  positionWorld,
  sin,
  smoothstep,
  step,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { uniform } from './girl/values.js';
import { TAU, V, clamp, lerp, merge, seeded, sheet, smooth } from './girl/build.js';
import { cloverShape } from './girl/clover/leaf.js';
import { SUN } from './girl/sun.js';
import { CLAUDE, VESPER } from './girl/who.js';
import { RAYS } from './girl/claude/mascot.js';

const DRIFT = 22,
  SINGLE = 8,
  RING = 11,
  CRUMBS = 56,
  FIRST = DRIFT + SINGLE + RING + CRUMBS + 1,
  ALL = FIRST,
  STRIDE = 16; // whole clovers and single leaves that drift, the ring round her head, the gold specks it throws off, and one that opens by itself now and then
// where the ring stands: right and up of the middle of her face, toward the eye, size. Free of her face, her ears and her halo
const SEATS = [
  [-1.24, 0.82, -0.9, 0.141],
  [1.52, 1.02, 0.1, 0.108],
  [-2.02, 0.5, 0.5, 0.096],
  [1.98, 0.3, -0.7, 0.144],
  [-1.72, -0.46, 0.55, 0.134],
  [1.66, -0.62, 0.7, 0.096],
  [-1.5, 1.42, -0.2, 0.091],
  [1.02, 1.3, -1.0, 0.12],
  [-1.3, -1.22, -0.8, 0.113],
  [1.86, -1.22, 0.45, 0.139],
  [2.5, 0.92, -0.3, 0.089],
];
const spring = (s, goal, speed, damp, dt) => {
  const n = Math.max(1, Math.ceil(dt / 0.006)),
    h = dt / n;
  for (let i = 0; i < n; i++) {
    s.v += ((goal - s.x) * speed * speed - 2 * damp * speed * s.v) * h;
    s.x += s.v * h;
  }
  return s.x;
};

export function createLeaves(scene, camera, sun) {
  const meshes = []; // made ready only after her first picture (prepare), so that she opens sooner
  const N = V(0, 0, 1),
    shape = cloverShape(V(), N, { size: 1, up: V(0, 1, 0), fine: 0.55, line: 1, loose: 0 }),
    part = (g, id) => {
      const a = g.attributes.aux;
      for (let i = 0; i < a.count; i++) a.setZ(i, id);
      return g;
    };
  // flat and plain, four hearts side by side: small as they are, a clover has to be known at once by its outline. Cupped like bowls they were strange things
  {
    const p = shape.leaves.attributes.position,
      a = shape.leaves.attributes.aux;
    for (let i = 0; i < p.count; i++) {
      const k = Math.round(a.getZ(i)),
        w = (k + 0.5) * (Math.PI / 2) + 0.06,
        dx = Math.sin(w),
        dy = Math.cos(w),
        x = p.getX(i),
        y = p.getY(i),
        l = Math.max(0, x * dx + y * dy - 0.05),
        s = (x * -dy + y * dx) * 1.12;
      p.setXYZ(i, dx * l - dy * s, dy * l + dx * s, p.getZ(i) * 0.4);
    }
    shape.leaves.computeVertexNormals();
  }
  // round Claude it is her burst that drifts: twelve rays, three to each of the four parts that open
  const rays = () =>
    merge(
      RAYS.map((r, i) =>
        sheet(7, 8, (v, u) => {
          const a = u * TAU,
            y = lerp(0.12, 1.02 * r.l, v),
            w = (0.098 - 0.03 * v) * Math.sqrt(Math.max(0, 1 - clamp((v - 0.86) / 0.14) ** 2)),
            s = Math.cos(a) * w,
            dx = Math.sin(r.a),
            dy = Math.cos(r.a),
            p = V(dx * y - dy * s, dy * y + dx * s, Math.sin(a) * 0.035 * (v < 1 ? 1 : 0));
          p.aux = [Math.cos(a), v, Math.floor(((((r.a / TAU) % 1) + 1) % 1) * 4), 0.9 * v];
          return p;
        }),
      ),
    );
  // round Vesper morning stars: eight tapering blades, folded along their middle, a long one after a short one
  const blades = () =>
    merge(
      Array.from({ length: 8 }, (_, i) =>
        sheet(7, 8, (v, u) => {
          const a = u * TAU,
            A = (i / 8) * TAU,
            l = i % 2 ? 0.6 : i % 4 ? 0.95 : 1.25,
            y = lerp(0.04, l, v),
            w = 0.15 * (1 - v) ** 1.15 * (i % 2 ? 0.8 : 1),
            s = Math.cos(a) * w,
            dx = Math.sin(A),
            dy = Math.cos(A),
            h = Math.asin(Math.sin(a)) / 1.571,
            p = V(dx * y - dy * s, dy * y + dx * s, h * 0.075 * (1 - v));
          p.aux = [Math.cos(a), v, Math.floor(i / 2), 0.9 * v];
          return p;
        }),
      ),
    );
  const base = merge(
      VESPER ? [blades(), part(shape.bead, 4)] : CLAUDE ? [rays(), part(shape.bead, 4)] : [shape.leaves, part(shape.bead, 4), part(shape.stalk, 5)],
    ),
    g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  for (const k of ['position', 'normal', 'aux', 'more']) g.setAttribute(k, base.attributes[k]);
  g.instanceCount = ALL;
  // one line of numbers for every clover: place and size, how it is turned, how far each leaf is open, then bead, stalk, flash, tone
  const data = new THREE.InstancedInterleavedBuffer(new Float32Array(ALL * STRIDE), STRIDE);
  data.setUsage(THREE.DynamicDrawUsage);
  ['place', 'turned', 'open4', 'rest'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(data, 4, i * 4)));
  const line = uniform(0.004),
    key = vec3(...V(-0.42, 0.55, 0.72).normalize().toArray()),
    light = vec3(...SUN.toArray()),
    aux = attribute('aux', 'vec4'),
    place = attribute('place', 'vec4'),
    turned = attribute('turned', 'vec4'),
    open4 = attribute('open4', 'vec4'),
    rest = attribute('rest', 'vec4'),
    is = (k) => step(abs(aux.z.sub(k)), 0.4);
  const round = (v) => v.add(cross(turned.xyz, cross(turned.xyz, v).add(v.mul(turned.w))).mul(2)),
    leafy = step(aux.z, 3.5);
  const o = is(0).mul(open4.x).add(is(1).mul(open4.y)).add(is(2).mul(open4.z)).add(is(3).mul(open4.w)),
    a = o.oneMinus().mul(1.3),
    out = normalize(positionGeometry.xy.add(vec2(1e-6, 0)));
  const lean = (v) => {
    const r = dot(v.xy, out),
      h = v.z,
      side = v.xy.sub(out.mul(r));
    return vec3(out.mul(r.mul(cos(a)).sub(h.mul(sin(a)))).add(side), r.mul(sin(a)).add(h.mul(cos(a))));
  }; // shut, the leaves stand up together like a bud
  const normal = normalize(round(mix(attribute('normal', 'vec3'), lean(attribute('normal', 'vec3')), leafy))),
    at = (grow) => {
      const p = positionGeometry,
        q = mix(p.mul(mix(rest.x, rest.y, is(5))), lean(p).mul(smoothstep(0, 0.55, o).mul(0.7).add(o.mul(0.3)).max(0)), leafy);
      return round(q.mul(place.w)).add(place.xyz).add(normal.mul(grow));
    };
  const over = (x) => {
      const w = fwidth(x).max(1e-5);
      return smoothstep(w.mul(-0.7), w.mul(0.7), x);
    },
    c3 = (h) => vec3(...new THREE.Color(h).toArray()),
    nor = normal.toVarying(),
    info = vec4(rest.z, rest.w, leafy, is(4)).toVarying();
  const paint = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  paint.positionNode = at(0);
  paint.colorNode = Fn(() => {
    const n = normalize(nor).toVar(),
      eye = normalize(cameraPosition.sub(positionWorld)),
      face = dot(n, eye).sign(),
      m = n.mul(face).toVar(),
      lit = over(dot(m, key).sub(0.12)),
      x = abs(aux.x),
      y = aux.y,
      tone = info.y;
    const beam = sun.beam(positionWorld).min(1),
      day = beam.mul(0.85).add(0.4).mul(sun.U.power),
      shade = mix(c3('#1d8063'), c3('#38913f'), tone),
      green = mix(c3('#4cc08f'), c3('#86cf5c'), tone),
      c = mix(shade, green, lit).toVar();
    c.assign(
      mix(
        c,
        mix(c, c3('#dcffd6'), 0.6),
        over(float(0.05).sub(abs(y.sub(0.52).add(x.mul(0.34)).sub(m.x.mul(0.45)).sub(m.y.mul(0.3)))))
          .mul(over(float(0.72).sub(x)))
          .mul(lit)
          .mul(0.6),
      ),
    );
    const vein = over(float(0.022).sub(x)).mul(over(float(0.88).sub(y)));
    // the sun on the far side of the leaf: it comes through, the more the squarer it falls
    const through = smoothstep(0.08, 0.72, dot(m, light).negate()).mul(day).toVar();
    c.assign(mix(c, mix(c3('#8fe04a'), c3('#e4f57a'), smoothstep(0.2, 1, aux.w)).mul(day.mul(0.6).add(0.85)), through.min(1).mul(0.92)));
    c.assign(mix(c, c.mul(CLAUDE ? vec3(0.9, 0.7, 0.6) : VESPER ? vec3(0.75, 0.4, 0.4) : vec3(0.42, 0.6, 0.45)), vein.mul(0.6)));
    c.assign(
      mix(
        c,
        CLAUDE ? vec3(1.15, 0.95, 0.7) : VESPER ? vec3(1.1, 0.62, 0.55) : vec3(0.95, 1.1, 0.75),
        over(aux.w.sub(0.93)).mul(lit.mul(0.35).add(through.mul(0.6)).min(0.8)),
      ),
    );
    c.addAssign(
      vec3(1, 0.86, 0.55)
        .mul(smoothstep(0.35, 0.95, dot(m, light)))
        .mul(day)
        .mul(0.35),
    ); // and on the near side it lies on it
    const gold = mix(mix(c3('#b57a35'), c3('#f0c25a'), lit), vec3(1.7, 1.5, 0.95), info.x.mul(0.85).min(1));
    c.assign(mix(mix(c3('#4fa766'), gold, info.w), c, info.z));
    return mix(c, CLAUDE ? vec3(1.35, 0.95, 0.6) : VESPER ? vec3(1.4, 0.5, 0.42) : vec3(0.86, 1.3, 0.72), info.x.mul(0.5).min(0.5).mul(info.z));
  })();
  const ink = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide });
  ink.positionNode = at(
    line
      .mul(attribute('more', 'vec2').y)
      .mul(smoothstep(0, 0.12, place.w))
      .mul(mix(smoothstep(0.1, 0.6, rest.x), smoothstep(0.2, 0.7, o), leafy)),
  );
  ink.colorNode = c3('#0a322b');
  for (const m of [paint, ink]) {
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.visible = false;
    meshes.push(mesh);
    mesh.renderOrder = 1;
    scene.add(mesh);
  }

  // the light of a point: a soft glow and a star of four rays, on a card that always looks at the eye
  {
    const card = new THREE.InstancedBufferGeometry(),
      sq = new THREE.PlaneGeometry(2, 2);
    card.index = sq.index;
    card.setAttribute('position', sq.attributes.position);
    for (const k of ['place', 'rest', 'turned']) card.setAttribute(k, g.attributes[k]);
    card.instanceCount = ALL;
    const m = new THREE.NodeMaterial();
    Object.assign(m, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const power = rest.z.min(1).mul(smoothstep(0.05, 0.6, rest.x)),
      size = place.w.mul(rest.x.mul(0.5).add(0.55)).mul(1.9).min(0.4).mul(power.mul(0.6).add(0.4)).mul(step(0.02, power));
    m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(place.xyz, 1)).add(vec4(positionGeometry.xy.mul(size), size.mul(0.3), 0)));
    const at2 = positionGeometry.xy.toVarying(),
      k = power.toVarying(),
      w = turned.z.mul(2.2).toVarying();
    m.fragmentNode = Fn(() => {
      const q = vec2(at2.x.mul(cos(w)).sub(at2.y.mul(sin(w))), at2.x.mul(sin(w)).add(at2.y.mul(cos(w)))),
        l = length(q),
        e = abs(q),
        ray = max(
          smoothstep(0.045, 0, e.x.mul(e.y.mul(1.5).add(0.35))).mul(smoothstep(0.95, 0.1, e.y)),
          smoothstep(0.045, 0, e.y.mul(e.x.mul(1.5).add(0.35))).mul(smoothstep(0.95, 0.1, e.x)),
        ),
        core = smoothstep(0.19, 0.13, l);
      return vec4(
        vec3(1, 0.86, 0.5)
          .mul(smoothstep(1, 0, l).pow(3).mul(0.55))
          .add(vec3(1.1, 1.05, 0.7).mul(ray.mul(ray).mul(smoothstep(1, 0.2, l))))
          .add(vec3(0.5, 0.5, 0.4).mul(core))
          .mul(k),
        1,
      );
    })();
    const mesh = new THREE.Mesh(card, m);
    mesh.frustumCulled = false;
    mesh.visible = false;
    meshes.push(mesh);
    mesh.renderOrder = 15;
    scene.add(mesh);
  }

  const rnd = seeded(57),
    E = new THREE.Euler(0, 0, 0, 'YXZ'),
    Q = new THREE.Quaternion(),
    QY = new THREE.Quaternion(),
    UP = V(0, 1, 0),
    AT = V(),
    P2 = V(),
    UP2 = V(),
    TURN = new THREE.Quaternion(),
    X = V(),
    Z = V();
  const put = (i, p, size, q, open, bead, stalk, flash, tone) =>
    data.array.set([p.x, p.y, p.z, Math.max(0, size), q.x, q.y, q.z, q.w, ...open, bead, stalk, flash, tone], i * STRIDE);
  const bud = (o) => ({
    on: false,
    age: 0,
    gone: 9,
    wait: 0,
    go: { x: 0, v: 0 },
    dot: { x: 0, v: 0 },
    spin: { x: 0, v: 0 },
    all: { x: 0, v: 0 },
    leaf: Array.from({ length: 4 }, () => ({ x: 0, v: 0 })),
    flash: 0,
    popped: false,
    w: rnd() * 6,
    ...o,
  });
  // those that drift. Each has a life like the ring's: a point of gold comes, bursts open, sails along for some seconds, folds up and pops; then it begins somewhere else
  const drift = Array.from({ length: DRIFT + SINGLE }, (_, i) =>
    bud({
      one: i >= DRIFT,
      size: i >= DRIFT ? 0.066 + rnd() * 0.035 : 0.066 + rnd() * 0.05,
      tone: rnd() < 0.35 ? 1 : 0,
      s: [0, 0, 0, rnd()],
      rest: rnd() * 5,
      left: 0,
      flick: { x: 0, v: 0, to: 0 },
    }),
  );
  const buds = [...SEATS, [0, 0, 0, 0.2]].map(([x, y, z, size], i) =>
    bud({ x, y, z, size, tone: i % 3 === 2 ? 1 : 0, tip: [(rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.8, rnd() * 1.57] }),
  );
  const lone = buds[RING],
    crumbs = Array.from({ length: CRUMBS }, () => ({ t: 9, long: 1, p: V(), v: V(), size: 0 }));
  let clapped = 0,
    crumb = 0,
    yaw = null,
    lit = false,
    next = 6,
    clock = 0,
    born = 1e9; // born: when they were ready to be seen; from then on they grow in
  const throwOff = (b, n, fast) => {
    for (let k = 0; k < n; k++) {
      const c = crumbs[crumb++ % CRUMBS],
        w = (k / n) * TAU + b.w;
      c.t = 0;
      c.long = 0.28 + Math.random() * 0.2;
      c.p.copy(b.at ?? V());
      c.v
        .set(0, 0, 0)
        .addScaledVector(X, Math.cos(w) * fast)
        .addScaledVector(UP, Math.sin(w) * fast + 0.25);
      c.size = 0.055 + Math.random() * 0.045;
    }
  };
  const start = (b, wait) => {
      b.on = true;
      b.age = -wait;
      b.popped = b.burst = false;
      b.turns = Math.random() < 0.5 ? -1 : 1;
      b.spin.x = -2.6 * b.turns;
      b.spin.v = 0;
    },
    stop = (b, wait) => {
      if (b.on) {
        b.on = false;
        b.gone = -wait;
        b.popped = false;
      }
    };

  // one bud, one step of time
  function live(b, dt) {
    b.age += dt;
    b.gone += dt;
    const c = b.on ? b.age : -1,
      busy = b.on ? c > 0 : b.gone < 1.4;
    if (!b.on && b.gone < 0 && b.age > 0) return hold(b, b.age, dt);
    if (!busy) {
      if (!b.on && b.gone >= 1.4) {
        b.go.x = b.dot.x = b.all.x = 0;
        b.go.v = b.dot.v = b.all.v = 0;
        for (const l of b.leaf) l.x = l.v = 0;
      }
      return b.dot.x > 0.002;
    }
    return b.on ? hold(b, c, dt) : fold(b, b.gone, dt);
  }
  function hold(b, c, dt) {
    // out: the point shoots out and swells, draws itself in, and then every leaf by itself
    spring(b.go, 1, 15, 0.42, dt);
    spring(b.dot, c < 0.17 ? 1.9 : c < 0.3 ? 0.75 : 1, 26, 0.4, dt);
    spring(b.all, c < 0.3 ? 0.62 : 1, 17, 0.32, dt);
    b.leaf.forEach((l, k) => spring(l, c > 0.28 + k * 0.055 ? 1 : 0, 21, 0.3, dt));
    spring(b.spin, c > 0.26 ? 0 : -2.6 * b.turns, 8.5, 0.4, dt);
    if (c > 0.31 && !b.burst) {
      b.burst = true;
      b.flash = 1;
      throwOff(b, 2, 1.7);
    }
    b.flash *= Math.exp(-5.5 * dt);
    return true;
  }
  function fold(b, c, dt) {
    // away: it breathes in, snaps shut leaf by leaf while it whirls, the point hangs there for a moment and pops
    spring(b.all, c < 0.13 ? 1.22 : 0.8, 24, 0.5, dt);
    b.leaf.forEach((l, k) => spring(l, c > 0.12 + k * 0.05 ? 0 : 1.12, 30, 0.62, dt));
    for (const l of b.leaf) l.x = Math.max(0, l.x);
    b.spin.x += b.turns * dt * 13 * smooth(0.05, 0.3, c) * smooth(0.62, 0.35, c);
    spring(b.dot, c < 0.36 ? 1 : c < 0.5 ? 0.7 : c < 0.6 ? 2.4 : 0, c > 0.6 ? 34 : 26, c > 0.6 ? 1 : 0.45, dt);
    b.dot.x = Math.max(0, b.dot.x);
    if (c > 0.56 && !b.popped) {
      b.popped = true;
      b.flash = 1;
      throwOff(b, 1, 0.9);
    }
    b.flash *= Math.exp(-7 * dt);
    return b.dot.x > 0.004 || c < 0.7;
  }
  // sign: how far the clover in her eyes is open; seen: 0 when one is on the way into her eye, tall: how much of her the picture shows
  function update(dt, time, { ring = false, haste = 1, seen = 1, song = null, mid = null, tall = 10, high = 1000, still = false } = {}) {
    clock += dt;
    seen *= smooth(0, 1.6, clock - born);
    if (clock < born) ring = false;
    line.value = clamp((1.25 * tall) / high, 0.0018, 0.022);
    camera.matrixWorld.extractBasis(X, AT, Z);
    const now = Math.atan2(Z.x, Z.z);
    yaw ??= now;
    let off = now - yaw;
    off -= Math.round(off / TAU) * TAU;
    yaw += off * (1 - Math.exp(-5 * dt));
    if (still) yaw = now; // the ring comes round with the one who looks, a little late, so one sees that it has depth
    QY.setFromAxisAngle(UP, yaw);
    X.set(Math.cos(yaw), 0, -Math.sin(yaw));
    Z.set(Math.sin(yaw), 0, Math.cos(yaw));
    if (!lit && ring) {
      lit = true;
      buds.slice(0, RING).forEach((b, i) => start(b, 0.02 + 0.045 * i + 0.04 * Math.random()));
    } else if (lit && !ring) {
      lit = false;
      buds.slice(0, RING).forEach((b, i) => stop(b, 0.022 * (RING - i)));
    } // haste: turned quickly past, all of it goes quicker, so that it is there with her face
    // The song never decides when they come and go: that belongs to the clover in her eyes. But while they are there they dance. At rest every leaf is drawn in a little, so that it has room to spring out: all of them with the bass, and each on the notes of its own pitch
    const k0 = song?.dance ?? 0,
      sings = (n) => (song ? song.notes[n % 4] : 0),
      bass = clamp(song?.cone ?? 0, -0.25, 1.1),
      leafOf = (o, n) => o * (1 - 0.42 * k0 + 0.3 * bass + 0.36 * sings(n)),
      sizeOf = (n) => 1 - 0.1 * k0 + 0.2 * bass + 0.14 * sings(n);
    if (song?.beat && lit && !still)
      for (let n = 0; n < 2; n++) {
        const b = buds[(Math.random() * RING) | 0];
        if (b.on && b.age > 0.8 && b.at) throwOff(b, 2, 1.5);
      }
    if (clock > next && !still) {
      next = clock + 8 + Math.random() * 8;
      if (!lone.on && !lit && seen > 0.9) {
        const s = Math.random() < 0.5 ? -1 : 1,
          far = smooth(4, 11, tall);
        Object.assign(lone, {
          x: s * (1.55 + Math.random() * 0.5 + far * 0.9),
          y: 0.7 - Math.random() * (1.4 + far * 4.4),
          z: 0.1,
          size: (0.1 + Math.random() * 0.04) * (1 + 0.5 * far),
        });
        start(lone, 0);
        lone.until = clock + 3.4;
      }
    }
    if (lone.on && clock > lone.until) stop(lone, 0);
    const wide = (tall * camera.aspect) / 2;
    buds.forEach((b, j) => {
      const i = DRIFT + SINGLE + j;
      if (dt > 0) b.there = live(b, dt * (j < RING ? haste : 1));
      if (!b.there || seen < 0.01) return put(i, AT.set(0, -99, 0), 0, Q, [0, 0, 0, 0], 0, 0, 0, 0);
      const room = Math.min(Math.abs(b.x), Math.max(1.25, wide - b.size * 1.1)) * Math.sign(b.x),
        go = b.go.x,
        x = room * (0.62 + 0.38 * go),
        y = lerp(-0.1, b.y, 0.55 + 0.45 * go) + Math.sin(time * 1.5 + b.w) * 0.045,
        z = b.z - 0.5 * (1 - go);
      AT.set(0, 0, 0)
        .addScaledVector(X, x + Math.cos(time * 1.1 + b.w) * 0.025)
        .addScaledVector(UP, y)
        .addScaledVector(Z, z);
      b.at = AT.clone();
      E.set(
        0.12 + b.tip[0] + 0.2 * Math.sin(time * 1.25 + b.w * 1.7),
        b.tip[1] + 0.28 * Math.sin(time * 0.95 + b.w),
        b.tip[2] + b.spin.x + 0.16 * Math.sin(time * 0.8 + b.w * 2),
      );
      E.z += (j % 2 ? 0.2 : -0.2) * (song?.swell ?? 0);
      Q.copy(QY).multiply(new THREE.Quaternion().setFromEuler(E));
      put(
        i,
        AT,
        b.size * b.all.x * sizeOf(j) * seen,
        Q,
        b.leaf.map((l, n) => leafOf(l.x, j + n)),
        b.dot.x * (0.95 + 0.35 * (1 - clamp(b.leaf[3].x))),
        smooth(0.4, 1, b.leaf[2].x),
        clamp(b.flash + 0.8 * (1 - clamp(b.leaf[0].x)) + 0.3 * sings(j) * clamp(b.leaf[0].x)),
        b.tone,
      );
    });
    crumbs.forEach((c, j) => {
      const i = DRIFT + SINGLE + RING + 1 + j;
      c.t += dt;
      if (c.t > c.long) return put(i, AT.set(0, -99, 0), 0, Q, [0, 0, 0, 0], 0, 0, 0, 0);
      c.v.multiplyScalar(Math.exp(-3.2 * dt));
      c.v.y -= 0.5 * dt;
      c.p.addScaledVector(c.v, dt);
      const k = c.t / c.long;
      Q.identity();
      put(i, c.p, c.size * seen, Q, [0, 0, 0, 0], Math.sin(Math.PI * Math.min(1, k * 0.8 + 0.25)) * (1 - k * k) * 1.5, 0, 1, 0);
    });
    // those that drift: on one slow wind that goes round her and up. Where the song bursts in all that rest come at once; with the snare every second one flicks round
    const low = lerp(-1.6, -9.4, smooth(4, 12, tall)),
      high1 = lerp(1.3, 2.3, smooth(4, 12, tall)),
      across = Math.min(3.9, Math.max(1.7, wide * 0.92)),
      folk = still ? 0 : dt;
    if (song?.clap) clapped++;
    drift.forEach((d, i) => {
      if (folk > 0) {
        d.rest -= folk;
        d.left -= folk;
        if (song?.first) d.rest = Math.min(d.rest, 0.04 * (i % 9));
        if (!d.on && d.gone >= 1.4 && d.rest <= 0) {
          d.s = [Math.random(), Math.random(), Math.random(), Math.random()];
          d.born = time;
          d.y0 = lerp(low, high1, (i * 0.618 + Math.random() * 0.25) % 1);
          d.r0 = lerp(1.7, across, Math.sqrt(d.s[2]));
          {
            const side = (i + clapped) % 2 ? 1 : -1;
            d.a0 = yaw + side * (Math.PI / 2 + (Math.random() - 0.55) * 1.5);
          }
          start(d, 0);
          d.left = 6 + Math.random() * 6;
        } else if (d.on && d.left <= 0) {
          stop(d, 0);
          d.rest = 1.6 + Math.random() * 1.6;
        }
        d.there = live(d, folk);
        if (song?.clap && (i + clapped) % 2) d.flick.to += (i % 4 < 2 ? 1 : -1) * (Math.PI / 2);
        spring(d.flick, d.flick.to, 13, 0.5, folk);
      }
      if (still) {
        d.born ??= 0;
        d.r0 ??= 2 + rnd() * 1.6;
        d.a0 ??= rnd() * TAU;
        d.y0 ??= lerp(low, high1, (i * 0.618) % 1);
        d.go.x = d.all.x = d.dot.x = d.there = 1;
        d.leaf.forEach((l) => {
          l.x = 1;
        });
      }
      if (!d.there || d.born === undefined || seen < 0.01) return put(i, AT.set(0, -99, 0), 0, Q, [0, 0, 0, 0], 0, 0, 0, 0);
      const t = time - d.born,
        [, s1, s2, s3] = d.s,
        y = d.y0 + t * (0.1 + 0.07 * s3) - 0.25 * (1 - d.go.x),
        a = d.a0 + t * 0.06 * (s3 < 0.5 ? 1 : 1.5) + Math.sin(t * 0.5 + s1 * 6) * 0.12,
        r = d.r0 + Math.sin(t * 0.4 + s1 * 9) * 0.16;
      AT.set(Math.sin(a) * r, y + Math.sin(time * 0.6 + a * 2) * 0.1, Math.cos(a) * r);
      d.at = (d.at ?? V()).copy(AT);
      const side = Math.abs(AT.dot(X)),
        ahead = AT.dot(Z),
        body = lerp(1.6, 2.2, smooth(-2.5, -5.5, y)),
        free = Math.max(smooth(body * 0.75, body * 1.0, side), smooth(0.1, -0.5, ahead)),
        w = t * (0.32 + 0.3 * s3) + d.w;
      if (free < 0.4 && d.on) d.left = Math.min(d.left, 0); // what would pass before her folds up
      E.set(Math.sin(w * 0.8) * 0.5 + 0.1, Math.sin(w * 1.15) * 0.75, w * 0.5 + s2 * 6 + d.spin.x + d.flick.x);
      Q.copy(QY).multiply(new THREE.Quaternion().setFromEuler(E));
      /* they sway and wheel, but show their face: seen on edge a clover is a mere stroke */ const open = clamp(d.leaf[0].x),
        size = d.size * (1 + 0.45 * smooth(4, 12, tall)) * smooth(0, 0.3, free) * seen * d.all.x * (d.one ? 1.15 : 1) * sizeOf(i) * 1.04;
      put(
        i,
        AT,
        size,
        Q,
        d.one ? [leafOf(d.leaf[0].x, i), 0, 0, 0] : d.leaf.map((l, n) => leafOf(l.x, i + n)),
        d.dot.x * (d.one ? 1.5 * (1 - open) : 1.5),
        d.one ? 0 : smooth(0.4, 1, d.leaf[2].x),
        clamp(d.flash + 0.8 * (1 - open) + 0.34 * sings(i) * open),
        d.tone,
      );
    });
    data.needsUpdate = true;
  }
  return {
    update,
    buds,
    meshes,
    async prepare(renderer) {
      for (const m of meshes) m.visible = true;
      const done = Promise.all(
        meshes.map((m) =>
          renderer.compileAsync(m, camera, scene.parent ?? scene /* the stage of one of the two is only a group: it has to be the scene itself */),
        ),
      );
      for (const m of meshes) m.visible = false;
      try {
        await done;
      } catch (e) {
        console.error('leaves not made ready:', e);
      }
      for (const m of meshes) m.visible = true;
      born = clock;
    },
  };
}
