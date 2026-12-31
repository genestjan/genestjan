// Clover, Claude and Vesper in one studio. One of them is seen; the selector at the lower edge changes to another: she whirls round once, and whoever comes round again is the other one.
// Each of the three is a person of her own (person.js); the camera (view.js) and what keeps her alive (alive.js) are shared, so the picture stays where it was.
import * as THREE from 'three/webgpu';
import './style.css';
import { CAST, byId } from './cast.js';
import { GLOW, LIGHT } from './light.js';
import { createLife, inHead } from './alive.js';
import { createSelector } from './selector.js';
import { createView, near } from './view.js';
import { clamp, lerp, smooth } from './girl/build.js';
import { inOrder } from './girl/fuse.js';
import { loadShapes } from './girl/shapes.js';
import { loadStyle } from './girl/style.js';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches,
  KEY = 'anime-characters.last',
  fix = {}, // tools set these: hold (she stands quite still and the camera is there at once), x, y (the middle of the picture), blink, blind (reckon but do not draw)
  renderer = new THREE.WebGPURenderer({ antialias: true }),
  canvas = renderer.domElement,
  scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(17, 1, 1, 90),
  life = createLife(still);
renderer.setClearColor('#17181a');
renderer.setOpaqueSort(inOrder);

const recall = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // a private window
  }
};
const first = byId(location.hash.match(/[a-z]+/)?.[0]) ?? byId(recall()) ?? CAST[0];
let one = first; // who is seen, a line of cast.js; one.person is she herself

// ---- making them
async function make(entry) {
  const [style, { createPerson }] = await Promise.all([loadStyle(entry.id), entry.load()]),
    person = createPerson(renderer, scene, camera, style),
    { girl, figure, bloom } = person;
  for (const [k, v] of Object.entries(LIGHT)) girl.sun.U[k].value = v;
  for (const [k, v] of Object.entries(entry.figure ?? {})) figure.set(k, v);
  girl.halo.set(entry.halo);
  girl.wear(entry.earrings);
  if (entry.sticker) girl.stick(entry.sticker);
  bloom.on = GLOW > 0;
  bloom.strength = GLOW;
  person.seen = 0; // how far the leaves round her have come out
  for (const dt of [0, 1 / 30]) person.cloth.update(dt, 0, person.REST, 0, false); // hair and cloth come to rest now: a third of a second that would else hold the first picture of her
  entry.person = person;
  fit(person);
  return person;
}
const fit = ({ girl }) => {
  const b = renderer.getDrawingBufferSize(new THREE.Vector2());
  girl.near.setSize(b.x, b.y);
  girl.behind.setSize(b.x, b.y);
  for (const t of [girl.near, girl.behind]) renderer.initRenderTarget(t); // resized it is empty, and shaders made ready for an empty one fail
  girl.U.dot.value.set(1 / b.x, 1 / b.y);
};

// ---- the size of the picture. A canvas that changes its size is empty until it is drawn again, so it only does so right before a picture
let sharp = 1.25, // points drawn for one point of the screen; goes down by itself where the card cannot keep up
  resized = true;
function size() {
  resized = false;
  renderer.setPixelRatio(Math.min(2, devicePixelRatio * (devicePixelRatio < 1.5 ? sharp : Math.min(1, sharp))));
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  for (const { person } of CAST) if (person) fit(person);
}
addEventListener('resize', () => {
  resized = true;
});

// ---- from one to the other: she turns, gathering speed, until her back is to the camera, there she is the other one, whose hair flies out as she comes round and stops
const swap = { to: null, t: 0, way: 1, changed: false, spin: 0, wish: null, half: Math.PI, full: 2 * Math.PI };
const AWAY = 0.44,
  HERE = 0.95; // seconds of the two halves, for half a turn each
