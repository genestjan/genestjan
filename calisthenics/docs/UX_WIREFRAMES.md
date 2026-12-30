# Screens

Base size 390 x 844. Bottom tabs: **Today, Library, Tree, Progress, More**.

```
Today                    Exercise                 Live session
+--------------------+   +--------------------+   +--------------------+
| Good morning       |   | < Full push-up   * |   | Push-up  set 2/3   |
| [Next workout    ] |   | [ video 16:9     ] |   |                    |
| [ Start          ] |   | 0.5x 0.75x 1x Loop |   |       00:42        |
| Suggestion + why   |   | Setup Lower Top    |   |       REST         |
| Week: o o x o o    |   | Steps | Fixes | ...|   | [video] [swap]     |
|                    |   | < easier  harder > |   | - 12 reps +  RPE 8 |
| T   L   T   P   M  |   | [ Add to workout ] |   | [   DONE SET     ] |
+--------------------+   +--------------------+   +--------------------+
```

- **Reach:** main action always in the bottom third. Session buttons at least 64 px tall, others 48 px.
- **Look:** dark by default, one strong accent, light theme available. Text contrast at least 4.5 to 1.
- **Numbers:** countdown at least 72 px with fixed-width digits, readable from the floor.
- **Not colour alone:** tree states use an icon and a word as well.
- **Tree:** a vertical path per category on phones, a full graph on wide screens, and a plain list
  that works with a keyboard and screen reader.
- **Motion:** reduced when the device asks for it. The timer announces only start, 10 s and end.
- **Leaving a session** asks first; the session is saved either way.
- **Empty, loading, offline and error** states are designed for every screen.
- Tablet from 768 px: two columns. Desktop from 1100 px: side navigation.
