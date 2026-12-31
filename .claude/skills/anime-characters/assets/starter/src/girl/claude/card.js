// The card that hangs from Claude's ears: plum enamel, above it her burst, alive as in her eyes, before a sun of ticks that turns; under it a page on which someone writes, line after line, with a cursor that blinks. Nothing on it is a picture: all of it is reckoned, so it is sharp from every distance.
import { abs, atan, float, floor, fract, fwidth, length, max, min, mix, sin, smoothstep, step, vec2, vec3 } from 'three/tsl';
import { burst } from './gaze.js';
// o: { X, Y: a place on it, 512 wide, 1126 high, from its top left corner; t, swing, lamp: how far the light falls on it, slide: how one looks at it, cone, sung, col }
export const letter = ({ X, Y, t, swing, lamp, slide, cone, sung, col }) => {
  const w = fwidth(X).mul(0.75).max(1e-3).toVar(),
    over = (x) => smoothstep(w.negate(), w, x),
    c = mix(col('#8d2740'), col('#ca4a45'), over(Y.sub(560).add(sin(X.mul(0.0123).add(0.6)).mul(26)))).toVar(),
    lay = (on, paint) => c.assign(mix(c, paint, on.clamp(0, 1))),
    box = (x, y, hx, hy, r) => {
      const e = abs(vec2(X.sub(x), Y.sub(y))).sub(vec2(hx - r, hy - r));
      return float(r)
        .sub(length(e.max(0)))
        .sub(max(e.x, e.y).min(0));
    };
  lay(over(Y.sub(842).add(sin(X.mul(0.0123).add(2.4)).mul(30))), col('#f0793f'));
  lay(over(Y.sub(1010).add(sin(X.mul(0.0123).add(4.1)).mul(22))), col('#ffb45e'));
  // the sun: rays that turn, a dark round, two rings on which a light runs, the burst
  const q = vec2(X.sub(256), float(372).sub(Y)).toVar(),
    l = length(q).toVar(),
    a = atan(q.x, q.y)
      .div(Math.PI * 2)
      .toVar(),
    run = (n, v) => smoothstep(0.55, 1, fract(a.mul(n).sub(t.mul(v)).sub(swing)));
  {
    const k = a.add(t.mul(0.018)).add(swing.mul(0.25)).mul(24),
      long = step(1, floor(k).mod(2)).mul(34).add(228).add(sung(0).mul(18)),
      x = abs(fract(k).sub(0.5))
        .div(24)
        .mul(Math.PI * 2)
        .mul(l);
    lay(over(l.sub(long).negate().div(40).clamp(0, 1).mul(9).sub(x)).mul(over(l.sub(206))), mix(col('#ffb45e'), col('#fff0c8'), run(1, 0.2)));
  }
  lay(over(float(196).sub(l)), mix(col('#e6b45e'), col('#fff4cc'), run(2, 0.16)));
  lay(over(float(187).sub(l)), col('#2b0a1b'));
  lay(over(float(2.6).sub(abs(l.sub(170)))), mix(col('#a8434c'), col('#ffc46b'), run(3, -0.24)));
  {
    const s = 1 / 2600,
      b = burst(q.add(slide.mul(7)).mul(s), { t, R: 146 * s, gone: float(0), cone, over: (x) => over(x.div(s)), col });
    lay(b.ray, b.colour);
    lay(b.core, b.heart);
  }
  // the page. Words are bars of unequal length; they appear as they are written, and when it is full it begins anew
  lay(over(box(256, 846, 184, 178, 34)), col('#8a2038'));
  lay(over(box(256, 838, 184, 178, 34)), col('#fff3e0'));
  lay(over(box(256, 838, 184, 178, 34)).mul(over(float(706).sub(Y))), col('#ffd9ae'));
  for (const [i, k] of ['#e8503f', '#f79a45', '#c0405f'].entries()) lay(over(float(9).sub(length(vec2(X.sub(110 + i * 30), Y.sub(684))))), col(k));
  {
    const row = floor(Y.sub(730).div(50)).clamp(0, 4).toVar(),
      dy = Y.sub(row.mul(50).add(755)),
      at = fract(t.div(9)).mul(6.4).toVar(),
      done = at.sub(row).clamp(0, 1).mul(312).toVar(),
      x = X.sub(100).toVar(),
      n = (k) => fract(sin(row.mul(7.13).add(k)).mul(437.5));
    let from = float(0);
    const ends = n(9).mul(60).add(250);
    for (let k = 0; k < 4; k++) {
      const long = n(k + 1)
          .mul(72)
          .add(34)
          .toVar(),
        to = min(from.add(long), ends),
        shown = min(to, done),
        half = shown.sub(from).mul(0.5).toVar(),
        e = abs(x.sub(from.add(half)))
          .sub(half.sub(9).max(0))
          .max(0),
        d = float(9)
          .min(half)
          .sub(length(vec2(e, dy)));
      lay(over(d).mul(step(2, half)), mix(mix(col('#e8603f'), col('#ff9a5a'), step(0.55, n(k + 20))), col('#6b2036'), step(0.62, n(k + 40))));
      from = to.add(16);
    }
    lay(
      over(float(5).sub(abs(x.sub(done.min(ends)).sub(14))))
        .mul(over(float(16).sub(abs(dy))))
        .mul(step(row, at))
        .mul(step(at, row.add(1)))
        .mul(step(0.35, fract(t.mul(1.7)))),
      col('#2b0a1b'),
    );
  }
  // four points of light, and the double border with lights that run against each other
  for (const [x, y, r, k] of [
    [74, 96, 30, 0],
    [438, 120, 40, 1.9],
    [440, 600, 30, 3.7],
    [70, 592, 38, 5.1],
  ]) {
    const e = abs(vec2(X.sub(x), Y.sub(y)).add(slide.mul(-6))),
      beat = sin(t.mul(1.5).add(k))
        .mul(0.3)
        .add(0.7)
        .max(sung(Math.round(k)));
    lay(over(beat.mul(r).sqrt().sub(e.x.max(1e-3).sqrt()).sub(e.y.max(1e-3).sqrt()).mul(3)), col('#fff4d8'));
  }
  {
    const p = vec2(X.sub(256), Y.sub(563)),
      g = atan(p.x, p.y.mul(0.46)).div(Math.PI * 2),
      edge = (hx, hy, cut) => {
        const e = abs(p);
        return max(
          max(e.x.sub(hx), e.y.sub(hy)),
          e.x
            .add(e.y)
            .sub(hx + hy - cut)
            .mul(0.7071),
        );
      },
      light = (n, v) => smoothstep(0.86, 0.95, fract(g.mul(n).add(t.mul(v)).add(swing))),
      metal = mix(col('#b9762f'), col('#e6b45e'), lamp);
    lay(over(float(5).sub(abs(edge(222, 529, 62)))), mix(metal, col('#fff4cc'), light(2, 0.1)));
    lay(over(float(2.2).sub(abs(edge(205, 512, 56)))), mix(metal, col('#fff4cc'), light(3, -0.17)));
  }
  return mix(c.mul(vec3(0.72, 0.68, 0.82)), c, lamp);
};
