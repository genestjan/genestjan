// What the little fellow on Claude's head has on his mind while he dances, when one looks down on him. No bubble: a line of text beside him as Claude Code writes it while it works. Before it stands the spark that never rests: from a point it opens to four rays, to six, to twelve and back again, in small quick steps; the line is written letter by letter and a light runs through it over and over. Now and then he only thinks.
// The words are painted once for every line; all that moves is reckoned, so nothing is sent to the graphics card while it runs.
import * as THREE from 'three/webgpu';
import { Fn, abs, cos, float, max, mix, sin, smoothstep, step, texture, uv, vec2, vec3, vec4 } from 'three/tsl';
import { lerp, smooth } from '../build.js';
import { uniform } from '../values.js';
import { spark } from './gaze.js';
// what he says, and behind it, dim, what Claude Code would write in brackets
export const LINES = [
  ['Thinking…'],
  ['I’m having fun!'],
  ['Boogieing…'],
  ['Look at my moves!'],
  ['Thinking…', '(about lunch)'],
  ['Hi up there!'],
  ['Vibing…', '(12s)'],
  ['Best seat in the house!'],
  ['Pondering…', '(next step: spin)'],
  ['One, two, hop!'],
  ['Clauding…'],
  ['I love this song!'],
  ['Thinking…', '(hard)'],
  ['Her hair is so soft!'],
  ['Shimmying…', '(max effort)'],
  ['Dance with me!'],
];
const W = 1536,
  H = 200,
  SIZE = 88,
  LEFT = 190,
  FONT = `600 ${SIZE}px "Cascadia Code", Consolas, monospace`,
  REST = 0.7,
  BEAT = 0.12;
// the steps of the spark: how far its rays are out, in four groups (the twelve o'clock and its opposite, the four beside them, three and nine o'clock, all between), and how broad
const STEPS = [
    [0.16, 0.16, 0.16, 0.16],
    [0.95, 0.12, 0.95, 0.12],
    [0.9, 0.9, 0.12, 0.12],
    [1, 1, 0.45, 0.2],
    [0.92, 0.92, 0.92, 0.92],
    [1.06, 1.06, 1.06, 1.06],
  ],
  ORDER = [0, 1, 2, 3, 4, 5, 5, 4, 3, 2, 1],
  GROUP = [0, 3, 1, 2, 1, 3];
