// Every measure one may want to change on her head, in one place: 1 is how she was drawn. Nothing here needs other code to be touched; the eyes, the lashes, the glasses and the shades all ask the finished shape where it is.
import { CLAUDE, VESPER } from './who.js';
export const LOOK = {
  face: 1, // how broad the face is
  cheek: 1, // how full the cheeks are
  jaw: 1, // how broad the lower half is: under 1 it runs to a point, over 1 it is square
  chin: 1, // how far the chin comes forward
  nose: 1, // how high the nose is
  lips: 1, // how full the lips are
  ear: 1, // how big the ears are
  earPoint: 0.95, // how long they run out: 0 a short round ear that stays under the hair, 1 a pointed one that comes through it
  neck: 1, // how strong the neck is
  eyeWide: 1,
  eyeHigh: 1,
  eyeApart: 1,
  eyeTilt: 0,
};
// Claude: large round friendly eyes a little closer together, full cheeks, a soft short chin, ears that stay under her hair (index.js draws none: whatever of them came through was cut by a lock). The round outline of her face itself is in head.js (W0). (Narrow eyes, a thin lower face, pale skin, pointed ears and a fang made a vampire of her.)
if (CLAUDE) Object.assign(LOOK, { cheek: 1.42, chin: 0.94, earPoint: 0.1, eyeWide: 1.02, eyeHigh: 1.17, eyeTilt: -0.012 });
// Vesper: the shape of the face is exactly Clover's (narrowed cheeks and a longer chin were turned down at once); only eyes and lips are hers
if (VESPER) Object.assign(LOOK, { cheek: 0.8, lips: 1.3, nose: 1.12, earPoint: 0.1, eyeWide: 0.99, eyeHigh: 1.13, eyeApart: 0.94, eyeTilt: 0 });
// for trying things out: #look={"jaw":1.2}
if (typeof location !== 'undefined') {
  const m = /look=([^&]+)/.exec(decodeURIComponent(location.hash));
  if (m)
    try {
      Object.assign(LOOK, JSON.parse(m[1]));
    } catch {
      /* not a set of measures */
    }
}
