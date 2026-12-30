/** Plain names for equipment. The ids come from the exercise list. */
const NAMES: Record<string, string> = {
  bench: 'Sturdy bench or step', 'low-bar': 'Low bar, about waist height', 'pull-up-bar': 'Pull-up bar', 'dip-bars': 'Dip bars', parallettes: 'Parallettes (small floor bars)',
  rings: 'Gym rings', band: 'Resistance band', 'vertical-pole': 'Upright pole', support: 'Something solid to hold', anchor: 'Something to hold your feet down', 'light-weight': 'Light weight',
}
export const gearName = (id: string) => NAMES[id] ?? id.replaceAll('-', ' ')
export const gearList = (ids: string[]) => ids.map(i => gearName(i).toLowerCase()).join(', ')
