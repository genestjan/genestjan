// What keeps her alive while nobody does anything: she breathes, shifts her weight, blinks, looks at whoever looks at her, makes a face now and then, and her sign opens in her eyes. Everything hangs on springs, nothing moves evenly.
// There is one of these for all three (main.js): when another one takes the place she goes on with the same breath.
import * as THREE from 'three/webgpu';
import { clamp, lerp, smooth } from './girl/build.js';
import { HOME, near, wrap } from './view.js';
import { toBeat, toWork } from './girl/claude/gaze.js';

const { sin, abs, exp, PI } = Math;
const steps = (dt, longest, fn) => {
  const n = Math.max(1, Math.ceil(dt / longest)),
    h = dt / n;
  for (let i = 0; i < n; i++) fn(h);
};
// small things she does when left alone. x, y, z: her head to the side, up, leaning
const IDLES = [
  { long: 3.2, z: 0.11, y: 0.02 },
  { long: 3.6, z: -0.1, x: 0.07 },
  { long: 2.8, x: 0.17, y: 0.05, z: 0.03 },
  { long: 2.8, x: -0.16, y: -0.05, z: -0.04 },
  { long: 2.2, y: 0.09, z: 0.05 },
];
// sudden looks, [how wide, how long]: over 0 she narrows her eyes, under 0 they open
const LOOKS = [
  [[0.2, 1.5], [0, 0.1]],
  [[-0.18, 1.1], [0, 0.1]],
  [[0.24, 1.2], [-0.12, 0.9], [0, 0.1]],
  [[-0.16, 0.8], [0.18, 1.3], [0, 0.1]],
]; // prettier-ignore