export function createChat(stage, camera, at) {
  const cv = Object.assign(document.createElement('canvas'), { width: W, height: H }),
    g = cv.getContext('2d'),
    map = new THREE.CanvasTexture(cv);
  Object.assign(map, { colorSpace: THREE.NoColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
  const U = {
      rays: uniform(new THREE.Vector4(0.2, 0.2, 0.2, 0.2)),
      shown: uniform(0) /* how far the line is written, 0 to 1 of the picture */,
      time: uniform(0),
      show: uniform(0),
      px: uniform(0.01),
    },
    c3 = (h) => vec3(...new THREE.Color(h).toArray());
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false }),
    geo = new THREE.PlaneGeometry(W / H, 1),
    mesh = new THREE.Mesh(geo, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 44;
  stage.add(mesh);
  m.fragmentNode = Fn(() => {
    const u = uv(),
      x = u.x.mul(W / H).toVar(),
      s = texture(map, u).toVar(),
      on = step(u.x, U.shown)
        .mul(step((LEFT * 0.8) / W, u.x))
        .toVar(),
      w = U.px.mul(0.8),
      cut = (v) => smoothstep(w.negate(), w, v),
      T = U.time;
    // the light that runs through the words, slantwise
    const run = x
        .add(u.y.mul(0.35))
        .sub(T.mul(3.1).mod(W / H + 2.4))
        .add(0.6),
      lit = smoothstep(0.62, 0, abs(run)).toVar(),
      ink = c3('#2a120e'),
      word = mix(mix(c3('#ffa67e'), c3('#fff6ec'), lit), c3('#d9b3a2'), s.b.mul(0.85)).toVar();
    const q = vec2(x.sub(0.48), u.y.sub(0.5)).toVar(),
      a = T.mul(0.35),
      p = vec2(q.x.mul(cos(a)).sub(q.y.mul(sin(a))), q.x.mul(sin(a)).add(q.y.mul(cos(a)))).toVar(),
      k = [U.rays.x, U.rays.y, U.rays.z, U.rays.w],
      star = spark(p, 0.36, (i) => k[GROUP[i % 6]], 1.12),
      dot = float(0.055).sub(q.length()),
      e = max(star.e, dot).toVar();
    const body = max(s.r.mul(on), cut(e)).toVar(),
      rim = max(s.g.mul(on), cut(e.add(0.065))).toVar(),
      c = mix(ink, mix(word, mix(c3('#ff9a6e'), c3('#ffe0cc'), smoothstep(0.4, 0, star.h).mul(0.7)), cut(e)), body);
    return vec4(c, max(body, rim.mul(0.9)).mul(U.show));
  })();
  let turn = -1,
    wide = 0,
    ends = [],
    since = 0,
    gone = 9,
    on = false,
    size = 0,
    speed = 0,
    stay = 0,
    low = 0,
    aside = 0,
    frame = 0;
  const Q3 = new THREE.Vector3(),
    Q4 = new THREE.Vector3(),
    P = new THREE.Vector3(),
    X = new THREE.Vector3(),
    Y = new THREE.Vector3(),
    Z = new THREE.Vector3();
  const paint = () => {
    const [say, more = ''] = LINES[turn];
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    g.font = FONT;
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.globalCompositeOperation = 'lighter';
    const x1 = LEFT + g.measureText(`${say} `).width;
    ends = [];
    for (let i = 1; i <= say.length; i++) ends.push(LEFT + g.measureText(say.slice(0, i)).width + 9);
    for (let i = 1; i <= more.length; i++) ends.push(x1 + g.measureText(more.slice(0, i)).width + 9);
    wide = ends.at(-1);
    for (const [t, x, c] of [
      [say, LEFT, '#f00'],
      [more, x1, '#f0f'],
    ]) {
      if (!t) continue;
      g.lineWidth = 26;
      g.strokeStyle = '#0f0';
      g.strokeText(t, x, H / 2 + 4);
      g.fillStyle = '#0f0';
      g.fillText(t, x, H / 2 + 4);
      g.fillStyle = c;
      g.fillText(t, x, H / 2 + 4);
    }
    map.needsUpdate = true;
  };
  return {
    mesh,
    get on() {
      return on;
    },
    get line() {
      return on ? LINES[turn].join(' ') : '';
    },
    get wide() {
      return wide;
    },
    // above: how steeply one looks down on him; near: 1 while he is really in the picture; view: how much of her fills its height
    update(dt, time, { above, near, view, song, still }) {
      const call = !still && above > (on ? 0.3 : 0.38) && near > 0.5;
      since += dt;
      gone += dt;
      if (!on && call && gone > (turn < 0 ? 0.35 : REST)) {
        turn = (turn + 1) % LINES.length;
        on = true;
        since = 0;
        stay = 2.3 + LINES[turn].join(' ').length * 0.06;
        paint();
      } else if (on && (!call || since > stay)) {
        on = false;
        gone = 0;
      }
      const n = Math.max(1, Math.ceil(dt / 0.008)),
        h = dt / n;
      for (let i = 0; i < n; i++) {
        speed += (((on ? 1 : 0) - size) * (on ? 230 : 330) - speed * (on ? 20 : 34)) * h;
        size += speed * h;
      }
      size = Math.max(0, size);
      mesh.visible = size > 0.02;
      if (!mesh.visible) {
        size = on ? size : 0;
        if (!on) speed = 0;
        return;
      }
      // the spark: one step after the other, each reached quickly
      frame = Math.floor(time / BEAT) % ORDER.length;
      {
        const to = STEPS[ORDER[frame]],
          r = U.rays.value,
          f = 1 - Math.exp(-dt * 26);
        r.x += (to[0] - r.x) * f;
        r.y += (to[1] - r.y) * f;
        r.z += (to[2] - r.z) * f;
        r.w += (to[3] - r.w) * f;
      }
      const done = Math.min(ends.length, Math.floor((since - 0.12) * 26));
      U.shown.value = done > 0 ? ends[done - 1] / W : 0;
      U.time.value = since;
      U.show.value = Math.min(1, size);
      at(P);
      camera.updateMatrixWorld();
      camera.matrixWorld.extractBasis(X, Y, Z);
      const big =
        lerp(0.074, 0.056, smooth(4, 12, view)) /* small: a thought beside him, no headline */ *
        view *
        (0.7 + 0.3 * size) *
        (1 + 0.03 * (song?.thump ?? 0));
      mesh.scale.set(big, big, big);
      U.px.value = view / innerHeight / big;
      // it stands beside him, wherever he hops
      mesh.position
        .copy(P)
        .addScaledVector(X, 0.68 + big * (W / H / 2))
        .addScaledVector(Y, 0.3 + 0.02 * Math.sin(time * 2.2));
      {
        /* and where the line would run out of the picture at the right, it goes over his head */ const e = Q4.copy(mesh.position)
            .addScaledVector(X, big * (wide / H - W / H / 2 + 0.2))
            .applyMatrix4(camera.matrixWorldInverse),
          half = ((-e.z * Math.tan((camera.fov * Math.PI) / 360)) / camera.zoom) * camera.aspect,
          over = Math.max(0, e.x - half);
        aside += (over - aside) * (1 - Math.exp(-dt * 9));
        if (size < 0.2) aside = over;
        mesh.position.addScaledVector(X, -aside).addScaledVector(Y, 0.62 * smooth(0, 0.35, aside));
      }
      {
        /* near the upper edge it comes down instead of leaving the picture */ const top = Q3.copy(mesh.position).addScaledVector(Y, big * 0.6),
          eye = -Q4.copy(top).applyMatrix4(camera.matrixWorldInverse).z,
          half = (eye * Math.tan((camera.fov * Math.PI) / 360)) / camera.zoom,
          over = Q4.y - half * 0.95;
        low += (Math.max(0, over) - low) * (1 - Math.exp(-dt * 9));
        if (size < 0.2) low = Math.max(0, over);
        mesh.position.addScaledVector(Y, -low).addScaledVector(X, Math.min(0.42, low * 0.9));
      }
      mesh.quaternion.copy(camera.quaternion);
    },
  };
}
