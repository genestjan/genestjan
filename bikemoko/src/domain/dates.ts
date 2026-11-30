// One shared idea of "which day is it" for the whole app: the shop's day in Manila (UTC+8, no daylight saving).
// Using the device's own zone, or UTC, made a bill due at 07:00 look like it fell on the day before.

export const SHOP_TZ = 'Asia/Manila';
const OFFSET_MS = 8 * 3_600_000;
export const DAY_MS = 86_400_000;

/** yyyy-mm-dd of the Manila day this moment falls in. */
export const dayKey = (d: string | Date | number): string => new Date(new Date(d).getTime() + OFFSET_MS).toISOString().slice(0, 10);

/** Days in a month (month is 0-11). */
export const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

/** Manila calendar parts of a moment. */
export function manilaParts(d: string | Date | number): { year: number; month: number; day: number; msOfDay: number } {
  const t = new Date(d).getTime() + OFFSET_MS;
  const k = new Date(t);
  return { year: k.getUTCFullYear(), month: k.getUTCMonth(), day: k.getUTCDate(), msOfDay: ((t % DAY_MS) + DAY_MS) % DAY_MS };
}

/** The moment that is `msOfDay` into the Manila day year-month-day. */
export const fromManila = (year: number, month: number, day: number, msOfDay: number) => new Date(Date.UTC(year, month, day) + msOfDay - OFFSET_MS);

/** Noon in Manila on a yyyy-mm-dd, as an ISO string. Safe from the day shifting in any time zone. */
export const manilaNoon = (ymd: string): string => new Date(`${ymd}T12:00:00+08:00`).toISOString();

/** Add one month, keeping the same time of day and clamping to the end of the month (31 Jan -> 28 Feb -> 31 Mar when anchored on 31). */
export function addMonthKeepingDay(from: string | Date | number, anchorDay?: number | null): Date {
  const { year, month, day, msOfDay } = manilaParts(from);
  // Without a saved anchor, a date on the last day of its month means "month end", otherwise the day itself.
  const anchor = anchorDay && anchorDay >= 1 ? anchorDay : day === daysInMonth(year, month) ? 31 : day;
  const ny = month === 11 ? year + 1 : year;
  const nm = (month + 1) % 12;
  return fromManila(ny, nm, Math.min(anchor, daysInMonth(ny, nm)), msOfDay);
}
