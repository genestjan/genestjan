import { gridbot } from '@/lib/content';

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAY_MS = 86400000;

/** Build a date from y/m/d parts, never from an ISO string, so no time zone can shift it. */
export function parse(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function key(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
/** Whole days between two dates (b minus a), immune to daylight saving. */
export function diffDays(a: Date, b: Date): number {
  return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / DAY_MS);
}
export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}
/** "Tue 15 Dec 2026" */
export function fmt(d: Date): string {
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
/** "Thu 22 Jan" */
export function fmtWd(d: Date): string {
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
/** "22 Jan" */
export function fmtShort(d: Date): string {
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
export function fill(t: string, vars: Record<string, string | number>): string {
  return t.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}

export const START = parse(gridbot.start);
export const FORECAST_START = parse(gridbot.forecastStart);
export const FORECAST_END = parse(gridbot.forecastEnd);
export const AS_OF = parse(gridbot.asOf);
export const daily: readonly number[] = gridbot.daily;
export const cumulative: number[] = (() => {
  let c = 0;
  return daily.map((v) => (c += v));
})();

/** Day number of a date, with 23 Nov 2026 as Day 1. */
export const dayNumber = (d: Date) => diffDays(START, d) + 1;
/** Index into the forecast arrays, or -1 outside the forecast. */
export function forecastIndex(d: Date): number {
  const i = diffDays(FORECAST_START, d);
  return i >= 0 && i < daily.length ? i : -1;
}
/** Running total (percent) at the end of a date. */
export function runningTotal(d: Date): number {
  const i = Math.min(Math.max(diffDays(FORECAST_START, d), -1), daily.length - 1);
  return i < 0 ? 0 : cumulative[i];
}
