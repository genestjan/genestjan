# Colour, light, lines, air

## `light.js`

The strengths of everything below, in one place, the same for all three. Start there.

## Paint: `girl/toon.js`

`material(net, fn, opt)` gives a colour; `opt.sun` says how the light from behind meets it (`sheer` how much passes through, `through` the colour it takes, `k` strength; `false` for eyes and glass), `opt.glow` how much of it glows. Ink is a second hull turned inside out, in a dark shade of the part's own colour, and line width follows the size of the picture.

- Matte: two or three flat steps with a clean edge. Shade changes the colour, it does not turn grey.
- Hair colours stand in `HAIR` at the top. For another colour shift all of them together, not one by one.
- What shines is the table `GLEAM`: for every stuff the way its light lies, how far it slides with the eye, how wide it is. `stuff(net, fn, { shine: 'silk' | 'satin' | 'leather' | 'nylon' | false })`; gold thread is found by its colour.
- `behindHair` lets each lock throw its true outline on what is behind it. `softShade` is the shade on cloth and neck. Both read `near`, a picture of nearness drawn first.
- A fine line painted through values at the corners of the mesh comes out in steps. Work it out for the pixel from the position.
- A colour chosen by the nearest bone has torn edges. Cut a piece of its own instead.
- Sheer stockings: skin shines through in two clean steps where one looks straight on, dark at the edge.

## The sun: `girl/sun.js`

One fixed direction in the room, behind her and high up, never in the picture: going round her one walks round the light too. Nothing is painted along an outline.

- An edge is lit where the way to the sun is really free on the screen, more the flatter one looks. A rim by angle alone also glows where hair lies on a shoulder.
- Hair, cloth and skin let light through by how thick they are.
- `SHAFTS` are the patches of sun on her, `SHEAF` the few broad shafts one sees in the air. They are round tubes that fall slantwise at about 45 degrees; endless planes looked good from one side only.
- The wall between the shafts stays nearly black, or they wash everything grey.
- Warm sunlight on nearly black cloth turns olive and lies there as shards; `lamp` makes it ember where the stuff is dark.

## The room, the glow, what flies

- `air.js`: a square room with round corners and large tiles, worked out for every pixel, a floor she stands on, dust in the light.
- `bloom.js`: she is drawn once more at a third of the size with only gold, stones, eyes and halo lit. Keep it low (`GLOW` 0.04): more lays a haze over her, and gold loses its engraving.
- `leaves.js`: clovers for Clover, bursts for Claude, stars for Vesper, real shapes on springs. A ring of them opens round her head together with the sign in her eyes. Small shapes have to be known at once by their outline: flat and plain, not cupped.
- `girl/pulse.js`: many small things are ready to move with music. Nothing drives them here; set the values in every picture to let her hear something.

## The three palettes

| | hair | clothes | accent | light in the air |
|---|---|---|---|---|
| Clover | deep green, pale tips | ivory, teal | gold | green |
| Claude | orange | black, white, orange | gold | amber |
| Vesper | blue black, red ends | black, white shirt, red | gold | red |

Three colours and one metal each, the metal the same for all: that is what holds them together as one cast.
