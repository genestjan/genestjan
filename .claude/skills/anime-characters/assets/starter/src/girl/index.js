// Puts her together: every part is painted once and once more as its ink line.
import * as THREE from 'three/webgpu';
import { V, clamp, cord, lerp, merge, sheet } from './build.js';
import { cloverShape } from './clover/leaf.js';
import { createToon, LIFT } from './toon.js';
import { createCloth } from './cloth.js';
import { createFaceArt } from './face-art.js';
import { earGeometry, headGeometry } from './head.js';
import { createDrops } from './drops.js';
import { earrings, halo, seatOf } from './jewels.js';
import { createHair, lay } from './hair.js';
import { lidGeometry, whiteGeometry } from './eyes.js';
import { createMouth } from './mouth.js';
import { charms, frameGeometry, lensGeometry } from './glasses.js';
import { createBody } from './clover/outfit.js';
import { cast } from './drape.js';
import { during } from './shapes.js';
import { fuse, mark } from './fuse.js';
import { CLAUDE, TUCKED, VESPER, WHO } from './who.js';
import { burstShape, createSteps, mascotPaint, mascotShape } from './claude/mascot.js';
import { createOutfit } from './claude/outfit.js';
import { createSuit } from './vesper/outfit.js';
import { hornShapes } from './vesper/horns.js';
import { starShape } from './vesper/star.js';

