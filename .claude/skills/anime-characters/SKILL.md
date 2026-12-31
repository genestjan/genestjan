---
name: anime-characters
description: Builds, changes and checks whole cel-shaded 3D anime characters made of real geometry in code (Three.js WebGPU + TSL), no model files, in the matte look of modern anime games - drawn eyes set into the head, layered hair and cloth that swing, ink lines, rim light, sun shafts - in a quiet studio one can turn round and zoom into. Comes with three finished ones and a selector to change between them - Clover (green, elf ears, glasses), Claude (orange, hoodie, little mascot) and Vesper (black suit, horns, red star eyes) - and a command that adds another. Use it whenever the user wants an anime girl or character in 3D ("make me an anime character", "a pink-haired girl with glasses", "add a fourth one"), wants hair, eyes, face, clothes, halo, light or movement of one changed, says one looks like a doll, a helmet, flat or wrong from the side, or works in a folder with src/girl and src/cast.js, even when the skill is not named.
---

# Anime characters

Whole figures, built as real geometry in code, painted matte with ink lines, standing in a dark studio with sunlight from behind. Three come along:

| Id | Who | Take her as an example for |
|---|---|---|
| `clover` | long straight green hair, elf ears, round glasses, ivory and teal with gold, a halo of crystals | everything; the other two are twins of her code |
| `claude` | short orange hair with long front locks, hoodie over black, a small mascot on her head, words in her eyes | short hair, loose clothes, another shape of face |
| `vesper` | black hime cut with red ends, horns, black suit and heels, a slit pupil with a star, never smiles | a grown figure, a fitted suit, another temper |

`<skill>` below is the folder this file is in. Never write into it: everything of the user lives in their project.

## First

1. No project yet? `node <skill>/scripts/new-project.mjs <folder> "<Name>"`, then in that folder `npm install` and `npm run dev`. The page is at http://localhost:5240 (`--port=` for another).
2. Read `notes/taste.md` in the project: what this user likes and has turned down. It decides more than anything below.
3. Look before you change anything: `node tools/crop.mjs vesper` puts six views into `shots/vesper.png`. Single views: `node tools/crop.mjs clover 0.2,0.02,2.4,-1 -1.57 3.14`. The numbers are yaw, pitch, how many units of height are shown (15.2 = all of her, 2.4 = the face) and which height is in the middle (-5.8 = hers, -1 = the face). 35 degrees = 0.61, 90 = 1.57, her back = 3.14.

Needs Node 22.15 or newer, and Chrome (or Edge) with WebGPU; the tools open Chrome.

## Where things are

| Change | File in `src/` | Read |
|---|---|---|
| Who is in the selector, her halo, earrings, colour in the page | `cast.js` | [new-character.md](references/new-character.md) |
| Selector, look of the page | `selector.js`, `style.css` | |
| Start, one picture, the whirl from one to the other | `main.js` | [engine.md](references/engine.md) |
| Dragging, wheel, how near one may come | `view.js` | engine.md |
| Breathing, blinking, looking, faces by themselves | `alive.js`, `girl/mood.js`, `girl/vesper/moods.js` | [face.md](references/face.md) |
| Face, jaw, nose, ears | `girl/head.js`, measures in `girl/look.js` | face.md |
| Eyes: place, lids, lashes / drawing of the iris / mouth / glasses | `girl/eyes.js` / `girl/iris.js`, `girl/face-art.js` / `girl/mouth.js` / `girl/glasses.js` | face.md |
| Hairstyle | `public/hair/<id>.json` | [hair.md](references/hair.md) |
| How a lock is built, lies and swings | `girl/hair.js`, `girl/settle.js`, `girl/cloth.js` | hair.md |
| Body and pose / measures one may turn | `girl/flesh.js` / `girl/figure.js` | engine.md |
| Clothes | `girl/clover/outfit.js`, `girl/claude/outfit.js`, `girl/vesper/outfit.js` | engine.md |
| Halos, earrings, sticker, horns | `girl/halos.js`, `girl/jewels.js`, `girl/clover/stickers.js`, `girl/vesper/horns.js` | engine.md |
| Colours, shade, ink, shine | `girl/toon.js`, `girl/paint.js` | [light.md](references/light.md) |
| Sun, shafts, rim light, room, glow | `light.js` (strengths), `girl/sun.js`, `air.js`, `bloom.js` | light.md |
| What flies round her | `leaves.js`, `fx.js` | light.md |

## The jobs

**A change.** Find the file above, read its note, change it, look at her from the front, 35, 55 and 90 degrees and from behind. Hair, a face or a body that is right from the front is often wrong from the side, and the side is where people notice.

**The user says it loosely** ("weird", "stiff", "big head"). Look at the picture for what they see and name one measurable cause before you change anything. [face.md](references/face.md) and [hair.md](references/hair.md) list what such words turned out to mean.

**A new character.** `node <skill>/scripts/new-character.mjs <id> "<Name>" --hue=330` in the project. She stands in the selector at once, as Clover in another colour. Then follow [new-character.md](references/new-character.md); colour alone is not a character.

**Only some of the three.** Take a line out of `src/cast.js`. The page starts sooner with fewer.

**Into another page or game.** `createPerson` in `src/person.js` is one character on a stage of her own; `frame` in `src/main.js` shows everything one picture needs, `src/alive.js` what keeps her alive.

## Checking

- `node tools/check.mjs` works the page like a visitor: all appear, the selector by mouse and keys, turning, coming close, the time of a picture, errors. About half a minute, writes `shots/check.png`. Run it once at the end of a change.
- `npx vite build` before you call something finished.
- A new face, hairstyle or outfit: let a fresh subagent that did not build it name what looks weakest against the user's own words, then make one more pass.

At the end of a round write into `notes/taste.md` what the user liked, disliked or corrected, one line each with the reason.
