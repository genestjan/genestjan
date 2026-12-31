# Hair

## A style is data

`public/hair/<id>.json`: layers, each with locks, each lock with its measures. What a lock leaves out comes from its layer (`base`), then from `KINDS` in `girl/style.js`; `FIELDS` there names every measure and its limits. Reload the page after a change. A whole style is best written by a small script that makes the json from a few numbers.

Kinds of locks:

- `shell` lies on the round of the head (fringe, back)
- `hang` leaves the temple and falls through the air
- `drape` falls and comes to rest on shoulder and chest (`girl/settle.js`)
- `strand` is one thin strand, on the head or along another lock (`on`)
- `stray` is a thin hair that leaves the locks by the shoulder

`at` is the angle round the head: 0 front, +90 her left, 100 to 260 the back. `end` is the height of the tip. `out` below 0 pulls toward the face, `bow` rounds the way there, `fwd` brings it forward, `lift` is the height over what lies below, `depth` puts it in shade, `split`, `step`, `gap` cut the end into pieces of unequal length, `round` softens corners, `tip` and `taper` say how thin it ends, `swell` and `coil` make waves.

A layer also has `net` (which chains move it: `front` at most 24 locks, `fall` 14, `fine` 48, `back`), `under` (lies below, in shade) and `back` (follows the back of the head, `at` 100 to 260). `hang` and `drape` belong to `fall`.

## What makes hair look right

- Few large locks, each against a darker ground, with air behind. Many small tips turn to mush.
- One layer over another shows only if the lower one is in shade (`depth` 0.8), longer, and in its own place.
- Long straight locks need `bulge`; flat strips look like paper from the side. Ends must not lose their thickness.
- The fringe is not wider than the outer corners of the eyes, with a temple lock over its edge; wider it makes the face broad.
- Short hair needs waves (`swell` 0.024 to 0.062, `coil` 0.9 to 1.5) and uneven lengths, or it is a helmet with a level edge.
- A straight cut (hime) needs ends that are straight and all on one line; locks of unequal breadth and length look tangled.
- One single lock that curves in to a point looks like a tentacle.
- At the crown all locks run straight down from one point. A whorl there makes the head look turned.

## How it moves: `girl/cloth.js`

Chains of points, worked out for the whole chain at once, so it is stable however stiff. Hair is quick: weak drag of the air, real gravity, and the lag comes by itself out of the length. A strong drag looks like slow motion.

Hair falls straight until the shoulder stops it, turns over its edge and goes down the front. Drawn slantwise from ear to chest it floats: look at it from the exact side.

## Nothing may sink into anything

From the inside out: body and clothes, hair, ears, earrings and pin, hands.

1. *Place.* `shell()` and `solid()` in `cloth.js` say what hair may not enter. New clothes on chest or shoulders have to be told in `settle.js` (`wear`: how far they stand out). `cover()` says how far out the hair reaches; earrings and hands stay outside of that.
2. *Depth.* Every lock has a rank (`ranked` in `hair.js`). The shader moves only its depth nearer to the eye by it, never its picture. So where two locks run into each other the outer one covers the inner whole, with a clean end and its ink line. What lies on the hair is nearer than every lock (`EARLY` in `toon.js`).

Something new on her head needs both: a place through `cover`, and a mode in `EARLY`.

## Traps

- Kinks at neck and shoulder in a turned head: the turn has to run out over the whole length of the hair, not in the short neck.
- What the hair collides with has to move with the head, or short locks tremble.
- Loose strands begin on the skull (`lift` from 0 at the crown), or they stand off like wire.
- With ears that show (Clover), locks part round them (`PARTS` in `hair.js`). A lock whose middle lies near 105 degrees crosses the ear half way down: begin before 101 or beyond 110.
