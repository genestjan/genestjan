// Where one looks from: dragging goes round her, the wheel comes closer to what lies under the hand, two fingers do both, the right button moves the picture, a double click goes to her face and back.
// want is where the hand asks for, now is where the camera is: it follows with weight, so nothing starts or stops with a jolt.
import * as THREE from 'three/webgpu';
import { clamp, lerp, smooth } from './girl/build.js';
import { headed } from './girl/drops.js';
import { IRIS_AT } from './girl/eyes.js';

export const LENS = 17; // a long lens: a short one makes a big nose of a small one
const VIEW = 15.2, // how much of her fills the height at zoom 1
  TOP = 2.2, // the upper edge, above her halo
  CUT = -8.6, // the lower edge, just above her knees
  CLOSEST = 15, // her eye
  CLOTHES = 10, // and for all that is not her face: any closer and one goes through the cloth
  LOW = -0.64,
  SIDE = -0.3; // the way her eye is looked at from close up
export const HOME = { yaw: -0.32, pitch: 0.03, zoom: VIEW / (TOP - CUT), ox: 0, oy: 0, oz: 0 };
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const near = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const PARTS = ['yaw', 'pitch', 'ox', 'oy', 'oz'];

export function createView(canvas, camera, who) {
  const want = { ...HOME },
    now = { ...HOME },
    speed = { yaw: 0, pitch: 0, ox: 0, oy: 0, oz: 0, zoom: 0 },
    mouse = { x: 0, y: 0, on: 0 }, // from -1 to 1; on: 0 while the hand is outside
    eye = { side: 1, at: 1, in: 0, out: 0 }, // which eye one goes to, that softly, how far one is there, how much one has turned away
    cut = { now: CUT },
    aim = new THREE.Vector3(),
    turn = new THREE.Euler(0, 0, 0, 'YXZ'),
    right = new THREE.Vector3(),
    over = new THREE.Vector3(),
    spot = new THREE.Vector3(),
    fingers = new Map();
  let drag = null,
    pinch = 0,
    held = { t: -1e9 };

  const narrow = () => Math.max(1, 0.5 / camera.aspect), // an upright window: a little further away
    tall = (zoom) => (VIEW * narrow()) / zoom,
    // whole: she stands clear above the selector (100 points of the screen), in a low window too
    crown = () => (who().whole ? 2.6 : TOP),
    lowest = () => {
      if (!who().whole) return CUT;
      const { FLOOR, figure } = who().person;
      return crown() - (crown() - (FLOOR - figure.drop - 0.2)) / (1 - Math.min(0.4, 100 / innerHeight));
    },
    farthest = () => VIEW / (crown() - lowest()),
    // looking up under her chin is only allowed from near by, looking down on her crown too
    high = (zoom) => lerp(0.85, 1.38, smooth(1.9, 3.4, zoom)),
    // which height is in the middle by itself: far off all of her, close up her face
    middle = (view) => lerp(TOP + 0.05 - view * 0.5 - 1.15 * smooth(5.4, 2, view), -0.32, smooth(3.4, 2.2, view)),
    // the middle of the picture never leaves her
    within = (z) => {
      const far = Math.hypot(want.ox, want.oz),
        most = 1.9,
        at = middle(tall(z));
      if (far > most) {
        want.ox *= most / far;
        want.oz *= most / far;
      }
      want.oy = clamp(at + want.oy, lowest() + 1, 2) - at;
    };

  // what the camera shows from a place: how high the picture is, how far off it stands, at which height it looks
  function place(o) {
    const all = tall(o.zoom),
      view = all * lerp(1, Math.cos(o.pitch), smooth(3.5, 8, all)), // from above she is shorter: a little closer, or half the picture is empty
      tan = Math.tan((LENS * Math.PI) / 360),
      d = view / 2 / tan,
      low = Math.min(o.pitch, 0.8),
      up = (d * tan) / (Math.cos(low) - tan * Math.sin(low)); // from the lower edge to the middle, also when one looks down at her
    return { view, d, y: Math.max(cut.now + up, middle(view) + o.oy) + lerp(0.45, 1.25, smooth(6, 3, view)) * smooth(0.2, 1.25, o.pitch) };
  }

  // where a place on her head is on the screen, from -1 to 1
  const onScreen = (x, y, z) => {
    const { U, figure } = who().person,
      h = U.head.value;
    return figure.crown(spot.copy(headed(spot.set(x, y, z), [h.x, h.y, h.z]))).project(camera);
  };
  const distance = (at, x, y) => Math.hypot((at.x - x) * camera.aspect, at.y - y);
  const eyeUnder = (x, y) => {
    const [ex, ey, ez] = IRIS_AT.p,
      far = [1, -1].map((s) => distance(onScreen(ex * s, ey, ez), x, y) * (s === eye.side && now.zoom > 6.5 ? 0.7 : 1));
    return far[0] <= far[1] ? 1 : -1;
  };
  // 1: the hand is rather at her eyes than at the ear one sees
  const atEyes = (x, y) => {
    const [ex, ey, ez] = IRIS_AT.p,
      eyes = Math.min(...[1, -1].map((s) => distance(onScreen(ex * s, ey, ez), x, y))),
      ears = Math.min(...[1, -1].map((s) => distance(onScreen(s * 0.95, -0.25, -0.12), x, y)));
    return eyes < ears * 1.25 ? 1 : 0;
  };

  // Closer: what lies under the hand stays under it, her clothes, her halo, an ear. Only round her face the way leads to the face itself.
  function toward(from, z, x, y) {
    const a = place(from),
      b = place({ ...from, zoom: z }),
      h = a.view / 2,
      k = 1 - b.view / a.view;
    turn.set(-from.pitch, -from.yaw, 0);
    right.set(1, 0, 0).applyEuler(turn);
    over.set(0, 1, 0).applyEuler(turn);
    const sx = x * h * camera.aspect,
      sy = y * h,
      X = from.ox + right.x * sx + over.x * sy,
      Y = a.y + over.y * sy,
      Z = from.oz + right.z * sx + over.z * sy,
      aside = Math.abs((X * right.x + Z * right.z) / Math.hypot(right.x, right.z)),
      face = smooth(-1.65, -1.15, Y) * smooth(0.85, 0.4, Y), // below her chin, above her fringe
      same = held.t > performance.now() - 700 && Math.hypot(held.x - x, held.y - y) < 0.05; // while one keeps turning the wheel at one place it goes on to what was there at first
    if (!same)
      held = {
        x,
        y,
        on: Math.max((1 - face) * smooth(2.9, 2.2, aside), face * smooth(0.95, 1.2, aside) * smooth(2.2, 1.8, aside) * smooth(3.2, 5, from.zoom)),
        up: smooth(0.5, 1, Y),
        pull: face * smooth(2.7, 2.3, Math.abs(wrap(from.yaw))) * atEyes(x, y),
      };
    held.t = performance.now();
    const pull = held.pull * smooth(2.8, 4.4, from.zoom),
      on = held.on * (1 - pull),
      home = (1 - on) * Math.min(1, k * 3.2),
      g = Math.min(1, k * 1.35), // a little more than under the hand: it also comes toward the middle
      crown = held.up * Math.min(1, k * 2.6);
    // seen from the side her eyes let nobody in: the picture turns to her face by itself, as far as is needed and no further
    if (pull > 0) {
      const back = Math.min(1, k * 3.4) * pull,
        side = wrap(want.yaw);
      want.yaw -= (side - clamp(side, -0.42, 0.42)) * back;
      want.pitch -= (want.pitch - clamp(want.pitch, -0.45, 0.45)) * back;
    }
    for (const n of ['ox', 'oy', 'oz']) want[n] = from[n] * (1 - home);
    want.ox += (right.x * sx + over.x * sy) * g * on;
    want.oz += (right.z * sx + over.z * sy) * g * on;
    want.oy += (a.y + over.y * sy * g - b.y) * on;
    // pointing above her head means the halo, which then comes to the middle
    want.oy += (1.28 - place(want).y) * crown;
    want.ox *= 1 - crown;
    want.oz *= 1 - crown;
    if (away(want) > 0.25) want.zoom = Math.max(from.zoom, Math.min(z, CLOTHES));
  }
  // 1: one looks at her clothes, her halo or her back and not at her face
  const away = (o) =>
    Math.max(smooth(0.3, 0.75, Math.hypot(o.ox, o.oy, o.oz)), smooth(0.5, 1.7, Math.abs(wrap(o.yaw))), smooth(0.6, 0.95, Math.abs(o.pitch)));

  function zoomTo(z, x, y) {
    const was = want.zoom,
      least = farthest();
    z = clamp(z, least, CLOSEST);
    if (z > was && z > 5) eye.side = eyeUnder(x, y);
    const from = { ...want };
    want.zoom = z;
    if (z > was) toward(from, z, x, y);
    else {
      const k = z <= least ? 0 : Math.log(z / least) / Math.log(was / least);
      for (const n of ['ox', 'oy', 'oz']) want[n] *= k;
    }
    want.pitch = Math.min(want.pitch, high(want.zoom));
    within(want.zoom);
  }
  const front = () => HOME.yaw + Math.round((want.yaw - HOME.yaw) / (Math.PI * 2)) * Math.PI * 2;
  const go = (to) =>
    Object.assign(want, { ox: 0, oy: 0, oz: 0, pitch: HOME.pitch, yaw: front(), zoom: to === 'face' ? 5 : Math.max(HOME.zoom, farthest()) });

  // ---- the hand
  const at = (e) => [(e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2];
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return { far: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
  };
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('dragging');
    drag = { x: e.clientX, y: e.clientY, move: e.button > 0 };
    if (e.button) e.preventDefault();
    if (fingers.size === 2) pinch = spread().far;
  });
  canvas.addEventListener('pointermove', (e) => {
    [mouse.x, mouse.y] = at(e);
    mouse.on = e.pointerType === 'mouse' ? 1 : 0;
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) {
      const { far, x, y } = spread();
      zoomTo((want.zoom * far) / Math.max(1, pinch), (x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
      pinch = far;
      return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    Object.assign(drag, { x: e.clientX, y: e.clientY });
    if (drag.move) {
      const u = tall(want.zoom) / innerHeight;
      want.ox -= Math.cos(want.yaw) * dx * u;
      want.oz -= Math.sin(want.yaw) * dx * u;
      want.oy += dy * u;
      within(want.zoom);
      return;
    }
    const k = 2.8 / innerHeight;
    want.yaw += dx * k;
    want.pitch = clamp(want.pitch + dy * k * 0.7, LOW, high(want.zoom));
  });
  for (const n of ['pointerup', 'pointercancel'])
    canvas.addEventListener(n, (e) => {
      fingers.delete(e.pointerId);
      const [rest] = fingers.values();
      drag = rest ? { x: rest[0], y: rest[1], move: false } : null;
      if (!drag) canvas.classList.remove('dragging');
    });
  document.addEventListener('pointerleave', () => {
    mouse.on = 0;
  });
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const step = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1);
      zoomTo(want.zoom * Math.exp(-step * 0.0011 * lerp(1, 1.9, smooth(Math.log(7), Math.log(60), Math.log(want.zoom)))), ...at(e));
    },
    { passive: false },
  );
  canvas.addEventListener('dblclick', () => go(want.zoom < 2.6 ? 'face' : 'all'));

  // One step of the camera. fix.hold: a tool wants the place at once. spin: how far she is turned besides (main.js, when they change places)
  function update(dt, fix, spin) {
    for (const k of PARTS) {
      if (fix.hold) {
        now[k] = want[k];
        speed[k] = 0;
        continue;
      }
      const w = drag ? 18 : 9.5, // led by the hand it follows closer
        x = now[k] - want[k],
        q = (speed[k] + w * x) * dt,
        f = Math.exp(-w * dt);
      now[k] = want[k] + (x + q) * f;
      speed[k] = (speed[k] - w * q) * f;
    }
    // the zoom by its measure and not by its number, so in and out are equally even
    const goal = Math.log(want.zoom),
      was = Math.log(now.zoom),
      w = 8.5,
      most = lerp(3.4, 2.5, smooth(Math.log(6), Math.log(16), was)),
      x = was - goal,
      q = (speed.zoom + w * x) * dt,
      f = Math.exp(-w * dt);
    now.zoom = Math.exp(fix.hold ? goal : was + clamp(goal + (x + q) * f - was, -most * dt, most * dt));
    speed.zoom = fix.hold ? 0 : clamp((speed.zoom - w * q) * f, -most, most);
    cut.now = fix.hold ? lowest() : near(cut.now, lowest(), 5, dt);

    // from about zoom 7 the camera goes over from her to her eye. How far hangs on the zoom alone, so the way out is the way in
    const gone = away(now);
    eye.out = fix.hold ? gone : near(eye.out, gone, 3.2, dt);
    eye.at = fix.hold ? eye.side : near(eye.at, eye.side, 7, dt);
    eye.in = smooth(Math.log(6.4), Math.log(34), Math.log(now.zoom)) * (1 - eye.out);
    const into = 1 - (1 - eye.in) ** 2,
      straight = SIDE * eye.at,
      yaw = lerp(now.yaw, straight + Math.round((now.yaw - straight) / (Math.PI * 2)) * Math.PI * 2, into) + spin,
      pitch = now.pitch * (1 - into);
    return { yaw, pitch, into, spin };
  }

  // Puts the camera there. Called after her head is where it is in this picture
  function set({ yaw, pitch, into, spin }, fix) {
    const { U, figure } = who().person,
      { view, d, y } = place({ ...now, pitch }),
      h = U.head.value,
      halo = smooth(0.7, 1.4, now.oy) * smooth(3, 4.5, now.zoom), // looking at the halo: along with it as her head leans
      free = fix.x === undefined,
      c = Math.cos(spin),
      s = Math.sin(spin),
      ox = now.ox - halo * 2.2 * Math.sin(h.z);
    turn.set(-pitch, -yaw, 0);
    aim.set(fix.x ?? ox * c - now.oz * s, fix.y ?? y, free ? ox * s + now.oz * c : 0);
    camera.position.set(0, 0, d).applyEuler(turn).add(aim);
    if (into > 0) {
      const C = IRIS_AT.p;
      figure.crown(spot.copy(headed(spot.set(C[0] * eye.at, C[1], C[2]), [h.x, h.y, h.z])));
      camera.position.sub(aim);
      aim.lerp(spot, into);
      camera.position.add(aim);
    }
    camera.fov = LENS;
    camera.near = Math.min(1, d * 0.12);
    camera.lookAt(aim);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return { view, d };
  }
  // when another one stands there: her own lower edge counts at once
  const changed = () => {
    want.zoom = Math.max(want.zoom, farthest());
    cut.now = Math.max(cut.now, lowest());
  };
  return { want, now, speed, mouse, eye, aim, cut, CUT, update, set, go, changed, get dragging() { return !!drag; } }; // prettier-ignore
}
