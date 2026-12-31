// The sunlight in the studio. It comes in high up behind her and stands still in the room: going round her one walks round the light too. The sun itself is never seen. Nothing here is a line painted along an outline:
//  - The light comes through openings in the roof, so the air is lit in broad, soft shafts (`beam`), the same ones that lie on the floor and the wall and light up the dust.
//  - She stands in its way: `map` is her picture as the sun sees her. It gives her shadow on the floor and the dark air behind her.
//  - An edge is lit only if the sun is really seen from there: the way to it, on the screen, must be free (the picture of how near everything is, `near`, tells; its green part is all of her).
//  - A surface that turns to it catches a thin crescent, more at a flat angle (Schlick).
//  - Light goes through what is thin and dies away with the thickness (Beer-Lambert); the colour of the hair or cloth is taken up on the way, so it comes out deeper and warmer.
import * as THREE from 'three/webgpu';
import { CLAUDE, TUCKED, VESPER } from './who.js';
const own = (hex) => vec3(...new THREE.Color(hex).toArray()); // written as a colour, so the twin of a new character turns it into hers
import {
  Fn,
  If,
  abs,
  cameraPosition,
  dot,
  exp,
  float,
  fract,
  length,
  max,
  min,
  mix,
  normalize,
  positionWorld,
  screenCoordinate,
  screenUV,
  sin,
  smoothstep,
  step,
  texture,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { uniform, uniformArray } from './values.js';
import { PULSE } from './pulse.js';

const WARM = '#ffd99a',
  WIDE = 5.5,
  MID = -5.7;
export const FLOOR = -12.52;
// where the sun is, seen from her; A and B span the plane its light goes through
export const SUN = new THREE.Vector3(0.78, 1.0, -0.66).normalize();
const A = new THREE.Vector3(0, 1, 0).cross(SUN).normalize(),
  B = SUN.clone().cross(A).normalize();
const v3 = (v) => vec3(v.x, v.y, v.z);
const warm = vec3(...new THREE.Color(WARM).toArray());

export function createSun(near) {
  // at: where it stands on the screen; unit: how much of the screen one unit of hers is; thin: width of a lit edge; power: how much one looks into the light
  const U = {
    at: uniform(new THREE.Vector2()),
    unit: uniform(new THREE.Vector2(1, 1)),
    thin: uniform(0.02),
    power: uniform(1),
    dusk: uniform(TUCKED ? 1 : 0) /* the green is orange for Claude, red for Vesper */,
    cool: uniform(0) /* 1: the shafts are blue, for the bag of chips (chips.html) */,
    own: uniform(0),
    tint: uniform(new THREE.Vector3(1, 1, 1)) /* a colour chosen by hand (settings.js) instead of all these: own 1, and which one */,
    green: uniform(1) /* the shafts in the air: 1 green like her, 0 gold */,
    rays: uniform(1) /* 0: the shafts in the air are put out, the light on her stays */,
    time: uniform(0),
    floor: uniform(FLOOR) /* goes down when her legs grow longer (figure.js) */,
    strong: uniform(1),
    fat: uniform(1),
    pace: uniform(1),
    through: uniform(1),
    rim: uniform(1),
    spots: uniform(1),
    soft: uniform(1),
    dust: uniform(1),
    grain: uniform(1),
    spark: uniform(1),
    drift: uniform(1),
  };
  const free = (at) => step(texture(near.texture, at).level(0).g, 1e-4);
  // the way to the sun on the screen, in her units
  const toward = () => U.at.sub(screenUV).div(U.unit);

  // what the sun adds to a colour. sheer: how much light the stuff lets through; fuzz: hair and cloth have fine fibres that catch light all round
  const shine = (
    c,
    n,
    {
      sheer = 0.3,
      fuzz = 0.35,
      through = null,
      k = 1,
      pale = 0.4 /* how much of the lit edge is the light itself and not the colour of the stuff */,
    } = {},
  ) => {
    const q = toward(),
      s = normalize(q.add(1e-5)),
      l = v3(SUN),
      v = normalize(cameraPosition.sub(positionWorld)),
      step2 = (m, r) => free(screenUV.add(m.mul(U.unit).mul(r)));
    let edge = float(0);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2,
        m = vec2(Math.cos(a), Math.sin(a)),
        see = dot(m, s).mul(0.5).add(0.5);
      edge = max(edge, step2(m, U.thin.mul(see.mul(0.75).add(0.4))).mul(mix(float(fuzz), 1, smoothstep(0.25, 0.7, see))));
    }
    // how thick it is here: the way to the nearest open edge on the side of the sun
    const turn = (a) => vec2(s.x.mul(Math.cos(a)).sub(s.y.mul(Math.sin(a))), s.x.mul(Math.sin(a)).add(s.y.mul(Math.cos(a)))),
      open = (r) =>
        step2(s, r)
          .add(step2(turn(1), r))
          .add(step2(turn(-1), r))
          .div(3);
    const thick = float(1).sub(open(0.06).mul(0.36).add(open(0.14).mul(0.34)).add(open(0.27).mul(0.3))),
      lets = exp(thick.mul(-2.3)).sub(Math.exp(-2.3)).max(0).mul(sheer).mul(U.through);
    const facing = max(dot(n, l), 0),
      graze = float(1)
        .sub(max(dot(n, v), 0))
        .pow(5)
        .mul(0.96)
        .add(0.04),
      lit = smoothstep(0.02, 0.1, facing)
        .mul(open(0.16))
        .mul(graze.mul(0.8).add(facing.mul(0.35)));
    const hit = struck(positionWorld); // the shafts are seen on her: where one strikes, her edges and shoulders are bright
    const wash = hit.mul(smoothstep(-0.22, 0.4, dot(n, l))).mul(open(0.1).mul(0.6).add(0.4)); // the light that falls on her itself, with the clear edge of the shaft
    const close = exp(length(q).mul(-0.11)).mul(2.1); // the nearer the sun stands to an edge, the more it gets
    const glow = (through ?? c.mul(c).mul(2.4).add(c.mul(0.55))).mul(warm).mul(3);
    const lamp = TUCKED ? warm.mul(mix(vec3(1.05, 0.56, 0.34), vec3(1), smoothstep(0.03, 0.16, dot(c, vec3(0.3, 0.6, 0.1))))) : warm; // on her dark cloth the gold of the sun turned olive: there it is ember
    return c
      .mul(mix(vec3(1), vec3(0.93, 0.945, 0.97), U.power))
      .add(
        lamp
          .mul(c.mul(0.5).add(c.mul(c).mul(0.3)).mul(2.6).add(0.04))
          .mul(wash)
          .mul(U.spots)
          .mul(U.power)
          .mul(k),
      )
      .add(
        glow
          .mul(lets)
          .add(
            lamp.mul(c.mul(1 - pale + (0.4 - pale) * 1.5).add(pale)).mul(
              max(edge.mul(mix(float(0.85), 1.5, hit)), lit.mul(mix(float(0.7), 2.4, hit)))
                .mul(1.3)
                .mul(U.rim),
            ),
          )
          .mul(close)
          .mul(U.power)
          .mul(k),
      );
  };
  // the ink line on the side of the sun is burnt through by it
  const burn = (c) => {
    const s = normalize(toward().add(1e-5));
    let o = float(0);
    for (const a of [-0.8, 0, 0.8])
      o = o.add(
        free(
          screenUV.add(
            vec2(s.x.mul(Math.cos(a)).sub(s.y.mul(Math.sin(a))), s.x.mul(Math.sin(a)).add(s.y.mul(Math.cos(a))))
              .mul(U.unit)
              .mul(U.thin.mul(0.9)),
          ),
        ),
      );
    return mix(c, warm.mul(0.8), smoothstep(0.3, 1, o.div(3)).mul(U.power).mul(0.75));
  };

  // ---- the light in the room. Broad and faint, with soft edges, as through leaves far above; thin bright shafts looked like stage lamps.
  const across = (p) => vec2(dot(p, v3(A)), dot(p, v3(B)).sub(MID * B.y));
  // SHEAF: what one sees in the air. Few and really broad, one great and by far the brightest one behind her and others, much fainter, beside it at uneven distances, with quiet dark between them; their edges are soft and the light inside is not even: leaves far above let more through here and less there. Many narrow ones of one width always looked thin and like stage lamps, however bright they were.
  const SHEAF = [
    [0.55, 3.0, 1.2, 1.35],
    [-2.3, 1.4, 0.55, 0.95],
    [2.9, 1.0, 0.75, 0.6],
    [-0.75, -2.1, 0.6, 0.6],
    [-4.6, 3.6, 1.0, 0.45],
    [5.2, 4.2, 1.15, 0.4],
  ];
  // SHAFTS: the spots of light on her, small gaps between those leaves.
  // Every shaft is a round bundle of rays through one opening. x, y: where it goes through the plane across the light (y up her body: about -4.6 at her feet, 4.6 at her head); w: its width; g: how strong. Most of them meet her, a few pass close by: the light is meant for her, not for the room.
  // They breathe and wander slowly, each in its own time.
  const SHAFTS = [
    [0.35, 4.1, 0.33, 1.15],
    [-1.0, 2.7, 0.22, 1.3],
    [1.15, 2.1, 0.17, 1.25],
    [0.1, 0.6, 0.3, 1],
    [-0.85, -1.1, 0.18, 1.15],
    [1.95, 0.2, 0.26, 0.85],
    [-2.3, 1.2, 0.15, 0.95],
    [3.0, 3.0, 0.17, 0.7],
    [-3.4, 3.6, 0.24, 0.5],
  ];
  // Where they are is worked out once for a picture (breathe) and not at every point of it.
  const ALL = [...SHEAF, ...SHAFTS],
    now = uniformArray(ALL.map(() => new THREE.Vector4())),
    shaft = (L, k) => {
      const v = now.element(ALL.indexOf(L));
      return { c: v.xy, w: v.z, g: v.w };
    };
  const breathe = () => {
    const t = U.time.value;
    ALL.forEach(([x, y, w, g], i) => {
      const k = i < SHEAF.length ? i : i - SHEAF.length;
      now.array[i].set(
        Math.sin(t * (0.13 + 0.02 * k) + k * 1.7) * 0.14 + x,
        Math.sin(t * (0.09 + 0.015 * k) + k * 2.6) * 0.14 + y,
        (Math.sin(t * (0.17 + 0.02 * k) + k * 2.3) * 0.14 + 1) * w,
        (Math.sin(t * (0.31 + 0.04 * k) + k * 2.9) * 0.2 + 0.8) * g,
      );
    });
  };
  breathe();
  const beam = (p) => {
    const q = across(p).toVar();
    return SHEAF.map((L, k) => {
      const { c, w: w0, g } = shaft(L, k),
        w = w0.mul(U.fat);
      return smoothstep(1, 0.45, length(q.sub(c)).div(w))
        .mul(g)
        .mul(0.8);
    }).reduce((a, b) => a.add(b));
  };
  // The light runs down a shaft: long soft waves that travel with it, and threads of brighter and darker air in it that slowly turn. l: how far along it, a: across it (-1 to 1)
  // leaf: across a broad shaft lie brighter and darker bands of unequal width, that shift slowly as a crown of leaves moves in the wind
  const leafy = (a, k) => {
    const t = U.time,
      b = (n, v, p) =>
        sin(
          a
            .mul(n)
            .add(t.mul(v))
            .add(k * p),
        );
    return b(3.4, 0.11, 1.9)
      .mul(0.3)
      .add(b(8.3, -0.16, 3.1).mul(0.13))
      .add(b(17.3, 0.2, 0.7).mul(0.05))
      .add(0.76)
      .clamp(0.12, 1.4);
  };
  const flow = (l, a, k) => {
    const t = U.time,
      wave = sin(
        l
          .mul(0.95)
          .add(t.mul(0.85 + 0.07 * k))
          .add(
            sin(
              a
                .mul(2.3)
                .add(k * 1.7)
                .add(t.mul(0.23)),
            ).mul(1.5),
          ),
      ).mul(
        sin(
          l
            .mul(0.41)
            .add(t.mul(0.52))
            .add(a.mul(1.4))
            .add(k * 2.1),
        )
          .mul(0.5)
          .add(0.5),
      ),
      thread = sin(
        a
          .mul(6.5)
          .add(sin(l.mul(0.3).add(t.mul(0.4)).add(k)).mul(1.3))
          .add(t.mul(0.21))
          .add(k * 1.3),
      );
    return wave.mul(0.5).add(thread.mul(0.27)).add(0.9);
  };
  // where a shaft strikes her, with a clear edge
  const struck = (p) => {
    const q = across(p).toVar();
    return SHAFTS.slice(0, 7)
      .map((L, k) => {
        const { c, w } = shaft(L, k);
        return smoothstep(1.06, 0.94, length(q.sub(c)).div(w.mul(1.5)));
      })
      .reduce((a, b) => max(a, b));
  };
  // her picture as the sun sees her
  const map = new THREE.RenderTarget(2048, 2048, {
      type: THREE.FloatType,
      format: THREE.RGFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    }),
    lamp = new THREE.OrthographicCamera(-WIDE, WIDE, WIDE, -WIDE, 1, 40);
  {
    const mid = new THREE.Vector3(0, MID, 0);
    lamp.matrixAutoUpdate = false;
    lamp.matrix.makeBasis(A, B, SUN).setPosition(mid.addScaledVector(SUN, 20));
    lamp.matrixWorldNeedsUpdate = true;
    lamp.updateMatrixWorld(true);
  }
  const deep = 20 + MID * SUN.y; // how far a point is from the lamp: deep - p . SUN
  const clear = (p, soft = 0) => {
    const q = across(p).div(WIDE * 2),
      uv = vec2(q.x.add(0.5), float(0.5).sub(q.y)),
      d = float(deep).sub(dot(p, v3(SUN))),
      one = (x, y) => {
        const s = texture(map.texture, uv.add(vec2(x, y).mul(soft))).level(0).g;
        return step(s.max(1e-4).reciprocal(), d.sub(0.12)).mul(step(1e-4, s));
      };
    if (!soft) return one(0, 0).oneMinus();
    let sum = float(0);
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4,
        r = Math.sqrt((i + 0.5) / 12);
      sum = sum.add(one(Math.cos(a) * r, Math.sin(a) * r));
    }
    return sum.div(12).oneMinus();
  };
  // The lit air between the eye and what one sees; ray: { o the eye, d the way, from, to how far }. A shaft is a straight tube, so how much of it the eye looks through is worked out at once instead of felt out in steps: its edges are clear from every side and there is no grain.
  // Behind her the air is darker, softly: a broad shaft is looked at in one point only, and her exact shadow there was a black hole with a torn edge beside her hair.
  const flat = Math.hypot(SUN.x, SUN.z),
    shaded = (p, w) => {
      const q = across(p);
      return smoothstep(w.mul(0.5).add(1.1), 0.1, abs(q.x))
        .mul(smoothstep(5.6, 3.6, abs(q.y)))
        .mul(smoothstep(0.2, -1.6, p.x.mul(SUN.x / flat).add(p.z.mul(SUN.z / flat))))
        .mul(0.75)
        .oneMinus();
    };
  function air(ray) {
    const m = new THREE.NodeMaterial();
    Object.assign(m, { transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
    m.fragmentNode = Fn(() => {
      const { o, d, from, to, ahead } = ray(),
        stop = min(to, texture(near.texture, screenUV).level(0).g.max(1e-4).reciprocal().div(ahead)).toVar(),
        noise = fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189));
      const O = across(o).toVar(),
        V = vec2(dot(d, v3(A)), dot(d, v3(B))).toVar(),
        fast = dot(V, V).max(0.04).toVar();
      const sum = float(0).toVar();
      SHEAF.forEach((L, k) => {
        const { c, w: w0, g } = shaft(L, k),
          w = w0.mul(U.fat),
          r = O.sub(c).toVar(),
          t = dot(r, V).div(fast).negate().toVar(),
          off = length(r.add(V.mul(t)))
            .div(w)
            .toVar();
        If(off.lessThan(1).and(t.greaterThanEqual(from)).and(U.rays.greaterThan(0)), () => {
          /* beside the shaft there is nothing to work out */ const p = o.add(d.mul(t)).toVar();
          const side = r.add(V.mul(t)).toVar(),
            a = side.x.mul(V.y).sub(side.y.mul(V.x)).div(fast.sqrt()).div(w);
          sum.addAssign(
            off
              .oneMinus()
              .max(0)
              .pow(U.soft.mul(0.8))
              .mul(leafy(a, k))
              .mul(flow(dot(p, v3(SUN)), a, k))
              .mul(w.mul(0.45).add(0.3))
              .mul(2)
              .div(fast.sqrt())
              .mul(g)
              .mul(step(from, t))
              .mul(smoothstep(0, 0.35, stop.sub(t)))
              .mul(shaded(p, w))
              .mul(smoothstep(U.floor.sub(0.5), U.floor.add(9), p.y).mul(0.75).add(0.25))
              .mul(smoothstep(9, 2, length(p.xz)))
              .mul(smoothstep(0.8, 2.1, length(p.xz)) /* not in the air right on her: it lay as a brown haze on the dark hair beside her neck */),
          );
        });
      });
      const lit = sum
          .mul(PULSE.thump.mul(0.42).add(1).sub(PULSE.dance.mul(0.1)))
          .mul(0.06)
          .mul(U.rays)
          .mul(U.strong),
        ahead2 = dot(d, v3(SUN)).mul(0.5).add(0.5); // dust throws light on forward: against the sun it is seen more
      return vec4(
        mix(
          mix(
            mix(
              mix(VESPER ? vec3(1, 0.3, 0.26) : vec3(1, 0.83, 0.5), VESPER ? vec3(1, 0.72, 0.64) : vec3(1, 0.94, 0.74), lit.mul(4).min(1)),
              mix(
                mix(own('#86f6bc'), VESPER ? vec3(1, 0.14, 0.16) : vec3(1, 0.5, 0.2), U.dusk),
                mix(own('#ddffd4'), VESPER ? vec3(1, 0.6, 0.54) : vec3(1, 0.8, 0.58), U.dusk),
                lit.mul(3.2).min(1),
              ),
              U.green,
            ),
            mix(vec3(0.07, 0.26, 1), vec3(0.2, 0.52, 1), lit.mul(3.2).min(1)),
            U.cool,
          ),
          mix(U.tint, mix(U.tint, vec3(1), 0.3), lit.mul(3.2).min(1)),
          U.own,
        )
          .mul(lit.mul(ahead2.mul(0.9).add(0.45)).mul(U.power))
          .add(noise.sub(0.5).div(300))
          .max(0),
        1,
      );
    })();
    return m;
  }
  // which way the sun lies on the screen
  const S = new THREE.Vector3();
  function update(camera, view, high, power = 1) {
    S.copy(SUN).transformDirection(camera.matrixWorldInverse);
    U.unit.value.set(1 / view / camera.aspect, -1 / view);
    U.at.value.set(0.5 + (S.x * 11) / view / camera.aspect, 0.5 - (S.y * 11) / view);
    const against = Math.min(1, Math.max(0, 0.6 - S.z)); // 1: it stands behind her as one sees her
    U.thin.value = Math.max(0.02, (1.7 * view) / high);
    U.power.value = power * (0.6 + 0.4 * against);
  }
  return { U, breathe, shine, burn, beam, clear, air, update, map, lamp };
}
