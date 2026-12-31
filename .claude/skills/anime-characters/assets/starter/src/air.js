// The studio round her: a square, dark room with rounded corners and large, clean tiles, a floor on which she really stands, the sunlight that falls in from high up (girl/sun.js) and fine, sharp specks of dust that light up in its shafts. Nothing else.
// Not a cylinder: its curved lines looked like the inside of a tin. Seen from outside the walls the floor simply goes on, so there is never a black end.
import * as THREE from 'three/webgpu';
import {
  instanceIndex,
  Fn,
  If,
  abs,
  atan,
  attribute,
  cameraProjectionMatrix,
  cameraViewMatrix,
  cos,
  dot,
  exp,
  float,
  fract,
  fwidth,
  length,
  max,
  min,
  mix,
  positionGeometry,
  screenCoordinate,
  select,
  sin,
  smoothstep,
  sqrt,
  step,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { uniform } from './girl/values.js';
import { PULSE, hatOf } from './girl/pulse.js';
import { seeded } from './girl/build.js';
import { SUN } from './girl/sun.js';

const WALL = { low: '#15161a', mid: '#1a1b1f', high: '#101114', line: '#08090a', edge: '#33363b' },
  GROUND = { near: '#1a1b1f', line: '#08090a' },
  DAY = 0.008 /* how much of the sunlight wall and floor throw back */,
  TILE = 1.1,
  FLAT = TILE * 10,
  BEND = (TILE * 8) / Math.PI,
  HALF = FLAT + BEND; // ten tiles from the middle of a wall to where it bends, four round the corner
const FEET = [
  [0.76, 0.32],
  [-0.54, 0.14],
]; // where she stands
const raw = (h) => vec3(...[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));

export function createAir(scene, camera, sun) {
  const U = {
      time: uniform(0),
      back: uniform(new THREE.Matrix4()),
      eye: uniform(new THREE.Vector3()),
      ahead: uniform(new THREE.Vector3()),
      out: uniform(new THREE.Matrix4()) /* from the room to her */,
      stand: uniform(0) /* 1: she stands on it with her soles */,
    },
    t = U.time;
  const alone = new THREE.Scene(); // the bare room, for what of her runs out into it
  // where the line of sight enters the room and where it ends: at the wall or the floor. turn: the way along the wall there, inward: which way the wall looks
  const sight = (at) => {
    const p = U.back.mul(vec4(at, 1, 1)),
      d = p.xyz.div(p.w).sub(U.eye).normalize().toVar(),
      o = U.eye,
      s = vec2(select(d.x.lessThan(0), -1, 1), select(d.z.lessThan(0), -1, 1)),
      v = s.mul(max(abs(d.xz), 1e-4)).toVar(),
      a = s.mul(HALF).sub(o.xz).div(v),
      b = s.mul(-HALF).sub(o.xz).div(v),
      box = min(a.x, a.y).toVar(),
      h = o.xz.add(d.xz.mul(box)).toVar(),
      q = abs(h).sub(FLAT).toVar(),
      corner = step(0, min(q.x, q.y)).toVar();
    const C = vec2(select(h.x.lessThan(0), -FLAT, FLAT), select(h.y.lessThan(0), -FLAT, FLAT)).toVar(),
      m = o.xz.sub(C).toVar(),
      A = dot(d.xz, d.xz).max(1e-4),
      H = dot(m, d.xz),
      wall = mix(
        box,
        sqrt(
          H.mul(H)
            .sub(A.mul(dot(m, m).sub(BEND * BEND)))
            .max(0),
        )
          .sub(H)
          .div(A),
        corner,
      ).toVar(),
      hit = o.xz.add(d.xz.mul(wall)).toVar(),
      l = hit.sub(C).toVar(),
      side = step(q.y, q.x);
    const turn = mix(mix(hit.x, hit.y, side), atan(abs(l.y), abs(l.x)).mul(BEND), corner),
      inward = mix(mix(vec2(0, s.y), vec2(s.x, 0), side), l.div(BEND), corner).negate(),
      ground = select(
        d.y.lessThan(-1e-4).and(o.y.greaterThan(sun.U.floor)) /* from under the floor it is not there */,
        sun.U.floor.sub(o.y).div(d.y.min(-1e-4)),
        float(1e4),
      ).toVar();
    return { o, d, from: max(b.x, b.y).max(0).toVar(), to: min(wall, ground).toVar(), wall, ground, turn, inward, corner, ahead: dot(d, U.ahead) };
  };
  {
    const m = new THREE.NodeMaterial();
    Object.assign(m, { depthWrite: false });
    m.vertexNode = vec4(positionGeometry.xy, 1, 1);
    /* as far off as anything can be, and drawn after her: what she covers is not painted */ const at = varying(positionGeometry.xy);
    m.fragmentNode = Fn(() => {
      const { o, d, wall, ground, turn, inward, corner } = sight(at),
        hit = o.add(d.mul(wall)).toVar(),
        up = hit.y.sub(sun.U.floor),
        sunny = mix(mix(vec3(1, 0.94, 0.82), vec3(0.25, 0.8, 2.4), sun.U.cool), sun.U.tint.mul(1.5).add(0.12), sun.U.own),
        grain = fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189))
          .sub(0.5)
          .div(200);
      // tiles: a thin dark joint and beside it, on the side of the light, a thin lit edge
      const tiles = (c, far) => {
        const s = vec2(sin(c.x.div(TILE).mul(Math.PI)), sin(c.y.div(TILE).mul(Math.PI))).toVar(),
          w = fwidth(s).max(1e-4).toVar(),
          e = abs(s).div(w),
          calm = smoothstep(0.5, 0.15, max(w.x, w.y)).mul(far);
        return vec2(smoothstep(1.4, 0.6, e.x.min(e.y)), smoothstep(1.4, 0.6, abs(abs(s).div(w).sub(2.2)).x.min(abs(abs(s).div(w).sub(2.2)).y))).mul(
          calm,
        );
      };
      // ---- the walls, all four lit alike: brightest at her height, calmly darker to the top, and down to the same tone as the edge of the floor
      const j = tiles(vec2(turn, up), float(1)),
        c = mix(mix(raw(WALL.low), raw(WALL.mid), smoothstep(0, 7, up)), raw(WALL.high), smoothstep(9, 24, up)).toVar();
      c.assign(mix(c, raw(WALL.edge), j.y.mul(0.3)));
      c.assign(mix(c, raw(WALL.line), j.x.mul(0.6)));
      const wash = dot(inward, vec2(SUN.x, SUN.z).normalize()),
        lit = c
          .pow(2.2)
          .mul(mix(vec3(0.97, 1, 1.03), vec3(1.05, 1, 0.95), wash.mul(0.5).add(0.5)))
          .add(sunny.mul(DAY).mul(sun.beam(hit)).mul(wash.max(0)).mul(5).mul(sun.U.power))
          .mul(exp(up.max(0).div(-0.35)).mul(0.22).oneMinus());
      // ---- the floor: the same tiles laid flat, the sun in broad patches with her shadow in them, and the dark right under her soles
      // in the corners the tiles of the floor go round with the wall: rings with the same middle as its bend, and joints that meet those of the wall
      const g = o.add(d.mul(ground)).toVar(),
        b = abs(g.xz).sub(FLAT).toVar(),
        round = step(0, min(b.x, b.y)).toVar(),
        rho = length(b).toVar(),
        far = mix(max(abs(g.x), abs(g.z)), rho.add(FLAT), round).toVar(),
        flatAt = mix(g.xz, vec2(mix(float(TILE / 2), atan(b.y, b.x).mul(BEND), step(TILE, rho)), rho), round).toVar(),
        k = tiles(flatAt, smoothstep(26, 12, far)),
        shade = mix(raw(GROUND.near), raw(WALL.low), smoothstep(5, HALF, far)).toVar();
      shade.assign(mix(shade, raw(WALL.edge), k.y.mul(0.26)));
      shade.assign(mix(shade, raw(GROUND.line), k.x.mul(0.6)));
      let stand = float(1);
      for (const [x, z] of FEET)
        stand = stand.mul(
          exp(
            length(g.xz.sub(vec2(x, z)).mul(vec2(1, 0.8)))
              .div(0.4)
              .pow(2)
              .negate(),
          )
            .mul(0.62)
            .mul(U.stand)
            .oneMinus(),
        );
      const day = float(0).toVar();
      If(ground.lessThanEqual(wall), () => {
        day.assign(sun.beam(g).mul(sun.clear(g, 0.011)));
      });
      const soil = shade
        .pow(2.2)
        .mul(stand)
        .add(
          sunny
            .mul(DAY * 4.5)
            .mul(k.x.mul(0.4).oneMinus())
            .mul(day)
            .mul(stand.mul(0.5).add(0.5))
            .mul(sun.U.power)
            .mul(smoothstep(HALF + 2, HALF * 0.6, far)),
        );
      const down = step(ground, wall).toVar(),
        seen = mix(lit, soil, down).toVar();
      return vec4(
        seen
          .pow(1 / 2.2)
          .add(grain)
          .max(0)
          .pow(2.2),
        1,
      );
    })();
    const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
    o.frustumCulled = false;
    o.renderOrder = 9;
    scene.add(o);
    const own = new THREE.Mesh(o.geometry, m);
    own.frustumCulled = false;
    alone.add(own);
  }

  let dust = null; // dust: a few tiny, sharp specks that drift upwards and glow up and down
  {
    const rnd = seeded(5),
      n = 630 /* 210 of them as built, more by hand */,
      plane = new THREE.PlaneGeometry(2, 2),
      g = new THREE.InstancedBufferGeometry();
    g.index = plane.index;
    g.setAttribute('position', plane.attributes.position);
    g.instanceCount = n;
    g.setAttribute('seat', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: n * 4 }, rnd)), 4));
    const s = attribute('seat', 'vec4'),
      h = s.w,
      t = uniform(0),
      own = uniform(210),
      m = new THREE.NodeMaterial();
    Object.assign(m, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const f = fract(s.xyz.add(vec3(t.mul(0.005).mul(h.sub(0.3)), t.mul(0.009).mul(h.add(0.4)), t.mul(0.004)))),
      k = abs(f.sub(0.5)).mul(2),
      p = f
        .sub(0.5)
        .mul(vec3(11, 14, 11))
        .add(vec3(0, -4.5, 0))
        .add(vec3(sin(t.mul(0.5).add(h.mul(40))), cos(t.mul(0.41).add(h.mul(70))), sin(t.mul(0.33).add(h.mul(90)))).mul(0.09));
    const size = h
        .mul(h)
        .mul(0.006)
        .add(0.0078)
        .mul(sun.U.grain)
        .mul(
          hatOf(fract(h.mul(31)))
            .mul(0.55)
            .add(1),
        ),
      glow = sin(t.mul(h.mul(1.2).add(0.5)).add(h.mul(60)))
        .mul(0.5)
        .add(0.5)
        .pow(1.5)
        .mul(smoothstep(1, 0.8, k.x))
        .mul(smoothstep(1, 0.85, k.y))
        .mul(smoothstep(1, 0.8, k.z)),
      at = cameraProjectionMatrix.mul(cameraViewMatrix).mul(U.out).mul(vec4(p, 1));
    const beam = sun.U.spark.mul(sun.beam(p).pow(1.4).mul(sun.U.power).mul(1.3).add(step(h, 0.08).mul(0.4))); // outside the shafts only a few are seen
    m.vertexNode = at.add(
      vec4(
        positionGeometry.x.mul(size).mul(cameraProjectionMatrix.element(0).element(0)),
        positionGeometry.y.mul(size).mul(cameraProjectionMatrix.element(1).element(1)),
        0,
        0,
      ),
    );
    const q = varying(positionGeometry.xy),
      song = mix(
        float(1),
        glow
          .oneMinus()
          .mul(0.5)
          .add(1)
          .mul(hatOf(fract(h.mul(31))))
          .mul(2.4)
          .add(PULSE.swell.mul(0.5))
          .add(0.1),
        PULSE.dance,
      ) /* with the song each lights up on its own strokes and goes out between */,
      rank = float(instanceIndex).sub(own),
      here = mix(
        float(1),
        smoothstep(0, 0.14, PULSE.crowd.mul(1.1).sub(rank.div(own.mul(2).max(1)))),
        step(-0.5, rank),
      ) /* with the song there are up to three times as many, and they thin out again */,
      kk = varying(vec2(glow.max(PULSE.dance.mul(0.45)).mul(song).mul(beam).min(sun.U.spark.max(1).mul(2.2)).mul(here), fract(h.mul(17))));
    m.fragmentNode = Fn(() => {
      const r = length(q),
        w = fwidth(r);
      return vec4(
        mix(vec3(0.9, 1, 0.85), vec3(1, 0.88, 0.62), kk.y)
          .mul(smoothstep(float(0.72).add(w), float(0.72).sub(w), r))
          .mul(kk.x)
          .mul(0.85),
        1,
      );
    })();
    const o = new THREE.Mesh(g, m);
    o.frustumCulled = false;
    o.renderOrder = 15;
    scene.add(o);
    dust = { g, t, own };
  }

  {
    const at = varying(positionGeometry.xy),
      m = sun.air(() => sight(at));
    m.vertexNode = vec4(positionGeometry.xy, 0.5, 1);
    const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
    o.frustumCulled = false;
    o.renderOrder = 12;
    scene.add(o);
  }

  let was = 0;
  return {
    U,
    paint(renderer, target) {
      renderer.setRenderTarget(target);
      renderer.render(alone, camera);
      renderer.setRenderTarget(null);
    },
    /* over: from her to the room, as long as she whirls round to change places with another (main.js): the room does not turn with her */ update(
      time,
      over = null,
    ) {
      t.value = time;
      dust.t.value += (time - was) * sun.U.drift.value;
      dust.own.value = Math.round(210 * sun.U.dust.value);
      dust.g.instanceCount = Math.min(630, dust.own.value * (PULSE.dance.value > 0.01 ? 3 : 1));
      sun.U.time.value += (time - was) * sun.U.pace.value;
      sun.breathe();
      was = time;
      camera.updateMatrixWorld();
      U.eye.value.copy(camera.position);
      camera.getWorldDirection(U.ahead.value);
      if (over) {
        U.eye.value.applyMatrix4(over);
        U.ahead.value.transformDirection(over);
        U.out.value.copy(over).invert();
      } else U.out.value.identity();
      U.back.value.copy(camera.matrixWorld);
      if (over) U.back.value.premultiply(over);
      U.back.value.multiply(camera.projectionMatrixInverse);
    },
  };
}