function choose(id) {
  const entry = byId(id);
  swap.wish = null;
  selector.show(id); // it always says what was chosen last, also when that takes back a choice that is still waiting
  if (swap.to ? entry === swap.to : entry === one) return;
  if (!entry.ready || swap.to) {
    swap.wish = entry; // she is still being made, or the last change is still going on: right after that
    selector.busy(id, !entry.ready);
    return;
  }
  // half: how far she turns until one sees her back, from wherever one stands. Who looks at her back already sees two turns, and the change in the middle of them: at the start or the end she would be too slow to hide it
  const way = CAST.indexOf(entry) > CAST.indexOf(one) ? 1 : -1,
    round = 2 * Math.PI,
    back = (((way * (Math.PI - view.now.yaw)) % round) + round) % round,
    twice = back < 0.4 * Math.PI || back > 1.6 * Math.PI;
  Object.assign(swap, { to: entry, t: 0, changed: false, way, half: back < 0.4 * Math.PI ? back + round : back, full: twice ? 2 * round : round });
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* a private window: then it is not remembered */
  }
}
function change() {
  const next = swap.to;
  one.person.mood.stop();
  one.person.stage.visible = false;
  one.person.pose = life.pose(next.person.pose); // each holds her head as she held it last: taking over the other one's threw her hair up
  one = next;
  one.person.stage.visible = true;
  one.person.round = undefined; // what one turned while she was away does not pull at her hair
  one.person.seen = 0;
  view.changed();
  swap.changed = true;
}
function whirl(dt) {
  if (!swap.to) {
    if (swap.wish?.ready) choose(swap.wish.id);
    return;
  }
  swap.t += dt;
  if (still) {
    change();
    swap.to = null;
    return;
  }
  const { half, full } = swap,
    away = AWAY * (half / Math.PI) ** 0.6,
    here = HERE * ((full - half) / Math.PI) ** 0.6;
  if (!swap.changed && swap.t >= away) change();
  const u = swap.t / away,
    v = clamp((swap.t - away) / here);
  // she takes a small swing the other way first; and she arrives softly
  const angle = swap.changed ? (half - full) * (1 - v) ** 3 : half * u * u * (1.35 * u - 0.35);
  swap.spin = swap.way * angle;
  if (v < 1) return;
  one.person.mood.play(one.hello);
  swap.spin = 0;
  swap.to = null;
}

// ---- one picture
const SUN = new THREE.Vector3(),
  ROOM = new THREE.Matrix4(),
  KNEE = new THREE.Vector3();
let before = 0,
  turnOf = 0,
  share = 1; // how many pictures go into one of a 120th of a second: for her shadow, which need not be drawn anew each time
