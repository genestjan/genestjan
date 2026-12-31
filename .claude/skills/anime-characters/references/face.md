# Face, eyes, moods

## Shape: `girl/head.js`, `girl/look.js`

Head, ears and neck are one distance field turned into a surface. `look.js` holds the measures (`face, cheek, jaw, chin, nose, lips, ear, earPoint, neck, eyeWide, eyeHigh, eyeApart, eyeTilt`); 1 is as Clover was drawn. Eyes, lashes, glasses and shades ask the finished shape where it is, so nothing has to follow by hand. Try one in the address: `#clover-look={"jaw":1.2}`.

What makes a drawn face hold from every side (head 2 units high):

- the chin 0.28 behind the tip of the nose, the throat 0.33 behind the chin
- the jaw climbs 30 to 45 degrees from chin to ear; a flat jaw looks hard as soon as she turns
- nose tip at y -0.5, half way between eyes and mouth, small, without a bridge line
- half the width at the cheeks 0.58
- forehead, nose, lips and chin are one soft stroke in profile, and the eye sits well behind it

## Eyes: `girl/eyes.js`, `girl/iris.js`, `girl/face-art.js`

The skin has a hole. Behind it lies a hollow white, deeper still the iris (found by the shader along the line of sight), in front the lashes as a ledge. So the lids cover the iris rightly from every side, and nothing is a sticker on the skin. The iris is painted as a few flat shapes with clean edges: dark rim, rays, collar round the pupil, crescent of light below, pointed shade of the lid, a square window light. Fine fibres and soft glows look like a photograph and do not fit the rest.

- Eyes are level. Slanted upward they are angry, and with a hook at the inner corner more so.
- Vesper's narrow eyes are cut with straight strokes that meet in corners. With round lids they were ovals, and she a cartoon.
- The sign that opens in her eyes (clover, burst, star) is reckoned in the shader (`U.sign`: how far open, how far turned; when: `signs` in `alive.js`), so it is sharp at every distance.
- Claude's eyes go over to words from near by (`girl/claude/gaze.js`, the words in `reel.js`).

**A gap beside the far eye at three quarters** has three causes: the white has to come up to the lids at the outer side (`whiteGeometry`), a dark skirt has to join the lashes to the opening round the outer corner, and the pink rim of the lower lid has to end dark there. Give each piece a loud colour for one picture to see which one it is, and look at 0.45, 0.6, 0.8 and 0.95 on both sides.

## Glasses: `girl/glasses.js`, `frame` and `lens` in `girl/toon.js`

They seat themselves before the eyes. The wire mirrors a cool window light that slides as the camera turns and runs out to a point at both ends; a stretch that ends bluntly looks like coloured tape.

## Moods: `girl/mood.js`, `girl/vesper/moods.js`

A mood says what differs from calm over time; the face runs after it on springs (`SPRING`: how quick, how damped). `person.mood.play('wink')` starts one; which come by themselves is `FACES`.

- The order makes it alive: a small move the other way, then the eyes, the mouth, the head, and last what hangs on her. Straight blending looks mechanical.
- Lids that only sink look angry. For shy or sulking use `glad` too, which lowers the outer corners.
- The pictures that pop up beside her are drawn in `fx.js`.
- Vesper never smiles: `mood.js` holds the corners of her mouth down whatever a mood asks for. Her temper is in eyes, lids and head.

## What loose words turned out to mean

| Said | It was |
|---|---|
| "big head", "a head on a pole" | shoulders too narrow, neck too long, no body in the picture |
| "looks like a man" from the side | a flat jaw, or a corner under the ear |
| "swollen" beside the mouth | the round of the cheek too low (`relief` in `head.js`): its middle belongs at y -0.47 |
| "her neck is crooked" | the head leaning at rest, a collar tilted with the shoulders, muscle lines on the neck |
| "one side looks odd" | hair or shade, not the skull: compare both sides mirrored first |
| "looks flat", "like a sticker" | an iris that does not move against its lid, lashes without depth |
