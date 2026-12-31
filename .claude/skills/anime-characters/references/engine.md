# Body, clothes, page, speed

Vite and three.js (WebGPU, TSL). Everything is made in code, there are no model files. Units: the crown lies near 1, the chin at -1, the floor at -12.5; +z is where she looks, +x is her left.

## Body and clothes

- `girl/flesh.js`: the body as one distance field in its pose. A garment is made from that same shape with an offset, so it fits by itself: change flesh first, clothes follow. The pose is baked in (`LIMB`); only one arm, both hands and the head move, by `girl/arm.js`.
- `girl/build.js`: smooth closed shapes from curves (`cord`, `sheet`, `merge`, thickness). `girl/index.js` puts the parts together and draws each once more as ink and once as nearness. A new part has to go through `add` there, or it throws no shade and gets no rim light.
- Proportions that hold, in heads: 6 to 6.4 tall (Vesper more, in heels), shoulder line 0.3 below the chin, shoulders wider than the waist, waist narrower than the hips, a hem at 52 to 55 % of the height, the knee at 72 %.
- Whatever is laid on her trunk (seam, pocket, belt) follows its middle line, `spine(y)`. Fixed numbers make the waist look crooked.
- Hands: one smooth palm, each finger a surface of its own, so every finger keeps its outline. A finger only gets thinner towards the end; joints that swell look bony.
- Stripes on a fitted jacket are counted round the body. Cut straight through it they make rings on the side of the chest.
- `girl/figure.js`: 24 dials (`DIALS`) bend the space round her after posing, so skin, clothes, hair and jewels go along and nothing new cuts into anything. Set in `cast.js` as `figure: { waist: 0.02 }`.

## Shapes are worked out beforehand

Growing the surfaces takes many seconds. `tools/bake.mjs` does it on all cores and keeps the result in `node_modules/.cache/shapes` under a stamp of the source text; the dev server and the build hand it out as `shapes.bin`. After a change in head, body or clothes it is made anew by itself (10 to 20 s). If that file is missing the page works everything out itself, slowly; `#clover-fresh` in the address forces that, to compare.

## Twins: one code, several characters

Every file of a character runs once for Clover and once more for each other one, as `file.js?claude`, `file.js?vesper` (`tools/twin.mjs`, a Vite plugin; the list is `tools/twins.mjs`). In a twin every green written as `'#rrggbb'` is turned to her colour, and `girl/who.js` says who it is. Differences stand beside the measure they change (`CLAUDE ? 1.42 : 1`), whole things in a folder of her own. `values, pulse, build, shapes, fuse` exist once for all. So a repair in the shared code repairs all of them; look at all of them after it.

## The page

- `main.js` builds all three while the graphics card is busy with the first one's shaders, shows the first, and makes the others ready while one is looking at her. Whoever is not ready has a ring round her sign in the selector; a click on her waits and then changes.
- The change: she turns 180 degrees and is swapped with her back to us; the other one comes round and stops softly, and her hair flies out because the hair feels the turn. The room is turned the other way by the same angle, so it stands still. With `prefers-reduced-motion` the change is at once.
- `view.js` separates `want` (what the hand asks for) from `now` (where the camera is). Everything that follows does so as a weight on a spring: following by a fixed share made every notch of the wheel a jolt.
- What changes with coming closer depends on the zoom alone, never on a clock, so the way out is the way in.
- `alive.js`: movements of rest are faded in and out (`alive`, 0 to 1), never switched; switched off they shift the whole picture by a hair, and that is seen.
- `window.__studio` lets tools and the console set the view (`view.want`), hold her still (`fix.hold`), step the time (`frame`) and change (`choose('vesper')`).

## Speed

- Values that many shaders share come from `girl/values.js`, never straight from `three/tsl`: else each is written again for every part of her in every picture, which cost more than the drawing.
- Parts painted alike share one shader (`shared`, `lines`, `gold`, `gem` in `toon.js`), and `fuse.js` draws them at once. Do not make a material for each part: three.js writes the text of every shader on one core.
- `compileAsync` for all pictures of a frame before the first one, or the shaders are compiled one after another at first use. It needs the real scene as its third argument. Never catch its error in silence.
- Made ready is not drawn: the first real drawing still builds something. `warm()` in `main.js` draws a new one a few parts at a time under the picture. Her hair, too, is settled once when she is made; left for her first picture it held it for 0.3 s.
- Her shadow and her glow are drawn anew 60 times a second, in turn, whatever the screen does.

## Traps

- A name missing in a shader `Fn` does not stop the page: that one part turns black and only the console tells.
- `of` and other words of WGSL cannot name an attribute; the error only shows on the graphics card.
- `toon.mode` is only right while a part is being added. Asked inside an `Fn` it answers for the last part. Ask it outside.
- What reaches a shader as a number that is not a number wipes out a whole drawing without an error. If a sign or pupil is simply gone, look for that first.
- A canvas that is resized is empty until the next picture: `resized` is only a wish, `size()` runs right before a picture.
- An untruthful measure: with `fix.blind` nothing is drawn, so do not take times with it.