function frame(ms) {
  if (resized) size();
  const dt = Math.min(0.05, (ms - before) / 1000 || 0);
  before = ms;
  whirl(fix.hold ? 0 : dt);
  const { person } = one,
    { girl, U, figure, bloom, air, leaves, fx } = person,
    at = view.update(dt, fix, swap.spin),
    quiet = still || !!fix.hold,
    { zoom } = view.now;
  girl.sun.U.floor.value = person.FLOOR - figure.drop;
  const stand = life.update(dt, person, at, { zoom, rush: view.speed.zoom, mouse: view.mouse, eyeIn: view.eye.in, fix });

  const { view: tall, d } = view.set(at, fix);

  U.px.value = tall / canvas.height;
  U.view.value = tall;
  U.ink.value = (tall / innerHeight) * lerp(0.85, 1.8, smooth(1, 6, zoom)) * clamp(innerHeight / 900, 0.7, 1.4);
  inHead(camera.position, stand, person, U.eye.value);
  life.words(dt, person, tall, zoom, stand.back, !!fix.hold);

  // Which way the light lies on the screen, and how far a shade falls there. From the front it stands where it always stood; it goes round with one, slower in front than behind
  {
    const from = -at.yaw,
      side = from - 1.0 - 0.35 * Math.sin(from - 0.32),
      far = 0.115,
      fine = 0.026;
    U.key.value.set(Math.sin(side) * 0.94, 0.52, Math.cos(side) * 0.94).normalize();
    SUN.copy(U.key.value).transformDirection(camera.matrixWorldInverse);
    const l = Math.hypot(SUN.x, SUN.y) || 1,
      x = SUN.x / l,
      y = SUN.y / l;
    U.toward.value.set((x * far) / tall / camera.aspect, (-y * far) / tall);
    U.slope.value.set(x, y, far * 1.15, fine * 1.3);
    U.wide.value.set(fine / tall / camera.aspect, fine / tall);
  }

  person.seen = Math.min(1, person.seen + (fix.hold ? 1 : dt / 1.5));
  const clock = still ? 20 : life.clock;
  person.chat?.update(quiet ? 0 : dt, life.clock, { above: at.pitch, near: smooth(7, 5.5, zoom), view: tall, still: quiet });
  fx.update(fix.hold ? 0 : dt, clock, tall);
  leaves.update(fix.hold ? 0 : dt, clock, {
    ring: life.sign.ring,
    haste: clamp(1 + life.round.speed * 0.9, 1, 2.8),
    seen: (1 - smooth(0.08, 0.6, view.eye.in)) * smooth(0, 1, person.seen),
    mid: view.aim,
    tall,
    high: innerHeight,
    still,
  });
  if (fix.blind) return; // a tool wants the movement, not the picture

  girl.sun.update(camera, tall, innerHeight, 1);
  air.update(clock, swap.spin ? ROOM.makeRotationY(swap.spin) : null); // she whirls, the room stands still
  // Above her knees the picture ends. Below that she runs out into the room, which is drawn by itself for it, but only when one looks down there
  const whole = -12.95 - figure.drop;
  U.ghost.value = smooth(0.02, 0.6, clamp((view.cut.now - whole) / (view.CUT - whole)));
  air.U.stand.value = 1 - U.ghost.value;
  if (U.ghost.value > 0 && [-1.6, 1.6].some((z) => [-1.6, 1.6].some((x) => KNEE.set(x, -8.5, z).project(camera).y > -1.02)))
    air.paint(renderer, girl.behind);

  turnOf = (turnOf + 1) % (2 * share);
  if (fix.hold || !turnOf || (swap.to && swap.changed)) {
    renderer.setRenderTarget(girl.sun.map);
    renderer.render(girl.fore, girl.sun.lamp);
  }
  renderer.setRenderTarget(girl.near);
  renderer.render(girl.fore, camera);
  bloom.far.value = lerp(0.6, 0.92, smooth(1.6, 6, zoom)); // from far off the light stays close to what it comes from, or she stands in a haze
  bloom.draw(camera, fix.hold ? 0 : dt, lerp(0.62, 1, smooth(1.6, 6, zoom)), !fix.hold && turnOf !== share);
  renderer.setRenderTarget(null);
  warm();
  renderer.render(scene, camera);
}
// Whoever has just been made is really drawn once, a few parts with every picture and under the picture that is drawn over them at once: made ready beforehand is not enough, the first real drawing still builds something, and the first change stood still for a third of a second
function warm() {
  const entry = CAST.find((c) => c.made && !c.ready);
  if (!entry) return;
  const { girl, stage, air } = entry.person;
  if (entry !== one) {
    entry.parts ??= [stage, girl.fore].flatMap((from) => {
      const list = [];
      from.traverse((o) => (o.isMesh || o.isPoints || o.isLine) && o.visible && list.push(o));
      return list;
    });
    const all = (entry.all ??= [...new Set(entry.parts)]),
      some = all.splice(0, 5);
    for (const o of all) o.visible = false;
    for (const o of entry.parts) if (!some.includes(o)) o.visible = false;
    one.person.stage.visible = false;
    stage.visible = true;
    const into = (target, what, eye) => {
      renderer.setRenderTarget(target);
      renderer.render(what, eye);
    };
    into(girl.sun.map, girl.fore, girl.sun.lamp);
    into(girl.near, girl.fore, camera);
    into(null, scene, camera);
    for (const o of entry.parts) o.visible = true;
    if (!all.length) air.paint(renderer, girl.behind);
    renderer.setRenderTarget(null);
    stage.visible = false;
    one.person.stage.visible = true;
    if (all.length) return;
  }
  entry.parts = entry.all = null;
  entry.ready = true;
  selector.busy(entry.id, false);
}

// ---- the pace: a picture for every one of the screen. Where the computer cannot keep that up, every second one, and then a little less sharp: evenly fewer looks smoother than many at uneven times. Not judged before everything is made ready: that work makes pictures late, and she would stay blurred for it
let last = 0,
  tick = 0,
  screen = 16.7,
  late = 1,
  seen = 0,
  every = 1,
  turnNo = 0,
  slowAt = 0,
  again = 30000;
