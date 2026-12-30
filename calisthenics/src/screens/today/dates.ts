/** Calendar arithmetic on local `YYYY-MM-DD` days. Noon is used, so a clock change can never move a day. */
export const parseDay = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y!, m! - 1, d!, 12) }
export const dayText = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const addDays = (day: string, n: number) => { const d = parseDay(day); d.setDate(d.getDate() + n); return dayText(d) }
/** Weeks start on Monday. */
export const mondayOf = (day: string) => addDays(day, -((parseDay(day).getDay() + 6) % 7))
export const showDay = (day: string, options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) => parseDay(day).toLocaleDateString('en-GB', options)
export const greeting = (hour: number) => hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 18 ? 'Good afternoon' : 'Good evening'
