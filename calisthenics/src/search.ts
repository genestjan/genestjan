import type { Exercise, Node } from './contract.ts'

type Row = Pick<Node, 'id' | 'name' | 'category' | 'equipment'> & Partial<Pick<Exercise, 'muscles'>>
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const tight = (s: string) => plain(s).replaceAll(' ', '')

/** Every word must match the name, category, muscle or equipment. "pushup", "push up" and "Push-Up" are the same. Best name match first. */
export function search<T extends Row>(rows: readonly T[], query: string): T[] {
  const words = plain(query).split(' ').filter(Boolean), whole = tight(query)
  if (!words.length) return [...rows]
  const hits: { row: T; rank: number; i: number }[] = []
  rows.forEach((row, i) => {
    const name = plain(row.name), short = tight(row.name)
    const about = `${name} ${row.category} ${plain([...(row.muscles ? [...row.muscles.primary, ...row.muscles.secondary] : []), ...row.equipment].join(' '))}`
    const rank = short === whole ? 0 : short.startsWith(whole) ? 1 : short.includes(whole) ? 2 : words.every(w => name.includes(w)) ? 3 : words.every(w => about.includes(w)) ? 4 : -1
    if (rank >= 0) hits.push({ row, rank, i })
  })
  return hits.sort((a, b) => a.rank - b.rank || a.i - b.i).map(h => h.row)
}
