# Moves and where their recording is

MEASURED from "Male 2" of the ACCAD motion data: one trained person, 30 frames a second, no fingers. Get the files with `scripts/fetch_recordings.sh`. Names below are the end of the file name: `Male2_<name>.bvh`.

- **Stance.** O: left side in front, as our hero stands. S: right side in front: mirror the clip.
- **Frames.** start / wind-up / fastest / contact / end, counted from 0.
- **Times** in milliseconds, about 33 either way. Travel is wind-up to contact. A wind-up of 0 means no pull-back could be measured: the real move has none.
- **Joint.** The inside angle of the striking elbow or knee at contact. 180 is straight. Nobody locks it.
- **Turn.** How far hips / chest have turned by contact, in degrees: from the first frame of the clip for punches and defence, from the last still guard frame for kicks.
- **Foot.** How high the kicking ankle gets, in metres, for a man of ordinary height.

| Move | Clip | Stance | Frames | Wind-up | Travel | Return | Joint | Turn | Foot |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Jab | E1_JabLeft | O | 29 / 30 / 33 / 35 / 41 | 30 | 170 | 200 | 156 | 13 / 22 |  |
| Cross | E4_CrossRight | O | 14 / 14 / 19 / 21 / 46 | 0 | 230 | 830 | 150 | 48 / 89 |  |
| Cross, better back foot | E3_CrossLeft | S | 17 / 17 / 22 / 24 / 57 | 0 | 230 | 1100 | 163 | 45 / 80 |  |
| Lead hook | E6_HookRight | S | 21 / 28 / 32 / 33 / 52 | 230 | 170 | 630 | 92 | 29 / 46 |  |
| Rear hook | E5_HookLeft | S | 16 / 24 / 27 / 29 / 54 | 270 | 170 | 830 | 109 | 56 / 96 |  |
| Lead uppercut | E8_UppercutRight | S | 7 / 14 / 17 / 18 / 42 | 230 | 130 | 800 | 81 | 18 / 27 |  |
| Rear uppercut | E7_UppercutLeft | S | 14 / 23 / 25 / 26 / 51 | 300 | 100 | 830 | 85 | 51 / 90 |  |
| Body jab | E16_BodyJabLeft | O | 15 / 15 / 19 / 22 / 34 | 0 | 230 | 400 | 154 | 18 / 37 |  |
| Body cross | E14_BodyCrossRight | O | 23 / 23 / 29 / 30 / 50 | 0 | 230 | 670 | 147 | 40 / 82 |  |
| Lead body hook | E10_BodyHookRight | S | 10 / 18 / 21 / 22 / 40 | 270 | 130 | 600 | 88 | 23 / 34 |  |
| Rear body hook | E9_BodyHookLeft | S | 22 / 31 / 34 / 35 / 67 | 300 | 130 | 1070 | 94 | 51 / 80 |  |
| Slip, one way | E19_DodgeLeft | S | 15 / 18 / 21 / 34 / 59 |  | 630 | 830 | 117 / 155 | 3 / 9 |  |
| Slip, other way | E20_DodgeRight | S | 15 / 17 / 20 / 34 / 57 |  | 630 | 770 | 129 / 131 | 22 / 25 |  |
| Duck, one way | E21_DuckLeft | S | 22 / 25 / 28 / 35 / 51 |  | 430 | 530 | 79 / 102 | 10 / 20 |  |
| Duck, other way | E22_DuckRight | S | 10 / 13 / 16 / 22 / 43 |  | 400 | 700 | 102 / 120 | 1 / 5 |  |
| High block, both arms | E17_BlockMiddleHigh | S | 8 / 11 / 14 / 18 / 46 |  | 330 | 930 | 134 / 148 | 10 / 20 |  |
| Front kick, lead leg | G2_FrontKick | S | 6 / 19 / 20 / 22 / 45 | 430 | 100 | 770 | 162 | 10 / 6 | 1.12 |
| Side kick, lead leg | G1_SidekickLeadingLeft | O | 15 / 29 / 29 / 33 / 64 | 470 | 130 | 1030 | 155 | 61 / 44 | 1.34 |
| Roundhouse to the body, rear leg | G15_RoundhouseBodyRight | O | 2 / 15 / 16 / 19 / 46 | 430 | 130 | 900 | 172 | 96 / 79 | 1.25 |
| Roundhouse to the head, rear leg | G9_RoundhouseRightT2 | O | 10 / 22 / 24 / 26 / 56 | 400 | 130 | 1000 | 138 | 102 / 84 | 1.49 |
| Roundhouse to the head, lead leg | G10_RoundhouseLeadingLeft | O | 8 / 20 / 21 / 24 / 51 | 400 | 130 | 900 | 153 | 55 / 26 | 1.63 |
| Back kick | G5_BackKick | S | 3 / 21 / 22 / 27 / 53 | 600 | 200 | 870 | 162 | 94 / 111 | 1.35 |
| Spinning back kick | G4_SpinningBackKick | S | 10 / 31 / 31 / 37 / 57 | 700 | 200 | 670 | 160 | 188 / 204 | 1.28 |

