/** Flashes can hurt people with light-sensitive epilepsy. One gate for every flash in the app: at most one a second, over in 84 ms,
 * never a red one, and none at all when the phone asks for less motion. (WCAG 2.3.1 allows three a second. We stay well under.) */
export class Calm {
  still = false; private from = -9
  /** Ask before drawing a flash. `now` is a clock that only goes forwards, in seconds. */
  flash(now: number) { if (this.still) return false; if (now >= this.from && now - this.from < .084) return true; if (now - this.from < 1) return false; this.from = now; return true }
}
export const calm = new Calm()
