# The game layer

A training app that plays like a levelling story. The genre is the "system" story: a weak nobody, glowing status windows, ranks
E to S, quests, bosses. The world, names, words and art are our own. Nothing is taken from any published series.

**Rule above all others:** the game never lies about training. Every number comes from logged sets (docs/REWARDS.md). The plain
name of a thing is always next to its game name, so nobody has to learn a language to do a push-up.

## The world
Ten years ago gravity woke up. In places where people had given up, the air went heavy and the ground opened into **Wells**.
Those who climb out of a Well carry it in their blood. They are called **Risers**, and they are ranked E to S.
You could not lift your own body off the floor. Rank E. Then something in your blood answered: the **System**.

| Who | What they want |
|---|---|
| The System | Dry, exact, a little funny. It cannot give strength, only show the strength you made |
| Mara | Once rank S, now one bad shoulder and a gym under a flyover. Teaches form and rest, because she skipped both |
| Teo | Rank E like you, and in a hurry. Trains hurt, breaks, and has to come back slowly |
| The Anchor | The voice at the bottom of the deepest Well. It only wants everyone to lie down |

## Training words and game words
| Training | Game |
|---|---|
| Workout | A Well, with the rank of its programme |
| Block | A floor of the Well |
| Set done | A hit. The floor's bar drops |
| Rest | Recover. The heart ring slows down |
| Skill close to mastered | Its Keeper: a boss whose health is what is left of the real standard |
| Skill mastered | Keeper beaten, skill card turns to foil, the next skills open |
| Three training days in a week | Chest |
| Rest day | Recovery quest, same XP as any other |

## The loop
Open: a System window with today's three quests and one big Start. Train: floors, hits, a record or two. Finish: a chain of
windows (XP counting up, level, record, quest, medal, new scene). Then a last line: what waits next time. 30 seconds, then done.

## Screens
1. **Quest** (home): rank badge, level bar, flame with shields. System window: today's Well, its picture, minutes, Start. Three
   quests. The Keeper with its health. Check-in as one row of five faces.
2. **Skills**: the constellation, and the same 60 skills as cards: dark, training, foil.
3. **Story**: scenes in order. Locked ones show the level that opens them and one teasing line.
4. **Status**: rank, path, six stats as a hexagon, chest shelf, medals, calendar, charts.
5. **More**: settings, equipment, backup, privacy, safety.
6. **Live workout**: big ring with the number, plus and minus beside it, floor bar on top, drawing or clip in the free space, one
   red button.

## Look
Near-black with a dark red glow. Windows with cut corners, thin bright edges and corner brackets, opening from a line of light.
Condensed capitals for headings. White line drawings like manga panels. Red is the default; two other System colours can be
picked at the start, more come from chests. Sparks, sound and vibration on every hit; all of them can be turned off.

## Story, first scenes (level that opens them)
**1. The floor (1).** You are lying on the floor. Again. The lift stopped, the stairs won, and four storeys up your legs folded.
The air has that thick feeling, the one the news calls the Weight. Everybody knows the rule: if it takes you, stay down and wait.
Something in your chest knocks. *System: Carrier found. Condition: poor. That is not an insult, it is a starting value.*
*System: Get up. I will count.*

**2. Rank E (2).** The Riser office measures you with a machine that looks like a fridge. E. The clerk has already stopped looking.
Beside you a boy with taped wrists gets the same letter and grins. "Teo. Give me a month, I'll be D." *System: He will be hurt in
nineteen days.* You decide not to tell him. You will wish you had.

**3. Under the flyover (3).** The gym has no mirrors, no music, one bar. The woman sweeping it has a shoulder that sits wrong.
"Mara. No, you have not heard of me." She has you do one push-up. One. She watches it the way people read contracts. "Again on
Thursday." "Not tomorrow?" "Tomorrow you grow. Do not get in the way."

**4. Rank D (4).** *System: Rank D. Your first Well may be entered.* It is a car park in the daytime and a throat at night. Every
step down, you weigh more. At the bottom something is stacked like slabs, breathing. *System: Keeper: the Slab. It is only as
heavy as a push-up you cannot do yet.*

**5. The path (5).** (names the player's highest stat) "Told you," says Mara. "Your blood picks before you do."

Later: Teo's injury and the long way back (6 to 9), rank C and the truth about Mara's shoulder (8), the voice in the Well offers
you rest that never ends (12), rank B and the first Well that is somebody's grief (13), Teo returns a rank below you and better
than you (16), rank A and the city notices (19), Mara's last Well (23), rank S (26), the Anchor (32).

## Kept out on purpose
Paying, loot odds, timers that run out, lost levels, guilt messages, made-up rivals, leader boards without real people, reward for
training sore or past the daily limit.

## Real 3D inside the app
**Not Unreal Engine 5.** Epic removed its web export years ago, so it cannot run on the website or in this Android shell. A native
build would be hundreds of MB against 0.6 MB, would need a new app from scratch, and would drain a phone that has to last a workout.
**Three.js** (MIT) draws on the phone's own graphics chip, inside the page, offline.

| Scene | Where | What happens |
|---|---|---|
| The Gate | Home, behind the Start button | A ring of broken stone turns round a burning opening. It brightens as today's quests are met |
| The Descent | Live workout, behind the ring | The camera drops one floor of the Well for each block. Each finished set sends a shock through the shaft |
| The Keeper | Trial and finish | A figure of dark slabs with a red core. Slabs break off as the real standard gets closer. Mastery shatters it |

Rules: every shape is made by code, so no models to download or license. Loaded after the page works, never before. At most 30 frames a
second and 1.5 pixels per dot. Stops when hidden, during typing and with reduced motion (one still picture). No WebGL, or a slow
phone: the drawn background stays and nothing is missing. The scene is decoration, so every fact is also text on the page.
