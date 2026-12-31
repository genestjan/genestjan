// The shade her front hair throws on what lies under it.
import { smooth } from './build.js';

export const BOX = { x0: -1.7, x1: 1.7, y0: -4.3, y1: -0.9 };
// the nearest surface of some shapes, seen from the front; -Infinity where there is none
export function seen(geos, nx, ny) {
  const D = new Float32Array(nx * ny).fill(-Infinity),
    sx = nx / (BOX.x1 - BOX.x0),
    sy = ny / (BOX.y1 - BOX.y0);
  for (const g of geos) {
    const p = g.attributes.position.array,
      q = g.index.array;
    for (let t = 0; t < q.length; t += 3) {
      const [a, b, c] = [q[t] * 3, q[t + 1] * 3, q[t + 2] * 3],
        X = [a, b, c].map((i) => (p[i] - BOX.x0) * sx - 0.5),
        Y = [a, b, c].map((i) => (p[i + 1] - BOX.y0) * sy - 0.5),
        w = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]);
      if (Math.abs(w) < 1e-9) continue;
      const i0 = Math.max(0, Math.ceil(Math.min(...X))),
        i1 = Math.min(nx - 1, Math.floor(Math.max(...X))),
        j0 = Math.max(0, Math.ceil(Math.min(...Y))),
        j1 = Math.min(ny - 1, Math.floor(Math.max(...Y)));
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const u = ((i - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (j - Y[0])) / w,
            v = ((X[1] - X[0]) * (j - Y[0]) - (i - X[0]) * (Y[1] - Y[0])) / w;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const z = p[a + 2] * (1 - u - v) + p[b + 2] * u + p[c + 2] * v,
            k = j * nx + i;
          if (z > D[k]) D[k] = z;
        }
    }
  }
  return D;
}
// the outline of the hair from the front, with a soft edge: its shade on the clothes is cut out of this
export function cast(geo, data, size) {
  const D = seen([geo], size, size);
  let M = Float32Array.from(D, (z) => (z > -9 ? 1 : 0));
  for (let n = 0; n < 3; n++) {
    const O = M.slice();
    for (let j = 1; j < size - 1; j++)
      for (let i = 1; i < size - 1; i++) {
        const k = j * size + i;
        M[k] = (O[k] * 2 + O[k - 1] + O[k + 1] + O[k - size] + O[k + size]) / 6;
      }
  }
  for (let k = 0; k < M.length; k++) {
    const y = BOX.y0 + ((Math.floor(k / size) + 0.5) / size) * (BOX.y1 - BOX.y0);
    data[k] = Math.round(255 * M[k] * smooth(-1.12, -1.27, y));
  }
}
