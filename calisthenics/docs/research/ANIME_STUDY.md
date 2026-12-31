# Anime and fighting study: what was looked at, and what we took

31 December 2026. The rules that came out of this are in the skill `.claude/skills/anime-fight-animation`. This page says where they come from and how far they can be trusted.

## In short

- **Body movement** comes from recordings of a real martial artist, not from reading. 23 moves measured and looked at.
- **Style, timing and hands** come from one professional fight (see FIGHT_STUDY.md), looked at drawing by drawing, plus lesson drawings.
- **The three classic series and Virtua Fighter** could mostly be read about, not watched. That is not the same as having studied their fights, and this page does not pretend it is.

## What was really seen

| Source | Seen | Not seen |
| --- | --- | --- |
| A trained martial artist, motion recording (ACCAD) | jab, cross, hooks, uppercuts, body shots, slips, ducks, blocks, front, side, back and round kicks | fingers, being hit, low round kick |
| The fight clip the owner supplied | six exchanges and one punch drawing by drawing, 12 close-ups of hands, the rest at two pictures a second | full kicks, seen clearly from start to end |
| Dragon Ball Z | 19 production key drawings of one exchange, 1 power release, interviews with its animators | a neutral guard, a block, any moving footage |
| Yu Yu Hakusho | 4 frames of one scene, one interview, analyses | a single punch, kick or guard |
| Hunter x Hunter | no picture at all; two reviews | the fights |
| Virtua Fighter anime | no picture; one long review, the credits | the fights and training scenes |
| Drawing lessons | fists, hands, punch, kick, dodge and hit drawings from three teaching sites | wrapped hands, blade hand |
| Real martial arts | reference pages, stance and technique photos | live footage |

YouTube asks this machine to sign in to prove it is not a robot, so no video could be watched. It was not worked around. On 31 December the owner sent four links: Virtua Fighter episodes 1 to 12, Goku vs Jiren, Yusuke vs Toguro, and a Hunter x Hunter fight compilation. Their pages opened, the videos did not play. **These four are the first thing to study if a copy reaches this machine.**

## What each one gave us

**Dragon Ball Z** (kanzenshuu.com)
- Its animator Tadayoshi Yamamuro: movements drawn "just like it is in martial arts ... wouldn't really look right". Martial arts gave him the stances. That is why we have a TEACH and a FIGHT mode.
- One real exchange, in key drawings: rush, punch goes through an afterimage, he appears on the other side, elbow to the face, a high kick ducked, body blow, knee, launch. No block anywhere. The camera jumps from wide to very close inside one exchange.
- A face hit: head tips away, one eye shut and one wide, small open mouth, cheek dented. A belly hit: fold at the waist, limbs loose.

**Yu Yu Hakusho** (sakugabooru blog, animetudes, fullfrontal)
- One famous fight holds drawings three or four frames, then jumps straight to one.
- It drops speed lines and repeated flashes for strong light and flat black.
- Shinsaku Kozuma: "some sense of realism with maybe one third of lies". Take away effects that hide the movement.

**Hunter x Hunter** (sakugadaichi, wavemotioncannon)
- Heavy strikes sold with rubble and smoke by one effects animator, Yoshihiro Kanno. He also worked on Solo Leveling, where one commentator calls his timing "forceful".
- Nothing found on its stances, hands or martial arts.

**Virtua Fighter** (hardcoregaming101.net, Wikipedia)
- The reviewer calls the choreography good and the animation uneven, with still pictures sliding over speed stripes.
- On a strong move the picture freezes, the move's name appears and a commentator explains it. That is a teaching idea worth having: see the skill.
- Its fighters use real styles: Bajiquan, Mizongyi, Jeet Kune Do, savate, drunken boxing, praying mantis, pankration, wrestling. The arts are free for anyone to use. The names, characters and move names are not.
- Our list of solo moves comes from pages about the real arts, not from the anime. See `references/martial-arts.md` in the skill.

**How anime is made** (animetudes, sakugabooru blog, wavemotioncannon, Clip Studio, Anime Art Academy, AnimeOutline)
- Timing and spacing are two separate controls. Evenly spaced drawings look lifeless even at full rate.
- The torso turns first and the arms follow. What sells a blow is what the loser's body does afterwards.
- Studios that make anime in 3D start from motion recordings, then correct by hand for each camera angle.
- One line from the back heel to the shoulder. A rounded back is the classic mistake.

## Where sources disagreed, and what we decided

| Question | Decision |
| --- | --- |
| Where is the other fist? One punch in the clip pulls it to the hip, lessons keep it at the jaw, and the recorded man lets it sink 10 to 30 cm below his chin | Jaw, on purpose, because it is the safer habit to teach. Hip only for the finishing blow's wind-up and punches from horse stance |
| How big is a fist? 1.9 wrists wide in lessons and at rest, 2.4 in one close-up | 1.9. Larger is the camera |
| Is the wrist tilted? Some lessons tilt it | Straight, always: people copy the demo |
| How fast is a punch? A drawing tutorial says 1 to 2 frames, the recording says 100 to 230 ms | The recording for TEACH, two drawings of 33 ms for FIGHT |
| Is uneven timing a mistake? | On purpose, no. By accident (12 drawings a second on 30), yes |
| Flicker on impact: real shows do it many times a second | Never. One a second at most, for people's safety |

## The pass marks were tested too

The parts of our checklist that need only joint positions were run over the 23 recorded moves, at guard and at contact. Four of its limits would have failed a trained fighter: the planted foot, the resting fist, the hip turn of a front-hand hook, and the back heel. They were corrected, or marked as a choice of ours. The script is `scripts/measure_gate.py` in the skill.

## Not settled

- Only one trained person was measured. Others move differently.
- Nobody qualified has checked the moves. A coach should look at the stances, elbows and kicks before people train with them.
- Stance numbers for the Chinese styles are partly our own estimates and are marked so.
