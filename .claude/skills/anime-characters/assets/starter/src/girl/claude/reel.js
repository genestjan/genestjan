// What Claude's eyes are busy with: the words Claude Code shows while it works roll through her iris, three a second, like a drum that is turned on row by row.
// All of them stand in one picture, each in a cell of its own, so nothing is drawn anew while they turn. Only its red is kept: that is an eighth of the memory.
import * as THREE from 'three/webgpu';
import { asin, cos, float, floor, fract, log2, mix, sin, smoothstep, step, texture, vec2 } from 'three/tsl';
export const WORDS =
  'Osmosing Marinating Transfiguring Mulling Roosting Determining Scampering Contemplating Tinkering Calculating Envisioning Caramelizing Crunching Herding Actualizing Newspapering Undulating Whatchamacalliting Spelunking Metamorphosing Booping Gesticulating Polishing Precipitating Kerfuffling Burrowing Nucleating Brewing Transmogrifying Prestidigitating Wandering Accomplishing Vibing Enchanting Boondoggling Whisking Gallivanting Hyperspacing Hatching Multi-clauding Clauding Cerebrating Boogieing Pondering Flambéing Considering Doing Topsy-turvying Swooping Fermenting Zesting Incubating Cultivating Meandering Perambulating Philosophizing Cascading Concocting Hullaballooing Deciphering Dilly-dallying Perusing Slithering Pouncing Galloping Symbioting Generating Ebbing Garnishing Shimmying Fiddle-faddling Reticulating Honking Frosting Tempering Inferring Sprouting Smooshing Doodling Whirring Synthesizing Drizzling Ideating Noodling Thundering Cooking Discombobulating Effecting Bloviating Puzzling Waddling Sock-hopping Quantumizing Proofing Seasoning Composing Catapulting Wrangling Leavening Baking Architecting Mustering Befuddling Stewing Churning Embellishing Ruminating Gitifying Puttering Scurrying Orbiting Whirlpooling Transmuting Lollygagging Fluttering Frolicking Infusing Shenaniganing Razzmatazzing Nebulizing Spinning Flibbertigibbeting Blanching Schlepping Misting Bunning Sketching Manifesting Beaming Imagining Sublimating Julienning Onioning Jitterbugging Pollinating Crafting Twisting Levitating Unfurling Harmonizing Improvising Tomfoolering Crystallizing Pontificating Wibbling Bootstrapping Cogitating Sautéing Grooving Orchestrating Percolating Gusting Ionizing Actioning Kneading Flummoxing Unraveling Razzle-dazzling Zigzagging Forming Recombobulating Germinating Swirling Channeling Forging Combobulating Skedaddling Warping Finagling Elucidating Billowing Deliberating Simmering Moseying Moonwalking Choreographing'.split(
    ' ',
  );
const COLS = 6,
  ROWS = 30,
  W = 640,
  H = 96,
  N = WORDS.length,
  HIGH = 0.232,
  WIDE = (HIGH * W) / H;
