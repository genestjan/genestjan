import type { Category, Node, NodeState } from '../../contract.ts'
import { Icon } from '../../ui/kit.tsx'
import { blocks, lacking } from '../exercise/shared.tsx'
import { layout } from './layout.ts'

export const CELL_W = 112, CELL_H = 116
const RING_Y = 28, HEAD = 48, R = 26
const ICON = { Locked: 'lock', Training: 'play', Mastered: 'check' } as const

/** Where the graph sits and how big it is, for the pan and zoom around it. */
export function measure(items: Node[], lanes: [Category, string][]) {
  const head = lanes.length > 1 ? HEAD : 0
  const l = layout(items, lanes.map(x => x[0]), 3, CELL_W, CELL_H, 24)
  return { ...l, head, total: l.height + head }
}

export function Sky({ items, lanes, states, onPick }: { items: Node[]; lanes: [Category, string][]; states: Map<string, NodeState>; onPick(id: string): void }) {
  const l = measure(items, lanes), shown = new Set(items.map(n => n.id))
  const ring = (id: string) => { const p = l.at.get(id)!; return { x: p.x, y: p.y - CELL_H / 2 + RING_Y + 4 + l.head } }
  const links = items.flatMap(n => n.requires.filter(r => shown.has(r)).map(r => {
    const a = ring(r), b = ring(n.id), lit = !blocks(r, states.get(n.id)!.missing), mid = Math.max(a.y + 40, b.y - CELL_H / 2)
    // Down out of the parent, across just above the child, then into its ring.
    return { key: `${r}>${n.id}`, lit, d: `M${a.x} ${a.y}C${a.x} ${mid} ${b.x} ${a.y + (mid - a.y) * .4} ${b.x} ${b.y - R}` }
  }))
  return <div class="canvas" style={`width:${l.width}px;height:${l.total}px`}>
    <svg width={l.width} height={l.total} viewBox={`0 0 ${l.width} ${l.total}`} aria-hidden="true">
      {links.map(k => <path key={k.key} class={k.lit ? 'link lit' : 'link'} d={k.d} />)}
    </svg>
    {l.head > 0 && l.lanes.map((lane, i) => <div class="lane" style={`left:${lane.x}px;width:${lane.width}px`}>
      <b>{lanes[i]![1]}</b><span class="num">{items.filter(n => n.category === lane.key && states.get(n.id)?.state === 'Mastered').length}/{items.filter(n => n.category === lane.key).length} mastered</span>
    </div>)}
    {items.map(n => {
      const s = states.get(n.id)!, p = l.at.get(n.id)!, other = n.requires.filter(r => !shown.has(r)).length
      const current = s.state === 'Training' && s.available, kit = s.available ? [] : lacking(n)
      return <button key={n.id} data-node={n.id} class={`node ${s.state}${current ? ' current' : ''}`} style={`left:${p.x - CELL_W / 2 + 4}px;top:${p.y - CELL_H / 2 + 4 + l.head}px`} onClick={() => onPick(n.id)}>
        <span class="ring" style={`--done:${s.state === 'Mastered' ? 100 : s.percent}`}><span><Icon name={ICON[s.state]} /></span></span>
        {other > 0 && <span class="other" aria-hidden="true">+{other}</span>}
        <span class="label">{n.name}</span>
        <span class="word">{s.state}{kit.length ? ', no kit' : s.state === 'Training' && s.percent ? ` ${s.percent}%` : ''}</span>
      </button>
    })}
  </div>
}
