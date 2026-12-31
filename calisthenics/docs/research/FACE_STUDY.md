# How the faces in the reference clip are drawn, and what we do with it

Studied frame by frame from a clip Jan supplied (24 frames a second, about 13,680 frames, about 40 shots with a human face). The clip and its frames are not in this repository or in the app. We learned proportions, timing and how few lines are used. We did not trace a face, and we do not copy that hero's parting, forehead gap, crown loop or scar.

Measurements were read off a grid laid over still frames, so treat them as close, not exact. `E` is the distance from the middle of the eyes to the chin.

## Shape

| Part | In the clip | Ours |
| --- | --- | --- |
| Tip of the nose, below the eyes | .36 to .46 E | .41 E |
| Mouth, below the eyes | .58 to .66 E | .66 E |
| Half width of the face at the eyes | .58 E | set by the player's sliders |
| Half width at .50 / .67 / .84 / .98 E | .49 / .40 / .21 / .07 E | `JAW` in `src/world/body.ts` caps it, a little fuller |
| Width of one eye | .28 to .30 of the face | same range |
| Open height of an eye | .25 to .40 of its width | same range, taller for a softer look |

The jaw is close to two straight lines meeting at a small chin. Our first face was 15 to 20 per cent too wide there, and its eyes were about twice as tall.

## Lines

- **Eyes:** a thick, nearly straight upper lid, a thin crease above it, almost no lower line. The iris is darker at the top and has one small highlight.
- **Brows:** thin, tapered, close to the lid, drawn over the hair. A frown is two short strokes between them.
- **Nose:** one or two thin strokes, or a flat shade. No nostrils.
- **Mouth:** closed, it is one thin line with a small tick below. Effort shows teeth on one side only.
- **Hair:** nearly flat and dark, with groups of two to four short shine strokes. Thin strands cross the brow.
- **Shadow:** flat brown on skin, solid black under the chin.

## Feelings

| Feeling | What changes |
| --- | --- |
| Calm | level brows, half-lowered lids, straight mouth |
| Focus | brows down and in, narrower eyes, the mouth stays shut |
| Effort | teeth on one side, a line beside the nose, strain under the eyes |
| Shout | rare; mouth tall, hard shade across half the face |
| Shock | small iris in a wide white eye, small open mouth |
| Fear | shock, plus gums, both rows of teeth, sweat and hard shade |
| Smirk | one corner up, the top of the face in shadow |
| Power | the iris glows pale blue |

## Timing

- **Talking:** a new mouth drawing every 3 frames (125 ms), using three shapes: shut, half open, open. In the two talking shots measured, the eyes and brows stayed still.
- **Changing feeling:** two in-between drawings, then the goal. 3 frames each, 2 in fights.
- **Glance:** a long hold (58 frames in the shot measured), then 6 or 7 drawings of 2 frames.
- **Eyes shutting or opening:** one or two in-between drawings.

## Where we differ on purpose

- No fast flashing. The clip flashes quickly in places, and that can trigger seizures.
- Faces follow the player's own sliders, so skin, eyes, hair and frame can be far from the reference.
- Faces under 110 pixels tall are drawn with fewer, heavier lines, because a phone shows them small.

## Where it lives

`src/world/visage.ts` draws the face, `src/world/hero.ts` times it, `src/world/ink.ts` shades skin and hair, `src/world/body.ts` shapes the jaw, and `art/avatar/pack.py` cuts the hair.