let sheet = null;
function drawn() {
  if (typeof document === 'undefined') return new THREE.DataTexture(new Uint8Array(4), 1, 1); // only her shapes are wanted (tools/bake.mjs)
  const cv = Object.assign(document.createElement('canvas'), { width: COLS * W, height: ROWS * H }),
    g = cv.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  WORDS.forEach((w, i) => {
    const t = `${w}\u2026`;
    g.font = `600 ${Math.min(82, 470 / (t.length * 0.55))}px "Cascadia Code", Consolas, monospace`;
    g.fillText(t, ((i % COLS) + 0.5) * W, (Math.floor(i / COLS) + 0.52) * H);
  });
  const d = g.getImageData(0, 0, cv.width, cv.height).data,
    red = new Uint8Array(cv.width * cv.height);
  for (let i = 0; i < red.length; i++) red[i] = d[i * 4 + 3];
  const t = new THREE.DataTexture(red, cv.width, cv.height, THREE.RedFormat, THREE.UnsignedByteType);
  Object.assign(t, {
    colorSpace: THREE.NoColorSpace,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    anisotropy: 4,
    needsUpdate: true,
  });
  return t;
}
// One word at a time has the stage: as it reaches the middle it springs out toward one, larger than the others, which make room and grow dim, and a gleam runs through it once; then it steps back and the next one comes.
// q: a place in the iris, 1 at its rim; one: how much of q one point of the screen is. Back come the letters of the others (letter, row) and those of the one in front: hero, its shade behind it (halo), where one is in it from left to right (along, -1 to 1), how far it has come out (out), and how far the gleam has run (gleam, 0 to 1)
const ZOOM = 0.27;
// T: which word stands in front, and behind the point how far it is with its act (gaze.js, toBeat); hit: how hard the drum struck
export const MANY = N;
export function reel(q, one, T, hit) {
  sheet ||= drawn();
  const h = fract(T).toVar(),
    go = h.div(0.46).min(1),
    s = floor(T)
      .add(go.mul(go).mul(go.mul(-2).add(3)))
      .toVar(),
    per = one
      .mul(W / WIDE)
      .max(1e-3)
      .toVar(),
    soft = per.mul(0.5).clamp(0.08, 0.5);
  const cell = (row, x, f) => {
    const i = row.mod(N).mul(73).add(17).mod(N).toVar();
    return vec2(i.mod(COLS).add(x.clamp(0.01, 0.99)).div(COLS), floor(i.add(0.5).div(COLS)).add(f.clamp(0.02, 0.98)).div(ROWS));
  };
  // whoever leaves draws back at once, and whoever comes springs out, a little too far, and settles
  const coming = step(0.16, h).toVar(),
    u = h.sub(0.16).max(0).toVar(),
    out = mix(
      smoothstep(0.16, 0, h),
      u
        .mul(-9)
        .exp()
        .mul(cos(u.mul(13)))
        .oneMinus(),
      coming,
    ).toVar(),
    hero = floor(T).add(coming).toVar(),
    d = s.sub(hero).toVar(),
    big = out.mul(hit.mul(ZOOM)).add(1).toVar();
  const drum0 = asin(q.y.div(0.88).clamp(-0.98, 0.98)).mul(0.88).div(HIGH),
    rel = drum0.sub(d),
    drum = drum0.sub(rel.div(0.62).clamp(-1, 1).mul(out.max(0)).mul(0.2)).toVar(),
    v = s.sub(drum).add(0.5).toVar(),
    n = floor(v).toVar(),
    x = q.x.div(WIDE).add(0.5).toVar(),
    inside = (x) => step(0, x).mul(step(x, 1)),
    sharp = (a) => smoothstep(float(0.5).sub(soft), soft.add(0.5), a);
  const letter = sharp(texture(sheet, cell(n, x, fract(v))).level(log2(per).max(0)).r)
    .mul(inside(x))
    .mul(step(0.5, n.sub(hero).abs()))
    .toVar();
  const yc = sin(d.mul(HIGH / 0.88)).mul(0.88),
    x1 = q.x.div(big.mul(WIDE)).add(0.5).toVar(),
    f1 = float(0.5)
      .sub(q.y.sub(yc).div(big.mul(HIGH)))
      .toVar(),
    at = cell(hero, x1, f1),
    on = inside(x1).mul(inside(f1)).toVar(),
    level = log2(per.div(big)).max(0);
  return {
    letter,
    mid: smoothstep(1.05, 0.35, drum.abs()).toVar(),
    row: drum,
    hero: sharp(texture(sheet, at).level(level).r).mul(on).toVar(),
    halo: smoothstep(0.02, 0.3, texture(sheet, at.sub(vec2(0, 0.035 / ROWS))).level(level.max(2.6)).r)
      .mul(on)
      .mul(out.clamp(0, 1))
      .toVar(),
    along: x1.sub(0.5).mul(2).toVar(),
    out,
    gleam: h.sub(0.3).div(0.62).clamp(0, 1).mul(coming).toVar(),
  };
}
