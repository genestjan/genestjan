/** Small single-series charts in plain SVG. Tap, hover or use the arrow keys to read a value; the table has them all. */
import { useEffect, useRef, useState } from 'preact/hooks'

export interface Point { label: string; value: number; text: string }

function useWidth() {
  const ref = useRef<HTMLDivElement>(null), [width, setWidth] = useState(320)
  useEffect(() => { const watch = new ResizeObserver(([e]) => setWidth(Math.round(e!.contentRect.width))); watch.observe(ref.current!); return () => watch.disconnect() }, [])
  return [ref, width] as const
}

export function Chart({ title, kind, points, min = 0, max, height = 150, unit }: { title: string; kind: 'bars' | 'line'; points: Point[]; min?: number; max?: number; height?: number; unit: string }) {
  const [ref, width] = useWidth(), [at, setAt] = useState<number | null>(null)
  const shown = at !== null && at < points.length ? at : points.length - 1, point = points[shown]!
  const top = max ?? niceTop(Math.max(...points.map(p => p.value)))
  const left = 34, right = 8, head = 8, foot = 22, inner = Math.max(1, width - left - right), body = height - head - foot, slot = inner / points.length
  const x = (i: number) => left + slot * (i + .5), y = (v: number) => head + body * (1 - (v - min) / Math.max(1, top - min))
  const bar = Math.max(4, Math.min(30, slot - 6))
  const move = (e: KeyboardEvent) => { const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (d) { e.preventDefault(); setAt(Math.min(points.length - 1, Math.max(0, shown + d))) } }
  return <figure class="chart">
    <figcaption><h3>{title}</h3><p class="readout" aria-live="polite"><span class="soft">{point.label}</span> <b>{point.text}</b></p></figcaption>
    <div ref={ref}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="group" aria-label={`${title}, chart. Latest ${points.at(-1)!.label}: ${points.at(-1)!.text}. Use the arrow keys to read each value.`} tabindex={0} onKeyDown={move}>
        {[min, (min + top) / 2, top].map(v => <g aria-hidden="true"><line class="grid" x1={left} x2={width - right} y1={y(v)} y2={y(v)} /><text x={left - 6} y={y(v) + 4} text-anchor="end">{Math.round(v * 10) / 10}</text></g>)}
        {kind === 'bars' ? points.map((p, i) => p.value > 0 && <path class={i === shown ? 'mark on' : 'mark'} d={column(x(i) - bar / 2, y(p.value), bar, y(min) - y(p.value))} />)
          : <><polyline class="line" points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} />{points.map((p, i) => <circle class={i === shown ? 'dot on' : 'dot'} cx={x(i)} cy={y(p.value)} r={i === shown ? 6 : 4} />)}</>}
        <text aria-hidden="true" x={left} y={height - 6}>{points[0]!.label}</text>
        {points.length > 1 && <text aria-hidden="true" x={width - right} y={height - 6} text-anchor="end">{points.at(-1)!.label}</text>}
        {points.map((_, i) => <rect class="hit" x={left + slot * i} y={0} width={slot} height={height} onPointerEnter={() => setAt(i)} onClick={() => setAt(i)} />)}
      </svg>
    </div>
    <details><summary>{title} as a table</summary><table><thead><tr><th scope="col">When</th><th scope="col">{unit}</th></tr></thead><tbody>{points.map(p => <tr><th scope="row">{p.label}</th><td class="num">{p.text}</td></tr>)}</tbody></table></details>
  </figure>
}
/** A round number at or above the largest value. */
const niceTop = (v: number) => { if (v <= 4) return 4; const step = 10 ** Math.floor(Math.log10(v)); return [1, 2, 4, 6, 8, 10].map(k => k * step).find(n => n >= v)! }
/** A column with a rounded top and a flat foot on the baseline. */
const column = (x: number, y: number, w: number, h: number) => { const r = Math.min(4, w / 2, h); return `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z` }
