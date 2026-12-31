// What is drawn: the iris and its lights, and on the skin the nose and the blush. All in head units, y up. Eyes and mouth themselves are shapes (eyes.js, mouth.js).
import { CLAUDE, VESPER } from './who.js';
import * as THREE from 'three/webgpu';
import { clamp, lerp } from './build.js';
import { EYE, lidMap } from './eyes.js';
import { paintIris, paintPupil, paintShine } from './iris.js';

export const FACE = { x0: -0.8, x1: 0.8, y0: -0.95, y1: 0.35 },
  IRIS = 0.2;

function canvas(w, h, box) {
  const cv = Object.assign(document.createElement('canvas'), { width: w, height: h }),
    g = cv.getContext('2d'),
    sx = w / (box.x1 - box.x0),
    sy = h / (box.y1 - box.y0);
  const home = () => g.setTransform(sx, 0, 0, -sy, -box.x0 * sx, box.y1 * sy);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return {
    cv,
    g,
    t,
    home,
    wipe: () => {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, h);
      home();
    },
  };
}
const poly = (g, pts) => {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
};

export function createFaceArt() {
  const skin = canvas(2048, 1664, FACE);

  // ---- the eye, from back to front: pupil, iris, lights on the cornea (iris.js)
  const EYES = { x0: -IRIS, x1: IRIS, y0: -IRIS, y1: IRIS },
    layer = (paint, y) => {
      const c = canvas(2048, 2048, EYES);
      c.home();
      c.g.translate(0, y);
      paint(c.g);
      c.t.needsUpdate = true;
      return c.t;
    };

  // ---- what never moves: nose, blush
  {
    const g = skin.g;
    skin.home();
    for (const s of [1, -1]) {
      g.save();
      g.translate(s * 0.43, -0.56);
      g.scale(1, 0.52);
      const r = g.createRadialGradient(0, 0, 0, 0, 0, 0.21);
      r.addColorStop(0, CLAUDE ? '#ff8a6a5c' : VESPER ? '#e880840c' : '#e8808430');
      r.addColorStop(0.5, CLAUDE ? '#ff947636' : VESPER ? '#e88a8a08' : '#e88a8a1c');
      r.addColorStop(1, '#e88a8a00');
      g.fillStyle = r;
      g.fillRect(-0.3, -0.3, 0.6, 0.6);
      g.restore();
    }
    // nose: only a small shadow under the tip
    g.fillStyle = '#cf7f76';
    g.beginPath();
    g.moveTo(-0.004, -0.478);
    g.quadraticCurveTo(0.017, -0.487, 0.021, -0.503);
    g.quadraticCurveTo(0.006, -0.512, -0.014, -0.503);
    g.quadraticCurveTo(0.004, -0.5, -0.004, -0.478);
    g.fill();
    // Vesper: a grown face has more in it than a mark under the nose: a light on its ridge and a flat shade beside it, and lips with a little colour of their own
    if (VESPER) {
      const f = (c, p, ...q) => {
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(...p);
        for (const k of q) g.quadraticCurveTo(...k);
        g.closePath();
        g.fill();
      };
      f('#d58f8a78', [0.016, -0.385], [0.034, -0.44, 0.05, -0.497], [0.036, -0.508, 0.019, -0.503], [0.024, -0.45, 0.016, -0.385]);
      f('#fffaf490', [-0.007, -0.415], [0.004, -0.44, -0.002, -0.468], [-0.013, -0.445, -0.007, -0.415]);
      f(
        '#d9586480',
        [-0.085, -0.742],
        [-0.045, -0.722, -0.014, -0.716],
        [0, -0.722, 0.014, -0.716],
        [0.045, -0.722, 0.085, -0.742],
        [0, -0.75, -0.085, -0.742],
      );
      f('#e46a7078', [-0.07, -0.75], [0, -0.752, 0.07, -0.75], [0.04, -0.792, 0, -0.794], [-0.04, -0.792, -0.07, -0.75]);
      f('#fff2ee90', [-0.03, -0.766], [-0.008, -0.761, 0.014, -0.766], [-0.008, -0.773, -0.03, -0.766]);
    }
    // a breath of colour on the lids
    for (const s of [1, -1]) {
      g.save();
      g.translate(s * (EYE.x + 0.06), EYE.y + 0.1);
      g.scale(1, 0.42);
      const r = g.createRadialGradient(0, 0, 0.05, 0, 0, 0.25);
      r.addColorStop(0, VESPER ? '#b0304a66' : '#d8707e44');
      r.addColorStop(1, '#d8707e00');
      g.fillStyle = r;
      g.fillRect(-0.3, -0.3, 0.6, 0.6);
      g.restore();
    }
    // her mark: a small mole under her left eye
    if (!CLAUDE && !VESPER) {
      g.fillStyle = '#6b3c3c';
      g.beginPath();
      g.ellipse(0.468, -0.478, 0.0095, 0.0095, 0, 0, 7);
      g.fill();
    }
    skin.t.needsUpdate = true;
  }

  return { iris: layer(paintIris, -0.02), pupil: layer(paintPupil, -0.02), shine: layer(paintShine, -0.018), skin: skin.t, lids: lidMap() };
}
