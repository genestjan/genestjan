# Rewards

The reason to come back. Everything here is worked out by the Blood engine (`engine/rewards.blood`, op `rewards.board`) from
sets and check-ins that were really logged. Screens only show the answer. Nothing can be bought, nothing expires, nothing is taken away.

**Why it is shaped like this.** Research says points and streaks help at first and fade, that a repairable streak keeps people
longer than a fragile one, that a small bonus for coming back after a miss works well, and that trackers can feed compulsive
training. So rest days earn too, a break is welcomed back, and extra junk sets earn nothing.

A **training day** has at least one set. A **strength day** has at least one set outside mobility.

## 1. XP and level
| For | XP |
|---|---|
| A set | 10, and 5 more if `Clean`; at most 300 a day |
| A skill mastered by logs | 100 |
| A daily quest | 20 |
| A weekly quest | 100 |
| First training day after 7 or more days without one | 50 |

**Level** = 1 + whole part of the square root of XP / 100. **Rank** by level: 1 `E`, 4 `D`, 8 `C`, 13 `B`, 19 `A`, 26 `S`,
32 `M` (Gravity Master).

**Stats**, one for each category: 1 + whole part of the square root of (4 x sets) + 5 for each skill mastered by logs.
**Path**: the highest stat, shown from level 5. Stats come from training only; nobody hands out points.

## 2. Streak and shields
Training days in a chain with at most two days off between them. A finished `three-days` week earns a **shield**, two at most.
A shield covers one more day off. It is used by itself, only when needed. `safeUntil` is the last day on which training keeps
the streak: last training day + 3 + shields held. A mobility set is enough.

## 3. Daily quests, three a day
1. `check-in`: say how you feel.
2. `mobility`: one mobility set.
3. On a **recovery day** `rest`: checked in, and no strength set that day. On any other day, by day number modulo 3:
   0 `eight-sets`: 8 sets. 1 `weak-link`: 3 sets in the category trained least in the 7 days before (push, back, legs, core, fight;
   a tie goes to the first). 2 `effort`: say how hard 4 sets felt.

A day is a recovery day when both days before it were strength days, or the week already has 5 strength days before it, or that
day's check-in has soreness 4 or 5. Doing more than the quest asks earns no more quest XP.

## 4. Weekly quests, three a week, Monday to Sunday
1. `three-days`: 3 training days. Also earns a chest and a shield.
2. `all-round`: at least one set in each of push, back, legs, core and fight.
3. By week number modulo 3: 0 `record`: beat one personal best. 1 `volume`: reps. 2 `hold`: seconds held.
   The goal of the last two is the average of up to four earlier training weeks, to the nearest 10 reps or 30 seconds,
   and at least 30 reps or 60 seconds. It never asks for more than the person's own normal week.

A personal best is beaten when a counting set is higher than every counting set of that exercise from earlier days. Once a day per exercise.

## 5. Chests
One for every finished `three-days` week and one for every rank after the first. The engine gives the number earned; the app
keeps the number opened. What is inside is in `content/rewards.json`, in a fixed order, looks only: colours, badge frames and sparks.

## 6. Medals
Four tiers: bronze, silver, gold, blood. The day each tier was reached is kept.

| Medal | Counts | Tiers |
|---|---|---|
| `show-up` | sessions | 1, 10, 50, 150 |
| `unbroken` | streak | 7, 30, 75, 150 |
| `full-weeks` | `three-days` weeks | 2, 8, 26, 52 |
| `all-rounder` | `all-round` weeks | 1, 8, 26, 52 |
| `push-power` | push reps | 200, 2000, 10000, 25000 |
| `back-power` | back reps | 150, 1500, 7500, 20000 |
| `leg-power` | leg reps | 300, 3000, 12000, 30000 |
| `fight-power` | fight reps | 300, 3000, 12000, 30000 |
| `stone` | seconds held | 600, 3600, 14400, 36000 |
| `supple` | mobility sets | 10, 50, 150, 400 |
| `skill-hunter` | skills mastered by logs | 1, 5, 15, 30 |
| `record-breaker` | bests beaten | 3, 25, 100, 250 |
| `quest-runner` | quests done | 5, 50, 200, 600 |
| `phoenix` | comebacks after 7 days off | 1, 2, 3, 5 |

Secret, goal 1, named only once earned: `perfect-day` (all three daily quests), `seven-moves` (seven exercises in one day),
`new-year` (trained on 1 January).

One-off medals, goal 1: `first-bridge`, `first-dive-bomber`, `first-planche`, `one-arm` (one counting rep of full bridge,
dive bomber push-up, tuck planche, one-arm push-up) and `iron-table`, `levitator`, `upside-down`, `pistol`, `dragon`,
`steel-lever`, `iron-arm`, `sky-press` (reverse tabletop, L-sit, wall handstand, pistol squat, free handstand, tuck planche,
one-arm push-up, wall handstand push-up mastered by logs).

## 7. Trial
The skill closest to being mastered: `Training`, highest percent under 100, then lowest level. With it, the locked
exercises it would help to open.

## 8. What we will not do
No made-up opponents, no XP multipliers, no paid or expiring chests, no guilt messages, no lost levels, no reward for training past
the daily limit or on a sore day.