export function createGirl(scene, style) {
  const skull = location.hash.includes('head'),
    bare = skull || location.hash.includes('bare'),
    cloth = createCloth(),
    toon = createToon(cloth),
    groom = createHair(cloth),
    art = Object.assign(createFaceArt(), { fringe: groom.edge }),
    root = new THREE.Group();
  scene.add(root);
  // the clothes first, then the hair that lies on them, then its shade on the clothes
  toon.body(true);
  const worn = during('body', () => (VESPER ? createSuit : CLAUDE ? createOutfit : createBody)(toon, cloth), WHO);
  toon.body(false);
  for (const p of worn) p.geo.translate(0, LIFT, 0);
  // what stands in the way of the sun: everything that is drawn is also drawn once as nothing but its distance
  const veils = {},
    tagOf = () => part,
    veil = (geo, net) => {
      const m = new THREE.Mesh(
        geo,
        (veils[`${toon.at()} ${net}`] ||= toon.nearness(net, 0)),
      ); /* one for each way of moving: with a common one the earrings hung still here while they swung in the picture, and left a black hole in the light */
      m.frustumCulled = false;
      m.userData.part = tagOf();
      toon.fore.add(m);
    };
  const hiddenNow = {};
  let number = 0,
    part = 'face';
  const tag = (m) => {
      m.userData.part = part;
      return m;
    },
    add = (geo, mat, { net = null, ink = null, k = 1, order = 0, solid = true } = {}) => {
      if (solid && !order) veil(geo, net);
      const list = [new THREE.Mesh(geo, mat)];
      mark(geo, ++number, ink && !ink.isMaterial ? new THREE.Color(ink) : null, k);
      if (ink) {
        const m = new THREE.Mesh(geo, ink.isMaterial ? ink : toon.lines(net));
        m.userData.inked = true;
        list.push(m);
      }
      for (const m of list) {
        m.frustumCulled = false;
        m.renderOrder = order;
        root.add(tag(m));
      }
      return list[0];
    };
  add(during('head', headGeometry, WHO), toon.face(art), { ink: toon.faceInk(art, '#8d5a52') });
  add(whiteGeometry(), toon.eyes(art));
  add(lidGeometry(), toon.lids());
  const mouth = createMouth();
  add(mouth.geo, toon.lids(true));
  if (!TUCKED /* hers are under her hair */ && (!skull || location.hash.includes('ears'))) {
    toon.mode('ear');
    add(during('ears', earGeometry, WHO), toon.face(art), { ink: toon.faceInk(art, '#8d5a52') });
    toon.mode('head');
  }
  part = 'hair';
  add(groom.cap, toon.hair(null), { solid: false });
  {
    const m = new THREE.Mesh(groom.cap, toon.nearness(null));
    m.frustumCulled = false;
    toon.fore.add(m);
  }
  // the hair: one shape for everything that moves in the same net, made anew when the style changes
  const locks = {},
    shown = skull ? [] : bare ? ['front'] : ['front', 'fall', 'back', 'fine'];
  function dress(next) {
    const made = groom.build(next);
    if (made.lead) toon.U.lead.value.set(...made.lead);
    for (const net of shown) {
      if (!(net in made)) continue;
      const g = made[net];
      if (!locks[net]) {
        if (!g) continue;
        locks[net] = [
          add(g, toon.hair(net), { solid: false }),
          add(g, toon.inkOf(net, net === 'fine' ? (VESPER ? '#050508' : '#2f8272') : toon.INK, net === 'fine' ? 0.62 : net === 'front' ? 0.9 : 1), {
            solid: false,
          }) /* a single hair gets a thin line in its own green: drawn dark it is a scratch */,
        ];
        locks[net][0].name = `hair ${net}`;
        locks[net][1].userData.inked = true;
        if (net !== 'fine') {
          const f = new THREE.Mesh(g, toon.nearness(net));
          f.name = net;
          f.frustumCulled = false;
          toon.fore.add(f);
        }
        continue;
      }
      const old = locks[net][0].geometry;
      for (const m of locks[net]) {
        m.visible = !!g;
        if (g) m.geometry = g;
      }
      if (toon.fore) {
        const f = toon.fore.children.find((m) => m.name === net);
        if (f) {
          f.visible = !!g;
          if (g) f.geometry = g;
        }
      }
      if (g) old.dispose();
    }
    toon.U.rank.value = Math.max(
      ...shown.map((n) => (locks[n] ? locks[n][0].geometry.attributes.rank.array.reduce((a, b) => Math.max(a, b), 0) : 0)),
    );
    if (made.fall) {
      cast(made.fall, toon.cast.image.data, toon.cast.image.width);
      toon.cast.needsUpdate = true;
    }
  }
  dress(style);
  // the pin over her right temple: her clover. It lies on her hair, wherever that is: the outside of the locks is measured under it, it is tilted as they lie there and set on the highest place, so no lock can ever cover it
  if (!skull && VESPER) {
    part = 'horns';
    toon.mode('horn');
    const h = hornShapes();
    add(h.horns, toon.horn(), { ink: '#050508', k: 0.9 });
    add(h.golden, toon.gold(), { ink: '#4a3120', k: 0.5 });
    add(h.stars, toon.ruby(), { ink: '#2c0410', k: 0.5 });
    toon.mode('head');
    part = 'hair';
  }
  if (!skull) {
    toon.mode('pin');
    const c = VESPER ? lay(-50, 1.36, 0) : lay(-60, 1.02, 0),
      up = V(0, 1, 0),
      hairs = ['front', 'fall', 'back'].flatMap((n) => (locks[n] ? [locks[n][0].geometry.attributes.position] : []));
    let n = V(c.x, (c.y - 0.06) * 0.7, c.z).normalize();
    const X = V(),
      Y = V(),
      side = () => {
        X.crossVectors(up, n).normalize();
        Y.crossVectors(n, X);
      };
    const top = (x, y, r) => {
      let h = -1;
      for (const at of hairs)
        for (let i = 0; i < at.count; i++) {
          const p = V(at.getX(i) - c.x, at.getY(i) - c.y, at.getZ(i) - c.z),
            d = p.dot(n);
          if (d > h && d < 0.6 && Math.hypot(p.dot(X) - x, p.dot(Y) - y) < r) h = d;
        }
      return h;
    };
    side();
    {
      const E = 0.12,
        dx = (top(E, 0, 0.07) - top(-E, 0, 0.07)) / (2 * E),
        dy = (top(0, E, 0.07) - top(0, -E, 0.07)) / (2 * E);
      n.addScaledVector(X, -0.7 * clamp(dx, -0.8, 0.8))
        .addScaledVector(Y, -0.7 * clamp(dy, -0.8, 0.8))
        .normalize();
      side();
    }
    c.addScaledVector(n, top(0, 0, 0.18) + 0.012);
    if (VESPER) {
      /* the morning star in red, on a gold one, with two gold needles through the hair behind it */ const up2 = Y.clone().addScaledVector(X, 0.18),
        at = c.clone().addScaledVector(n, 0.035),
        pinAt = (a, l, b) =>
          cord(
            (t) => {
              const q = lerp(-l, l, t);
              return c
                .clone()
                .addScaledVector(X, Math.cos(a) * q)
                .addScaledVector(Y, Math.sin(a) * q + b)
                .addScaledVector(n, -0.012 - 0.16 * q * q);
            },
            0.0125,
            { rows: 24, taper: 8 },
          );
      add(starShape(at, n, 0.16, { up: up2, h: 0.32, waist: 0.24 }), toon.ruby(), { ink: '#2c0410', k: 0.7 });
      add(
        merge([
          starShape(c.clone().addScaledVector(n, 0.012), n, 0.205, { up: up2, h: 0.16, waist: 0.27 }),
          pinAt(0.5, 0.25, -0.03),
          pinAt(0.5, 0.22, 0.045),
        ]),
        toon.gold(),
        { ink: '#4a3120', k: 0.6 },
      );
    } else if (CLAUDE) {
      const u = 0.034,
        foot = c.clone().addScaledVector(Y, -0.2).addScaledVector(n, 0.03);
      add(mascotShape(foot, n, Y, u, { flat: 0.55 }), mascotPaint(toon), { ink: '#4a1f17', k: 0.8 });
      add(
        cord(
          (t) =>
            c
              .clone()
              .addScaledVector(X, 0.3 * (t - 0.5) * 2)
              .add(V(0, -0.12, 0))
              .addScaledVector(n, -0.06 * (2 * t - 1) ** 2),
          0.014,
          { rows: 20 },
        ),
        toon.gold(),
        { ink: '#4a3120', k: 0.6 },
      );
    } else {
      const g = cloverShape(c, n, { size: 0.185, stem: false, height: 0.7, loose: 0.5 }),
        { leaf, ink } = toon.clover(),
        needle = cord(
          (t) =>
            c
              .clone()
              .addScaledVector(X, 0.27 * (t - 0.5) * 2)
              .add(V(0, -0.1 * (t - 0.5), 0))
              .addScaledVector(n, -0.06 * (2 * t - 1) ** 2),
          0.013,
          { rows: 20 },
        );
      add(g.leaves, leaf, { ink });
      add(merge([g.bead, needle]), toon.gold(), { ink: '#4a3120', k: 0.6 });
    }
    toon.mode('head');
  }
  part = 'glass';
  if (!skull && !VESPER) {
    toon.mode('glass');
    add(frameGeometry(), toon.frame());
    if (CLAUDE) add(merge(charms().map(([at, n]) => burstShape(at, n, 0.04, { h: 0.22, thin: 0.11 }))), toon.gold(), { ink: '#4a1f17', k: 0.4 });
    add(lensGeometry(), toon.lens(), { order: 5 });
    toon.mode('head');
  }
  // her earrings, two pairs of which she wears one, and the halo (jewels.js). What belongs to a pair is remembered with its veil, so the other one is gone from the picture and from the sun's picture
  part = 'jewel';
  const pairs = {};
  if (!skull) {
    const from = [root.children.length, toon.fore.children.length],
      made = earrings(toon, add);
    for (const [name, list] of Object.entries(made)) {
      const geos = new Set(list.map((m) => m.geometry));
      pairs[name] = fuse([...root.children, ...toon.fore.children].filter((m) => geos.has(m.geometry)));
    }
  }
  // four halos: each is built the first time she puts it on. The old one draws itself in, the new one springs open
  const halos = {},
    crown = { on: null, next: null, v: 0 },
    putOn = (name) => {
      if (skull) return;
      if (!halos[name]) {
        const from = [root.children.length, toon.fore.children.length];
        part = 'halo';
        halo(toon, add, name);
        halos[name] = fuse([...root.children.slice(from[0]), ...toon.fore.children.slice(from[1])]);
        part = 'body';
        if (hiddenNow.halo) for (const m of halos[name]) m.layers.set(1);
      }
      for (const [n, list] of Object.entries(halos)) for (const m of list) m.visible = n === name;
      crown.on = name;
      toon.U.shiny.value = { sun: 0.7, moon: 0.4, four: 0.42, fine: 0.8, disc: 0.5, shards: 0.75, orbit: 0.5 }[name] ?? 1;
      {
        const o = seatOf(name);
        toon.U.crownAt.value.copy(o.at);
        toon.U.crownUp.value.copy(o.up);
        toon.U.crownFace.value = o.face;
      }
    };
  const halved = {
    set(name) {
      if (!crown.on) putOn(name);
      else crown.next = name === crown.on ? null : name;
    },
    get now() {
      return crown.next ?? crown.on;
    },
    step(dt, still) {
      const u = toon.U.worn;
      if (still) {
        if (crown.next) putOn(crown.next);
        crown.next = null;
        u.value = 1;
        crown.v = 0;
        return;
      }
      if (crown.next) {
        u.value = Math.max(0, u.value - dt * (1.2 + 9 * (1.08 - u.value)));
        if (u.value === 0) {
          putOn(crown.next);
          crown.next = null;
          crown.v = 0;
        }
        return;
      }
      if (Math.abs(u.value - 1) + Math.abs(crown.v) < 1e-3) {
        u.value = 1;
        return;
      }
      for (let i = 0, n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; i < n; i++) {
        crown.v += ((1 - u.value) * 150 - crown.v * 12) * h;
        u.value += crown.v * h;
      }
    },
  };
  const drops = createDrops(cloth, toon.U),
    wear = (name) => {
      for (const [n, list] of Object.entries(pairs)) for (const m of list) m.visible = n === name;
      drops.wear(name);
      toon.U.pair.value = name === 'chain' ? 1 : 0;
    };
  const labels = {};
  part = 'body';
  for (const p of worn) {
    const from = [root.children.length, toon.fore.children.length];
    toon.mode(p.mode);
    add(p.geo, p.mat, { ...p, solid: false });
    const m = new THREE.Mesh(p.geo, (veils[`${p.mode} ${p.net ?? null}`] ||= toon.nearness(p.net ?? null, 0)));
    m.frustumCulled = false;
    toon.fore.add(tag(m));
    if (p.sticker) labels[p.sticker] = [...root.children.slice(from[0]), ...toon.fore.children.slice(from[1])];
  }
  toon.mode('head');
  // the stickers on her arm: all are there, one is seen
  const stick = (name) => {
    if (!labels[name]) name = 'clover';
    for (const [n, list] of Object.entries(labels)) for (const m of list) m.visible = n === name;
  };
  {
    const own = new Set([pairs, halos, labels].flatMap((o) => Object.values(o).flat()));
    for (const l of Object.values(labels)) for (const m of l) own.add(m);
    fuse([...root.children, ...toon.fore.children].filter((m) => !own.has(m)));
  }
  // what cannot be in the picture need not be drawn: far in her eye nothing but the eye
  // On the way into her eye only the eye is in the picture: all the rest of her need not be drawn (main.js). far: so near that not even her hair throws a shade into it any more
  let out = null;
  const eyeOnly = (on, deep = false) => {
    if (out) for (const m of out) m.visible = true;
    out = null;
    if (on) {
      out = [
        ...root.children.filter((m) => m.visible && m.userData.part && m.userData.part !== 'face' && m.userData.part !== 'glass'),
        ...toon.fore.children.filter((m) => m.visible && (deep || (m.userData.part && m.userData.part !== 'hair' && m.userData.part !== 'face'))),
      ];
      for (const m of out) m.visible = false;
    }
  };
  const hide = (name, on) => {
    if (!!hiddenNow[name] === on) return;
    hiddenNow[name] = on;
    for (const list of [root.children, toon.fore.children]) for (const m of list) if (m.userData.part === name) m.layers.set(on ? 1 : 0);
  };
  return {
    jig: CLAUDE ? createSteps(toon.U.jig) : null,
    apart: fuse.apart,
    figure: toon.figure,
    only: new THREE.Scene(),
    hide,
    eyeOnly,
    halo: halved,
    U: toon.U,
    mouth,
    drops,
    wear,
    stick,
    sun: toon.sun,
    near: toon.near,
    behind: toon.behind,
    fore: toon.fore,
    art,
    cloth,
    root,
    hair: { dress, ends: groom.ends, locks },
  };
}
