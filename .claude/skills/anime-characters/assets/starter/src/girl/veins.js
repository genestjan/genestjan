// The veins of her ears, drawn once by the computer as a tree: a trunk comes in at the root, throws off branches to both sides, these throw off smaller ones, and near the edge there is only a fine net. A few lines worked out in the shader stayed scratches; veins are known by how they fork.
// red: the vessels, thinner with every fork; green: the soft red round them, as light that has gone through skin is never sharp; blue: how far the blood has come from the root, for what flows in them (toon.js). Across: root to point; up: over the middle line of the ear
import * as THREE from 'three/webgpu';
import { seeded } from './build.js';
export const HIGH = 0.4; // so much of her height the picture covers
export function veins() {
  const W = 1024,
    H = 512,
    cv = Object.assign(document.createElement('canvas'), { width: W, height: H }),
    g = cv.getContext('2d'),
    rnd = seeded(77),
    lines = [];
  const at = (x, y) => [x * W, (0.5 - y / HIGH) * H];
  // one vessel: short steps that wander a little; on its way it forks. a: its direction, wide in points, left: how many forks may still come
  const grow = (x, y, a, long, wide, left, from = 0) => {
    const n = Math.max(5, Math.round(long / 0.012)),
      pts = [[x, y]];
    let turn = (rnd() - 0.5) * 0.9,
      next = 0.16 + rnd() * 0.2,
      side = rnd() < 0.5 ? 1 : -1;
    for (let i = 1; i <= n; i++) {
      turn += (rnd() - 0.5) * 0.9;
      turn *= 0.86;
      a += turn * 0.13;
      x += Math.cos(a) * (long / n);
      y += Math.sin(a) * (long / n) * 0.42;
      pts.push([x, y]);
      const u = i / n;
      if (left > 0 && u > next && u < 0.93) {
        next = u + 0.13 + rnd() * 0.16;
        grow(
          x,
          y,
          a + side * (0.42 + rnd() * 0.42),
          long * (0.62 - 0.26 * u) * (0.75 + rnd() * 0.4),
          wide * (1 - 0.45 * u) * 0.62,
          left - 1,
          from + u * long,
        );
        side *= rnd() < 0.8 ? -1 : 1;
      }
    }
    lines.push({ pts, wide, from, long });
  };
  grow(0.2, -0.018, 0.05, 0.78, 10, 4);
  grow(0.2, 0.03, 0.3, 0.42, 6.5, 3);
  grow(0.2, -0.05, -0.45, 0.36, 6.5, 3);
  const draw = (k, add, tone) => {
    g.strokeStyle = tone;
    g.lineCap = 'round';
    for (const { pts, wide } of lines)
      for (let i = 1; i < pts.length; i++) {
        const u = i / pts.length;
        g.lineWidth = Math.max(0.7, wide * (1 - 0.72 * u) * k + add);
        g.beginPath();
        g.moveTo(...at(...pts[i - 1]));
        g.lineTo(...at(...pts[i]));
        g.stroke();
      }
  };
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter';
  g.filter = 'blur(9px)';
  draw(2.2, 5, '#0a0');
  g.filter = 'blur(0.7px)';
  g.globalCompositeOperation = 'lighten';
  draw(1, 0, '#f00');
  g.filter = 'none';
  g.globalCompositeOperation = 'lighten';
  g.lineCap = 'round';
  for (const { pts, wide, from, long } of [...lines].sort((a, b) => a.from - b.from))
    for (let i = 1; i < pts.length; i++) {
      const u = i / pts.length;
      g.strokeStyle = `rgb(0,0,${Math.round(Math.min(1, (from + u * long) / 1.2) * 255)})`;
      g.lineWidth = wide * (1 - 0.72 * u) * 2.4 + 22;
      g.beginPath();
      g.moveTo(...at(...pts[i - 1]));
      g.lineTo(...at(...pts[i]));
      g.stroke();
    }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 8;
  return t;
}