For slips, ducks and the block, "travel" is start to the deepest point and "joint" is both knees. How far the head goes: slip, one way 34 cm sideways and 25 cm down; slip, other way 30 cm sideways and 11 cm down; duck, one way 12 cm sideways and 45 cm down; duck, other way 15 cm sideways and 36 cm down.

How far the trunk tilts from upright at contact, hips to head (`scripts/measure_lean.py`): front kick 21 degrees, side kick 47, rear-leg round kick to body and head 20, lead-leg round kick 43, back kick 63, spinning back kick 42. In guard it is 6 to 12.

Guard bounce: E8_Bounce, frames 0 to 226, S. Feet stand 0.55 to 0.77 leg lengths apart in all of them.

Take care:
- **Use E3_CrossLeft, mirrored, for the cross.** In E4_CrossRight the back heel lifts only 1 cm and the foot does not turn, so it reads as flat-footed.
- G14_RoundhouseBodyLeft starts almost at once: blend into it. G9_RoundhouseRight, the first take, has no settled guard: use T2.
- The figures come from a script. All 23 were then looked at as stick figures, from the side and from the front, and each one reads clearly.

## From the CMU set (120 frames a second, no fingers)

| Need | File | Frames | Verdict |
| --- | --- | --- | --- |
| Knee strike | 86_06 | 6215 to 6330 | fair |
| Falling backwards | 90_18 | 60 to 220 | a stand-in: the floor is pulled away, no blow |
| Getting up | 140_01 | 268 to 469 | fair |
| Getting up, other way | 139_16 | 229 to 394 | fair |

ACCAD also has getting up in two parts to blend: A10_LieToCrouch 0 to 137, then D13_CrouchToReady 0 to 112.

## What no free recording covers

A low roundhouse, a real hit reaction, a parry, a weave, elbows, palm strikes, stances of Chinese styles, and anything with fingers. Build these by hand from [hits.md](hits.md), [hands.md](hands.md) and [martial-arts.md](martial-arts.md), and check them twice as hard.

## Deep anime punch (FIGHT only)

From drawing lessons and the studied fight (SEEN), on top of the recorded cross: trunk leans about 30 degrees with a straight back, front knee bent to about 95 to 100 degrees inside, back knee about 150, feet about 2.5 head widths apart, striking arm almost straight just under chin height, the other fist at the jaw. In the studied fight the hero goes from upright to this lunge with **no drawing between**.

## Credit lines

- ACCAD: "Open Motion Project by ACCAD/The Ohio State University, CC BY 3.0, https://creativecommons.org/licenses/by/3.0/. Motion modified." The licence sentence was read on https://accad.osu.edu/research/motion-lab/mocap-system-and-data on 31 December 2026.
- CMU: "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217." BVH conversion by B. Hahne, https://github.com/una-dinosauria/cmu-mocap, commit 09a07f5.

**Never use:** LAFAN1 (no changes allowed, not commercial), Bandai Namco motion data (not commercial).
