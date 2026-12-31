// The brush on the hair: long tapered strokes, laid once at the start on a picture that repeats. Three pictures in one: red, a few broad strokes, lighter or darker; green, how far each stroke of the light reaches; blue, single lines. All flat with clean edges: soft grain looked like a photograph and was rejected.
import * as THREE from 'three/webgpu';
export const dice = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export function createPaint() {
  const S = 1024,
    layer = (ground, seed, draw) => {
      const cv = Object.assign(document.createElement('canvas'), { width: S, height: S }),
        g = cv.getContext('2d', { willReadFrequently: true }),
        r = dice(seed);
      g.fillStyle = `rgb(${ground},${ground},${ground})`;
      g.fillRect(0, 0, S, S);
      draw(g, r);
      return g.getImageData(0, 0, S, S).data;
    };
  // one stroke of a flat brush: it lands wide, leans a little, thins out and lifts off
  const stroke = (g, x, y, w, l, lean, color) => {
    g.fillStyle = color;
    for (const dx of [-S, 0, S])
      for (const dy of [-S, 0, S]) {
        const a = x + dx,
          b = y + dy;
        if (a + w + Math.abs(lean) < 0 || a - w - Math.abs(lean) > S || b + l < 0 || b > S) continue;
        g.beginPath();
        g.moveTo(a - w * 0.3, b);
        g.quadraticCurveTo(a - w * 0.62 + lean * 0.4, b + l * 0.45, a + lean, b + l);
        g.quadraticCurveTo(a + w * 0.62 + lean * 0.4, b + l * 0.4, a + w * 0.34, b + l * 0.02);
        g.closePath();
        g.fill();
      }
  };
  const tone = layer(128, 11, (g, r) => {
    for (let i = 0; i < 46; i++) {
      const v = r() < 0.5 ? 30 : 226;
      stroke(g, r() * S, r() * S, 16 + r() * r() * 60, 300 + r() * 420, (r() - 0.5) * 20, `rgb(${v},${v},${v})`);
    }
  });
  const reach = layer(118, 23, (g, r) => {
    for (let i = 0; i < 150; i++) {
      const v = Math.floor(r() * 256);
      stroke(g, r() * S, r() * S, 26 + r() * 54, 620 + r() * 380, (r() - 0.5) * 8, `rgb(${v},${v},${v})`);
    }
  });
  const fine = layer(0, 37, (g, r) => {
    for (let i = 0; i < 26; i++) stroke(g, r() * S, r() * S, 4 + r() * 4, 320 + r() * 460, (r() - 0.5) * 14, '#fff');
  });
  const out = new Uint8Array(S * S * 4);
  for (let i = 0; i < out.length; i += 4) {
    out[i] = tone[i];
    out[i + 1] = reach[i];
    out[i + 2] = fine[i];
    out[i + 3] = 255;
  }
  const t = new THREE.DataTexture(out, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
