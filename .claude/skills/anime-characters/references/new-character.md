# A new character

1. In the project: `node <skill>/scripts/new-character.mjs <id> "<Name>" --hue=330`. It adds her to `tools/twins.mjs` and `src/cast.js` and gives her a hair file. Start the dev server again. She is Clover in another colour, and already runs.
2. Write down who she is in three lines before you build: one idea for the outline, three colours, the one thing people remember. Vesper: a slim black column with horns; black, white, red; she looks down on you and never smiles. Collect pictures for measures, never to copy one character.
3. In this order, looking after each from the front, 35, 55, 90 degrees and behind:
   1. **Hair**: rewrite `public/hair/<id>.json` ([hair.md](hair.md)). Long hair, short hair, a straight cut: this makes the outline.
   2. **Face**: her own line in `girl/look.js`, `if (WHO === '<id>') Object.assign(LOOK, { ... })`. Curves of the eyes in `girl/eyes.js`, of the mouth in `girl/mouth.js`.
   3. **Eyes**: a drawing of her own in `girl/iris.js`; then set `iris: true` in `tools/twins.mjs`, or its colours are turned like Clover's.
   4. **Body**: `figure` in `src/cast.js` for small changes, `girl/flesh.js` for another build.
   5. **Clothes**: `girl/<id>/outfit.js` that gives `createOutfit(toon, cloth)`, taken from the nearest of the three, and a line in `girl/index.js` where `worn` is made. In her own folder every colour is meant as it stands. Whoever has none wears Clover's.
   6. **Halo, earrings, sticker**: `src/cast.js`. Halos: garland, sun, moon, four, fine, disc, shards, orbit, star, mascot. Earrings: chain, card.
   7. **Small signs**: her pupil and the sign in her eyes (`toon.js`, where `CLAUDE` and `VESPER` are asked), what flies round her (`leaves.js`, `fx.js`), her emblem in `cast.js`.
   8. **Temper**: which moods she has (`girl/mood.js`; `girl/vesper/moods.js` shows a set of her own).
4. Then look for what is left of Clover, or she is Clover in a wig: glasses and hair pin (`girl/index.js`), mole and freckles (`girl/face-art.js`), leaves in the clothes, clovers in the air.
5. As a black shape she has to be told apart from the others. If not, go back to hair and clothes.
6. Let a fresh subagent that did not build her name the weakest points against the user's words. One more pass, then show her.

Ears: `tucked: true` in `tools/twins.mjs` puts them under the hair, for short or full hair.

`WHO === '<id>'` works in every file of a character: `import { WHO } from './who.js'`.

A man has not been tried. Expect jaw and chin up, eyes lower and narrower, a stronger neck, wider shoulders in `flesh.js`, and new clothes.