function pace(ms) {
  const gapNow = ms - tick;
  tick = ms;
  if (gapNow > 2 && gapNow < 40) screen = lerp(screen, gapNow, gapNow < screen ? 0.2 : 0.004);
  if (document.hidden || (++turnNo % every && !resized)) return;
  const gap = ms - last,
    due = screen * every,
    fast = due < 7;
  share = Math.max(1, Math.round(1000 / 120 / due));
  last = ms;
  frame(ms);
  if (window.__studio.rest && seen++ > 240 && gap < 200) {
    late = lerp(late, gap / due, fast ? 0.006 : 0.02);
    if (fast && late > 1.22) {
      every *= 2;
      late = 1;
      slowAt = ms;
    } else if (!fast && late > 1.45 && Math.max(due, 1000 / 120) * 1.45 < gap && sharp > 0.8) {
      sharp -= 0.15;
      late = 1;
      resized = true;
    }
  }
  if (every > 1 && ms - slowAt > again) {
    every = 1;
    late = 1;
    again *= 4;
  }
}

// ---- the start: all three are built, the one who is seen is made ready first, the other two while one is already looking at her
const selector = createSelector(CAST, (id) => choose(id));
selector.show(first.id);
for (const c of CAST) selector.busy(c.id, true);
// Until the first one is there: her own sign, breathing
const waiting = Object.assign(document.createElement('div'), {
  className: 'waiting',
  innerHTML: `<svg viewBox="-15 -15 30 30" aria-hidden="true">${first.emblem}</svg><p role="status">${first.name} is getting ready</p>`,
});
waiting.style.setProperty('--colour', first.colour);
document.body.append(waiting);
const view = createView(canvas, camera, () => one);
const picture = () => new Promise((r) => requestAnimationFrame(r));
const breath = async () => {
  await picture();
  await picture();
};
async function start() {
  if (!navigator.gpu) throw new Error('This page needs WebGPU. Please open it in a current Chrome or Edge.');
  await Promise.all([renderer.init(), loadShapes()]);
  document.body.prepend(canvas);
  size();
  const person = await make(first);
  person.seen = 1;
  view.changed();
  view.want.zoom = view.now.zoom = Math.max(view.want.zoom, view.now.zoom);
  const compiling = person.ready();
  // The graphics card works on her shaders for some seconds and this thread has nothing to do: so the other two are built now. Later each would hold the picture for a second
  const rest = location.hash.includes('alone') ? [] : CAST.filter((c) => c !== first); // alone: for tools that need only one
  for (const entry of [...rest]) {
    await new Promise((r) => setTimeout(r));
    try {
      (await make(entry)).stage.visible = false;
    } catch (e) {
      console.error(`${entry.name} could not be made:`, e);
      rest.splice(rest.indexOf(entry), 1);
      selector.busy(entry.id, false);
    }
  }
  await compiling;
  renderer.setAnimationLoop(pace);
  for (let i = 0; i < 4; i++) await picture();
  canvas.classList.add('ready');
  waiting.classList.add('over');
  setTimeout(() => waiting.remove(), 900);
  first.made = true;
  window.__studio.ready = true;
  await new Promise((r) => setTimeout(r, 400));
  await person.leaves.prepare(renderer);
  while (rest.length) {
    const entry = rest.splice(Math.max(0, rest.indexOf(swap.wish)), 1)[0]; // whom one waits for comes first
    await entry.person.calmly(breath);
    await entry.person.leaves.prepare(renderer);
    entry.made = true;
  }
  // the glow last: it is the one thing nobody misses at first, and it comes in softly
  if (GLOW) for (const c of CAST) await c.person?.bloom.prepare(camera, breath);
  window.__studio.rest = true;
}
// for the tools (tools/stage.mjs) and the console
window.__studio = { CAST, renderer, scene, camera, view, life, swap, fix, frame, pace, near, choose, ready: false, rest: false, get one() { return one; } }; // prettier-ignore
// a window that loads itself anew must give its memory back first
addEventListener('pagehide', () => {
  renderer.setAnimationLoop(null);
  renderer.backend.device?.destroy();
});
start().catch((e) => {
  console.error(e);
  waiting.remove();
  document.body.append(
    Object.assign(document.createElement('p'), {
      className: 'note',
      textContent: navigator.gpu ? 'She could not be drawn on this computer.' : e.message,
    }),
  );
});
