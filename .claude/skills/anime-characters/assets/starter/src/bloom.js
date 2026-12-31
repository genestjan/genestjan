// What is bright on her gives off a soft glow: gold, stones, clovers, the halo, the glitter of single hairs, the light in her eyes. Skin and cloth hardly at all, and the room and her words never.
// She is drawn once more, small, with everything black that does not glow (toon.js, U.bloom), so what lies in front still hides what glows behind it. That picture is made softer in five steps, each half as large, and laid over the great one as light.
import * as THREE from 'three/webgpu';
import { Fn, positionGeometry, screenUV, texture, vec2, vec4 } from 'three/tsl';
import { uniform } from './girl/values.js';

const STEPS = 5,
  target = (depth = false) =>
    new THREE.RenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }),
  quad = (fn) => {
    const m = new THREE.NodeMaterial();
    m.fragmentNode = Fn(fn)();
    m.depthTest = m.depthWrite = false;
    return new THREE.QuadMesh(m);
  };
// Five times half as large and softer, then together again. far: how much of each wider ring stays, so how far the light reaches
// A broken point (not a number, or endless) is thrown out at the first step: the steps would spread one to a black patch as large as the screen
function softer(renderer, first) {
  const down = Array.from({ length: STEPS }, () => target()),
    up = Array.from({ length: STEPS - 1 }, () => target()),
    far = uniform(0.92);
  // smaller: thirteen looks, so that a thin bright line does not flicker; larger again: nine
  const smaller = (src) => {
    const px = uniform(new THREE.Vector2()),
      q = quad(() => {
        const at = (x, y) => texture(src.texture, screenUV.add(vec2(x, y).mul(px)));
        const sum = at(0, 0)
          .mul(0.125)
          .add(at(-1, -1).add(at(1, -1)).add(at(-1, 1)).add(at(1, 1)).mul(0.125))
          .add(at(-2, 0).add(at(2, 0)).add(at(0, -2)).add(at(0, 2)).mul(0.0625))
          .add(at(-2, -2).add(at(2, -2)).add(at(-2, 2)).add(at(2, 2)).mul(0.03125));
        return src === first ? sum.max(0).min(24) : sum;
      });
    return { q, px, src };
  };
  const larger = (src, own) => {
    const px = uniform(new THREE.Vector2()),
      q = quad(() => {
        const at = (x, y) => texture(src.texture, screenUV.add(vec2(x, y).mul(px)));
        return texture(own.texture, screenUV).add(
          at(0, 0)
            .mul(4)
            .add(at(1, 0).add(at(-1, 0)).add(at(0, 1)).add(at(0, -1)).mul(2))
            .add(at(1, 1).add(at(-1, 1)).add(at(1, -1)).add(at(-1, -1)))
            .div(16)
            .mul(far),
        );
      });
    return { q, px, src };
  };
  const fall = down.map((t, i) => smaller(i ? down[i - 1] : first)),
    rise = up.map((t, i) => larger(i === STEPS - 2 ? down[STEPS - 1] : up[i + 1], down[i]));
  return {
    far,
    texture: up[0].texture,
    last: down[STEPS - 1],
    fit(W, H) {
      let w = Math.ceil(W / 3),
        h = Math.ceil(H / 3);
      first.setSize(w, h);
      down.forEach((t, i) => {
        w = Math.max(2, Math.ceil(w / 2));
        h = Math.max(2, Math.ceil(h / 2));
        t.setSize(w, h);
        up[i]?.setSize(w, h);
      });
      for (const s of [...fall, ...rise]) s.px.value.set(1 / s.src.width, 1 / s.src.height);
    },
    run() {
      fall.forEach((s, i) => {
        renderer.setRenderTarget(down[i]);
        s.q.render(renderer);
      });
      for (let i = STEPS - 2; i >= 0; i--) {
        renderer.setRenderTarget(up[i]);
        rise[i].q.render(renderer);
      }
    },
  };
}
export function createBloom(renderer, scene, girl) {
  const first = target(true),
    soft = softer(renderer, first),
    power = uniform(1);
  const m = new THREE.NodeMaterial();
  Object.assign(m, { transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
  m.vertexNode = vec4(positionGeometry.xy, 0.5, 1);
  m.fragmentNode = Fn(() => vec4(texture(soft.texture, screenUV).rgb.mul(power), 1))();
  const over = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
  over.frustumCulled = false;
  over.renderOrder = 20;
  over.visible = false;
  scene.add(over);
  let on = false,
    lines = null,
    many = 0,
    now = 0,
    strength = 1,
    swell = 1,
    ready = false,
    W = 0,
    H = 0;
  const black = new THREE.Color(0, 0, 0);
  const fit = () => {
    const b = renderer.getDrawingBufferSize(new THREE.Vector2());
    if (b.x === W && b.y === H) return;
    W = b.x;
    H = b.y;
    soft.fit(W, H);
  };
  return {
    last: soft.last /* the smallest of them: a broken point anywhere in the picture breaks this one */,
    get on() {
      return on;
    },
    set on(v) {
      on = v;
    },
    get strength() {
      return strength;
    },
    set strength(v) {
      strength = v;
    },
    set swell(v) {
      swell = v;
    } /* the light breathes with the song, at once and not after the slow way it is switched on */,
    get level() {
      return on ? strength : 0;
    },
    far: soft.far,
    mesh: over,
    // its shaders are made after she is there, so it does not make the start longer
    async prepare(camera, rest = null) {
      fit();
      renderer.initRenderTarget(first);
      const was = renderer.getRenderTarget();
      renderer.setRenderTarget(first);
      const work = renderer.compileAsync(
        girl.root,
        camera,
        girl.only,
      ); /* the scene it is drawn in later; a group in its place fails, and then everything is compiled at the first glow: 12 seconds of standstill */
      renderer.setRenderTarget(was);
      await work.catch((e) => console.error('glow not made ready:', e?.stack ?? e));
      if (rest) {
        // and once really drawn, a few parts at a time: the first drawing of all of them at once held the picture for four frames when the two changed places
        const parts = [];
        girl.root.traverse((o) => {
          if (o.isMesh && o.visible) parts.push(o);
        });
        const some = async (list) => {
          const parent = girl.root.parent,
            old = renderer.getRenderTarget();
          for (const o of parts) o.visible = list.includes(o);
          girl.U.bloom.value = 1;
          girl.only.add(girl.root);
          renderer.setRenderTarget(first);
          renderer.render(girl.only, camera);
          parent.add(girl.root);
          girl.U.bloom.value = 0;
          for (const o of parts) o.visible = true;
          renderer.setRenderTarget(old);
          await rest();
        };
        for (let i = 0; i < parts.length; i += 6) await some(parts.slice(i, i + 6));
        {
          const old = renderer.getRenderTarget();
          soft.run();
          renderer.setRenderTarget(old);
          await rest();
        }
      }
      ready = true;
    },
    draw(camera, dt, k = 1, skip = false) {
      const goal = on && ready ? strength * k : 0;
      now = dt ? now + (goal - now) * (1 - Math.exp(-5 * dt)) : goal;
      const fresh = !over.visible;
      over.visible = now > 0.004;
      if (!over.visible) return;
      fit();
      power.value = now * 0.85 * swell;
      if (skip && !fresh) return;
      /* a glow is soft: 60 times a second is enough, in turn with her shadow */ if (many !== girl.root.children.length) {
        many = girl.root.children.length;
        lines = girl.root.children.filter((m) => m.userData.inked);
      }
      const seen = lines.filter((m) => m.visible);
      for (const m of seen) m.visible = false; // a line glows nowhere
      const parent = girl.root.parent,
        U = girl.U;
      U.bloom.value = 1;
      const colour = renderer.getClearColor(new THREE.Color()),
        alpha = renderer.getClearAlpha();
      renderer.setClearColor(black, 1);
      girl.only.add(girl.root);
      renderer.setRenderTarget(first);
      renderer.render(girl.only, camera);
      parent.add(girl.root);
      U.bloom.value = 0;
      for (const m of seen) m.visible = true;
      soft.run();
      renderer.setRenderTarget(null);
      renderer.setClearColor(colour, alpha);
    },
  };
}
