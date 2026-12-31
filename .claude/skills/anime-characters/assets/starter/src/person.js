// Everything that belongs to one person and to nobody else: her body, hair and clothes, the light on her, her face, the small things that fly round her. main.js holds all three and shows one.
// She is built on a stage of her own, so with one switch all of her is there or gone.
import * as THREE from 'three/webgpu';
import { createAir } from './air.js';
import { createBloom } from './bloom.js';
import { createFx } from './fx.js';
import { createLeaves } from './leaves.js';
import { createArms } from './girl/arm.js';
import { REST } from './girl/cloth.js';
import { DROP, headed } from './girl/drops.js';
import { createEars } from './girl/ears.js';
import { IRIS_AT } from './girl/eyes.js';
import { createGirl } from './girl/index.js';
import { FACES, createMood } from './girl/mood.js';
import { FLOOR } from './girl/sun.js';
import { CLAUDE, WHO } from './girl/who.js';
import { createChat } from './girl/claude/chat.js';
import { STAGE } from './girl/claude/mascot.js';

export function createPerson(renderer, scene, camera, style) {
  const stage = new THREE.Object3D();
  stage.name = WHO;
  scene.add(stage);
  const girl = createGirl(stage, style),
    { U, art, cloth, figure } = girl,
    air = createAir(stage, camera, girl.sun),
    bloom = createBloom(renderer, stage, girl),
    fx = createFx(stage, camera, girl.sun),
    leaves = createLeaves(stage, camera, girl.sun),
    arms = createArms(),
    mood = createMood(girl.mouth, U, fx, arms, cloth);
  const at = (y, z) => (o) => {
      const h = U.head.value;
      return figure.crown(o.copy(headed(o.set(0, y, z), [h.x, h.y, h.z])));
    },
    chat = CLAUDE ? createChat(stage, camera, at(STAGE.at.y + 0.3, STAGE.at.z)) : null;
  // All shaders first, many at the same time: made one by one, as the first picture asks for them, they took ten seconds instead of two. Each of the three pictures of a frame has its own.
  const ready = async () => {
    const into = (target, what, eye) => {
      renderer.setRenderTarget(target);
      const done = renderer.compileAsync(what, eye, what === stage ? scene : null);
      renderer.setRenderTarget(null);
      return done;
    };
    const work = [into(null, stage, camera), into(girl.sun.map, girl.fore, girl.sun.lamp), into(girl.near, girl.fore, camera)];
    await Promise.all(work);
  };
  // The same, but thing by thing with a pause after each, for the one who is made while the other is being looked at. Things with the same material and the same kind of shape cost nothing the second time
  const calmly = async (rest) => {
    const work = [];
    let since = performance.now();
    const into = async (target, what, eye, on) => {
      const list = [];
      what.traverse((o) => {
        if (o.isMesh || o.isPoints || o.isLine) list.push(o);
      });
      for (const o of list) {
        if (performance.now() - since > 5) {
          await rest();
          since = performance.now();
        }
        const seen = [];
        for (let p = o; p; p = p.parent) {
          seen.push([p, p.visible]);
          p.visible = true;
        }
        renderer.setRenderTarget(target);
        work.push(renderer.compileAsync(o, eye, on));
        renderer.setRenderTarget(null);
        for (const [p, v] of seen) p.visible = v;
      }
    };
    await into(null, stage, camera, scene);
    await into(girl.sun.map, girl.fore, girl.sun.lamp, girl.fore);
    await into(girl.near, girl.fore, camera, girl.fore);
    await Promise.all(work);
  };
  return {
    calmly,
    chat,
    who: WHO,
    faces: FACES /* what she does by herself */,
    stage,
    girl,
    U,
    art,
    cloth,
    figure,
    air,
    bloom,
    fx,
    leaves,
    arms,
    mood,
    ears: createEars(),
    REST,
    headed,
    DROP,
    IRIS_AT,
    FLOOR,
    ready,
  };
}