export function createLife(still) {
  let clock = 0,
    blink = 0,
    blinkAt = 2.4,
    twice = false,
    slide = 0,
    beat = 0,
    awake = false,
    way = 1;
  const head = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 },
    gaze = { x: 0, y: 0 },
    dart = { x: 0, y: 0, next: 1 },
    small = { from: 4, k: null, foot: 1, step: 5, w: 0, v: 0 },
    lung = { t: 0, long: 3.6, deep: 1, n: 0 },
    lids = { l: 0, r: 0, tight: 0 },
    peep = { p: 0, v: 0, to: 0, list: [], next: 5, wait: 0, spin: 0, last: 0 },
    halo = { a: 0, v: 0.16, pull: 0, was: 0, lit: false, x: 0, vx: 0, z: 0, vz: 0, y: 0, vy: 0 },
    leaf = { x: 0, v: 0 },
    round = { back: false, on: false, leave: false, from: 0, best: 0, was: 0, k: 0, speed: 0 }, // turned once round, she comes back with her sign in her eyes
    sign = { from: -1e9, due: 2.2, stay: 0, act: 6, p: 0, ring: false, last: null };

  // her weight goes from one foot to the other, and now and then one of the small things
  function idle(dt, alive, busy) {
    const o = small,
      r = { x: 0, y: 0, z: 0, w: 0 };
    if (!alive) return r;
    if (clock > o.step) {
      o.foot *= -1;
      o.step = clock + 5.5 + Math.random() * 5;
    }
    o.v += ((o.foot * 0.075 - o.w) * 9 - o.v * 3.6) * dt;
    o.w += o.v * dt;
    r.w = o.w;
    r.z = -0.35 * o.w;
    if (busy) {
      o.k = null;
      o.from = clock + 2.5;
    } else {
      if (!o.k && clock > o.from) o.k = IDLES[(Math.random() * IDLES.length) | 0];
      if (o.k) {
        const u = (clock - o.from) / o.k.long;
        if (u >= 1) {
          o.k = null;
          o.from = clock + 2.5 + Math.random() * 4.5;
        } else for (const a of ['x', 'y', 'z']) r[a] += smooth(0, 0.12, u) * smooth(1, 0.7, u) * (o.k[a] ?? 0);
      }
    }
    for (const a in r) r[a] *= alive;
    return r;
  }
  function breathe(dt) {
    const o = lung;
    o.t += dt / o.long;
    if (o.t >= 1) {
      o.t -= 1;
      const sigh = ++o.n % 7 === 5;
      o.long = (sigh ? 5.2 : 3.3) + Math.random() * 0.8;
      o.deep = (sigh ? 1.9 : 0.85) + Math.random() * 0.35;
    }
    const wave = o.t < 0.38 ? lerp(-1, 1, smooth(0, 0.38, o.t)) : lerp(1, -1, smooth(0.38, 0.9, o.t));
    return o.deep * wave - (1 - o.deep);
  }
  function glance(dt, seen, { spin, zoom, rush, busy, open }) {
    const o = peep,
      start = (k) => {
        o.list = LOOKS[k].map((x) => [...x]);
        o.wait = 0;
        o.next = clock + 9 + Math.random() * 10;
        o.last = clock;
      },
      turn = abs(spin) > 1.2 ? Math.sign(spin) : 0;
    if (!busy && seen > 0.6 && !o.list.length) {
      if (clock > o.next) start((Math.random() * LOOKS.length) | 0);
      else if (rush > 1.5 && zoom > 2.6 && zoom < 7 && clock - o.last > 4) start(3);
      else if (turn && o.spin && turn !== o.spin && clock - o.last > 3) start(Math.random() < 0.5 ? 1 : 2);
    }
    if (turn) o.spin = turn;
    if (o.list.length) {
      o.to = o.list[0][0];
      o.wait += dt;
      if (o.wait > o.list[0][1]) {
        o.wait = 0;
        o.list.shift();
      }
    } else o.to = 0;
    const quick = o.to ? 7.5 : 5.5,
      goal = busy ? 0 : o.to * seen * (o.to > 0 ? 1 - 0.75 * open : 1);
    steps(dt, 0.008, (h) => {
      o.v += ((goal - o.p) * quick * quick - 2 * (o.to ? 0.9 : 1) * quick * o.v) * h;
      o.p += o.v * h;
    });
    o.p = clamp(o.p, -0.42, 0.68);
  }
  // The halo hangs in the air by itself: it turns slowly, runs the other way when one turns her, leans into the turn and floats up and down
  function hover(dt, U, spin, quiet) {
    const o = halo,
      s = clamp(spin, -7, 7),
      h = Math.min(dt, 0.033),
      lit = U.sign.value.x;
    if (quiet) Object.assign(o, { x: 0, vx: 0, z: 0, vz: 0, y: 0, vy: 0, v: 0.16, pull: 0 });
    else {
      if (lit !== o.was) o.lit = lit > o.was ? lit > 0.12 : lit > 0.95;
      o.was = lit;
      // while her sign is open it whirls: off like a shot and soon calm again
      const goal = 0.16 - s * 1.25 + (o.lit ? 7.6 : 0),
        w = abs(s) > 0.3 ? 11 : o.lit ? 8.5 : 6.5;
      steps(h, 0.004, (q) => {
        o.pull += ((goal - o.v) * w * w - 2 * w * o.pull) * q;
        o.v += o.pull * q;
      });
      o.a = (o.a + o.v * dt) % (PI * 4000);
      o.vx += ((clamp(s * 0.05, -0.2, 0.2) - 0.066 * head.vz + 0.035 * sin(clock * 0.71) - o.x) * 26 - o.vx * 4.2) * h;
      o.x += o.vx * h;
      o.vz += ((0.05 * sin(clock * 0.53 + 1) + clamp(-head.vy * 0.09, -0.12, 0.12) - o.z) * 26 - o.vz * 4.2) * h;
      o.z += o.vz * h;
      o.vy += ((0.034 * sin(clock * 1.05) + clamp(-head.vy * 0.05, -0.06, 0.06) + 0.05 * lit - o.y) * 22 - o.vy * 3.6) * h;
      o.y += o.vy * h;
    }
    U.halo.value.set(o.a, o.x, o.z, o.y);
  }

  // Her sign opens in her eyes after one has turned her once round, and now and then by itself, right after a blink. In between she makes a face
  function signs(dt, person, { back, zoom, calm, quiet }) {
    const { U, mood } = person,
      s = abs(back),
      face = smooth(1.2, 0.75, s),
      o = round,
      e = sign,
      on = clock - e.from;
    o.speed = lerp(o.speed, dt > 0 ? abs(s - o.was) / dt : 0, 0.35);
    o.was = s;
    if (s > 1.9) o.back = true;
    if (s > 1.45) o.on = false;
    if (o.back && s < 1.45 && o.speed < 5.5) Object.assign(o, { back: false, on: true, leave: false, from: clock, best: s });
    if (o.on) {
      o.best = Math.min(o.best, s);
      if (s > o.best + 0.1 && s > 0.42) o.leave = true;
      if (clock - o.from > 4.5) o.on = false;
    }
    const goal = !o.on || quiet ? 0 : o.leave ? smooth(1.02, 0.5, s) : smooth(1.38, 0.95, s);
    o.k = near(o.k, goal, goal > o.k ? 13 : o.leave ? 16 : 5, dt);

    if (calm < 0.95) {
      if (on < e.stay) e.stay = Math.max(0.95, on);
      e.due = Math.max(e.due, clock + 4);
    }
    if (face < 0.6) {
      e.due = Math.max(e.due, clock + 1);
      if (on < e.stay) e.stay = Math.max(0.5, on);
    }
    if (!quiet && clock > e.due && on > 9 && !mood.busy && (blink > 0.9 || clock > e.due + 1.5)) {
      e.from = beat = clock + 0.12;
      const all = [1, 4, 1, 0, 2, 3].filter((k) => k !== mood.sign.k);
      mood.sign.k = all[(Math.random() * all.length) | 0];
      e.stay = 4.2 + Math.random() * 2.2;
      e.due = e.from + e.stay + 5 + Math.random() * 6;
    }
    const t = clock - e.from,
      up = clamp(t / 0.95),
      down = clamp((t - e.stay) / 0.7),
      alone = t < 0 || t > 60 ? 0 : (1 - (1 - up) ** 1.6) * (1 - down * down) * face;
    e.p = Math.max(alone, o.k);
    if (o.k > alone) e.due = Math.max(e.due, clock + 5);
    e.ring = o.on ? !o.leave : t > 0 && t < e.stay && face > 0.5;
    mood.sign.p = e.p;
    mood.sign.t = o.k > 0.02 && t > e.stay ? clock - o.from : t;
    if (!quiet && clock > e.act && face > 0.6 && zoom < 9 && calm > 0.95 && !mood.busy && e.p < 0.01 && !o.on) {
      const all = person.faces.filter((k) => k !== e.last);
      e.last = all[(Math.random() * all.length) | 0];
      mood.play(e.last);
      e.act = clock + 9 + Math.random() * 8;
      e.due = Math.max(e.due, clock + 5.5);
    } else if (e.p > 0.01 || mood.busy) e.act = Math.max(e.act, clock + 3.5);
    // Claude's eyes go over to words instead, from near by and after a turn round her (girl/claude/gaze.js)
    const wordy = person.who === 'claude' && (U.work.goal || (o.k > 0.01 && zoom > 2.2)),
      folding = o.leave ? 0.9 * (1 - o.k) ** 2 * smooth(0.004, 0.05, o.k) : 0;
    U.sign.value.set(wordy ? 0 : e.p, folding + 0.9 * down * down * (t < 60 ? 1 : 0) + 0.05 * sin(clock * 0.7));
  }

  // One picture of her. place: what view.update gave; zoom, rush: how near, how fast one comes nearer; mouse: where the hand is; fix.hold: a tool wants her quite still
  function update(dt, person, { yaw, pitch }, { zoom, rush, mouse, eyeIn, fix }) {
    if (!fix.hold) clock += dt;
    const { U, mood, cloth, figure, girl, arms, REST } = person,
      quiet = still || !!fix.hold,
      calm = 1 - smooth(0, 0.36, eyeIn), // seen from close up every sway of her head is a sway of the whole picture
      alive = quiet ? 0 : calm,
      back = wrap(-yaw), // where one stands, seen from her
      front = smooth(1.5, 0.8, abs(back)),
      follow = smooth(3.0, 1.8, abs(back)),
      busy = mood.busy,
      c = clock,
      step = person.round === undefined ? 0 : yaw - person.round;
    person.round = yaw;
    person.turned = (person.turned ?? 0) + step;

    figure.update(dt, clock, quiet);
    const arm = arms.joints,
      bones = figure.bones[-1];
    [arm.S, arm.E, arm.W].forEach((p, i) => bones[i].value.copy(p));

    // ---- her head: a part of the way to whoever looks, on a soft spring. First the eyes, then the head
    const sway = idle(dt, alive, busy),
      hand = fix.hold ? 0 : mouse.on * calm,
      aim = {
        x:
          0.55 * Math.tanh(back * 1.25) * follow * calm +
          sway.x +
          hand * mouse.x * 0.05 +
          alive * (0.022 * sin(c * 0.43) + 0.014 * sin(c * 0.97 + 2)),
        y:
          sway.y +
          0.009 +
          hand * mouse.y * 0.025 +
          calm * (pitch > HOME.pitch ? 0.5 : 0.44) * Math.tanh((pitch - HOME.pitch) * 1.7) * lerp(1, 0.4, smooth(0.8, 2, abs(back))) * follow +
          alive * (0.012 * sin(c * 0.61 + 1) + 0.007 * sin(c * 1.5 + 0.6)),
        // she leans it to one side; seen from the other that would let the chin hang, so there she holds it straight
        z:
          sway.z -
          0.17 * head.x -
          0.02 * smooth(0.25, 0.8, -back) * smooth(2.2, 1.7, -back) +
          alive * (0.02 * sin(c * 0.29 + 0.5) + 0.01 * sin(c * 0.71)),
      };
    for (const a of ['x', 'y', 'z']) {
      if (quiet) {
        head[a] = 0;
        head['v' + a] = 0;
        continue;
      }
      head['v' + a] += ((aim[a] - head[a]) * 40 - head['v' + a] * lerp(7.6, 12.8, smooth(5, 8, zoom))) * dt;
      head[a] += head['v' + a] * dt;
    }
    mood.update(fix.hold ? 0 : dt);
    const act = mood.now;
    U.head.value.set(head.x + act.x + REST[0], head.y + act.y + REST[1], head.z + act.z + REST[2]);
    mood.hands(fix.hold ? 0 : Math.max(dt, 1e-3), U.head.value, clock, !!fix.hold);
    U.nod.value = smooth(0.05, 0.3, -(head.y + act.y)); // looking down, her face is more in the shade
    const sx = sway.w + alive * (0.05 * sin(c * 0.5) + 0.02 * sin(c * 0.21 + 1)),
      sy = alive * (0.035 * sin(c * 0.5 - 0.7) + 0.02 * sin(c * 0.31 + 2));
    U.body.value.set(sx, sy);

    // ---- where she looks
    if (alive && c > dart.next)
      Object.assign(dart, { next: c + 0.5 + Math.random() * 1.7, x: (Math.random() - 0.5) * 0.014, y: (Math.random() - 0.5) * 0.007 });
    const k = fix.hold ? 1e3 : 1,
      gx = clamp((back - head.x) * 0.09 + hand * mouse.x * 0.02, -0.055, 0.055) * front + alive * dart.x,
      gy = clamp((pitch - head.y) * 0.05 + hand * mouse.y * 0.01, -0.02, 0.028) * front + alive * dart.y;
    gaze.x = near(gaze.x, gx, 16 * k, dt || 0.02) * calm;
    gaze.y = near(gaze.y, gy, 16 * k, dt || 0.02) * calm;
    U.gaze.value.set(gaze.x + act.gx, gaze.y + act.gy);

    // ---- going round her pulls at everything soft, as if she had turned; so does her own head
    cloth.update(dt, -person.turned, U.head.value.toArray(), sx, quiet);
    const spin = cloth.spin,
      v = abs(spin);
    leaf.v += ((spin * 0.32 - leaf.x) * 190 - leaf.v * 9) * dt;
    leaf.x = clamp(leaf.x + leaf.v * dt, -0.6, 0.6);
    if (quiet) leaf.x = leaf.v = 0;
    U.swing.value = leaf.x;
    const stir = still ? 0 : smooth(0.12, 1.5, v); // comes at once, goes slowly
    U.stir.value = near(U.stir.value, stir, stir > U.stir.value ? 9 : 0.95, dt) * (stir || U.stir.value > 0.01 ? 1 : 0);
    if (U.stir.value > 0) {
      if (v > 0.12) way = Math.sign(spin);
      U.sweep.value = (U.sweep.value + dt * way * (0.34 + 0.12 * Math.min(4, v)) + 8) % 8;
    }
    const e = person.ears.update(fix.hold ? 0 : dt, clock, { mood: mood.busy ? mood.id : null, lit: U.sign.value.x, quiet, speed: v }),
      hook = figure.U.hook.value,
      hx = hook.x,
      hy = hook.y;
    figure.U.ear.value.set(e.up, e.tip);
    figure.hookAt(person.DROP.hook, person.DROP.along);
    if (dt > 0 && !fix.hold) girl.drops.jerk(clamp(hook.x - hx, -0.02, 0.02), clamp(hook.y - hy, -0.02, 0.02));
    girl.drops.update(dt, U.head.value, quiet);
    girl.jig?.(
      null,
      quiet ? 0 : dt,
      Math.atan2(U.eye.value.x, U.eye.value.z),
      Math.atan2(U.eye.value.y - 1.6, Math.hypot(U.eye.value.x, U.eye.value.z)),
    );
    girl.halo.step(dt, quiet);
    hover(dt, U, spin, quiet);
    U.breath.value = quiet ? 0 : (breathe(dt) + act.bob) * calm;
    U.glow.value = 0.5 + (alive ? 0.32 * sin(clock * 1.1) : 0);

    // ---- her lids
    if (!quiet && clock > blinkAt) {
      const t = clock - blinkAt;
      blink = t < 0.07 ? t / 0.07 : t < 0.11 ? 1 : 1 - (t - 0.11) / 0.13;
      if (t > 0.24) {
        blink = 0;
        twice = !twice && Math.random() < 0.25;
        blinkAt = clock + (twice ? 0.1 : 2 + Math.random() * 3.6);
      }
    }
    if (round.on && round.leave && blink === 0) blinkAt = Math.max(blinkAt, clock + 0.4); // no blink over her sign while it folds up
    // never quite still: they go along with the eyes, and when they open again the eyes slide back into place
    const tiny = alive * (0.028 + 0.02 * sin(c * 0.83) + 0.014 * sin(c * 2.1 + 1) - clamp(gaze.y * 1.2, -0.03, 0.03));
    if (alive && blink > 0.9 && dart.next > c + 0.05) dart.next = c + 0.05;
    slide = near(slide, blink > 0.5 ? 1 : 0, blink > 0.5 ? 40 : 9, dt);
    U.gaze.value.y -= alive * slide * 0.011;
    U.gaze.value.x += alive * slide * 0.005;
    // how wide they are goes with where one is: from below they open, from above they sink with the gaze, to the side they grow a little narrower
    const P = pitch - HOME.pitch,
      s = abs(back),
      wide = alive
        ? (0.15 * smooth(-0.06, -0.42, P) -
            0.1 * smooth(0.12, 0.75, P) +
            0.2 * smooth(0.3, 1.1, s) -
            0.1 * smooth(0.34, 0.05, s) * smooth(3.4, 1.8, zoom) +
            0.11 * smooth(2.6, 6, zoom)) *
          front *
          calm
        : 0,
      more = alive ? 0.07 * smooth(0.3, 1, s) * Math.sign(back) * front : 0,
      fast = alive ? smooth(1.6, 6.5, v) : 0;
    lids.l = near(lids.l, wide - more, 6, dt);
    lids.r = near(lids.r, wide + more, 6, dt);
    lids.tight = near(lids.tight, fast, fast > lids.tight ? 5 : 2.4, dt);
    if (alive) glance(dt, front * calm, { spin, zoom, rush, busy: mood.busy, open: U.sign.value.x });
    else Object.assign(peep, { p: 0, v: 0, to: 0, list: [] });
    const own = fix.blink ?? Math.max(tiny, smooth(0, 1, blink)),
      eased = (a, o) => (abs(a) > 0.3 ? a : a + (clamp(o + 0.13 * lids.tight, -0.16, 0.4) + peep.p) * (1 - abs(a) / 0.3)),
      lid = (a) => (a < 0 ? own * Math.max(0, 1 + a * 4) + a : Math.max(own, a)),
      lower = (a) => Math.max(smooth(0.55, 1, a) * 0.9 + Math.max(0, a) * 0.1, 0.18 * lids.tight, 0.6 * peep.p),
      left = lid(eased(mood.lids[0], lids.l)),
      rightLid = lid(eased(mood.lids[1], lids.r));
    U.lid.value.set(left, rightLid);
    U.low.value.set(lower(left), lower(rightLid));

    // ---- the eyes wake when one comes close: the pupils open, and now and then a reflection runs across both
    const close = still ? 0 : smooth(3, 5.5, zoom),
      life = still ? 0 : lerp(0.62, 1, close);
    if (close > 0.5 && !awake) {
      awake = true;
      beat = clock + 0.15;
      sign.due = Math.min(sign.due, clock + 0.7);
    }
    if (close < 0.3) awake = false;
    if (clock > beat + (awake ? 5 : 8)) beat = clock;
    U.close.value = close;
    U.alive.value = life;
    U.beat.value = still ? 1 : clamp((clock - beat) / 1.7);
    U.time.value = clock;
    U.pupil.value = (1 + life * (0.13 + 0.04 * sin(clock * 0.8))) * act.pupil * (1 + 0.35 * peep.p * (peep.p < 0 ? 1 : -0.5));
    signs(dt, person, { back, zoom, calm, quiet });
    return { sx, sy, back };
  }
  // what one sees of her from close up depends on the size of the picture: Claude's words
  function words(dt, person, view, zoom, back, quiet) {
    if (person.who !== 'claude') return;
    toWork(person.U, quiet ? 9 : dt, view, false, { turned: round.on && !round.leave && zoom > 2.2, away: !quiet && abs(back) > 1.45 });
    toBeat(person.U, quiet ? 0 : dt, null);
  }
  // takes over how somebody held her head and gives back how it was held until now
  const pose = (next = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }) => {
    const old = { ...head };
    Object.assign(head, next);
    return old;
  };
  return { update, words, pose, sign, round, get clock() { return clock; } }; // prettier-ignore
}

// Where the camera is, seen from her turned head: the iris lies behind the lids and has to know from where one looks
const at = new THREE.Vector3();
export function inHead(point, { sx, sy }, person, out) {
  const { x: a, y: b, z: c } = person.U.head.value,
    q = person.figure.uncrown(at.copy(point)),
    X = q.x - sx,
    x3 = (X - q.z * sy) / (1 + sy * sy),
    z2 = (q.z + X * sy) / (1 + sy * sy) + 0.1,
    y3 = q.y + 1.1,
    x1 = x3 * Math.cos(c) + y3 * Math.sin(c),
    y2 = y3 * Math.cos(c) - x3 * Math.sin(c),
    y = y2 * Math.cos(b) - z2 * Math.sin(b),
    z1 = z2 * Math.cos(b) + y2 * Math.sin(b);
  return out.set(x1 * Math.cos(a) - z1 * Math.sin(a), y - 1.1, z1 * Math.cos(a) + x1 * Math.sin(a) - 0.1);
}
