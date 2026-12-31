import type { ComponentChildren } from 'preact'
import { useEffect, useRef } from 'preact/hooks'

const PATHS = {
  back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', play: 'M7 4l13 8-13 8z', pause: 'M8 5v14M16 5v14', stop: 'M6 6h12v12H6z', check: 'M4 12l5 5L20 6', close: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', swap: 'M4 8h14l-4-4M20 16H6l4 4', star: 'M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.3L12 17.4 6.5 20.4l1-6.3L3 9.7l6.2-.9z', full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  mirror: 'M12 3v18M8 7l-5 5 5 5zM16 7l5 5-5 5z', loop: 'M4 12a7 7 0 0 1 12-5l3 3M20 12a7 7 0 0 1-12 5l-3-3M19 5v5h-5M5 19v-5h5', sound: 'M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6', mute: 'M4 9v6h4l5 4V5L8 9zM17 10l4 4M21 10l-4 4',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', book: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11', tree: 'M12 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM19 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM11 8l-5 8M13 8l5 8', chart: 'M4 20V4M4 20h16M8 16v-4M13 16V8M18 16v-6', more: 'M5 12h.01M12 12h.01M19 12h.01',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5', video: 'M3 6h12v12H3zM15 10l6-3v10l-6-3', bin: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6',
}
export type IconName = keyof typeof PATHS
export const Icon = ({ name, fill }: { name: IconName; fill?: boolean }) => <svg class="icon" viewBox="0 0 24 24" aria-hidden="true" style={fill ? 'fill:currentColor' : undefined}><path d={PATHS[name]} /></svg>

/** Bottom sheet. Uses the browser's own dialog, so focus, Escape and the back layer behave. */
export function Sheet({ title, onClose, children }: { title: string; onClose(): void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal() }, [])
  return <dialog class="sheet" ref={ref} aria-label={title} onClose={onClose} onClick={e => { if (e.target === ref.current) ref.current?.close() }}>
    <div><div class="top"><h2 style="flex:1">{title}</h2><button class="btn plain" aria-label="Close" onClick={() => ref.current?.close()}><Icon name="close" /></button></div>{children}</div>
  </dialog>
}
export function Stepper({ label, value, onChange, min = 0, max = 999, step = 1, unit = '' }: { label: string; value: number; onChange(v: number): void; min?: number; max?: number; step?: number; unit?: string }) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, v)))
  return <div class="stepper" role="group" aria-label={label}><button class="btn" aria-label={`${label}: less`} onClick={() => set(value - step)}><Icon name="minus" /></button><output class="num">{value}<small style="font-size:.45em"> {unit}</small></output><button class="btn" aria-label={`${label}: more`} onClick={() => set(value + step)}><Icon name="plus" /></button></div>
}
const R = 43, ROUND = 2 * Math.PI * R
const TICKS = [...Array(25)].flatMap((_, i) => [1, -1].map(side => { const a = (i - 12) * .055, x = side * Math.cos(a), y = Math.sin(a), out = i % 6 ? 52.5 : 54.5; return `M${50 + x * 50.5} ${50 + y * 50.5}L${50 + x * out} ${50 + y * out}` })).join('')
/** Progress ring, 0 to 1, with the two gauges from the design sheet. */
export function Ring({ value, size = 260, children, tone }: { value: number; size?: number; children?: ComponentChildren; tone?: string }) {
  const v = Math.max(0, Math.min(1, value)), stroke = tone ?? 'url(#ring-fire)', dash = `${v * ROUND} ${ROUND}`
  return <div class="hud" style={`width:min(100%,${size}px)`}>
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <defs><linearGradient id="ring-fire" x1="0" y1="0" x2="1" y2="1"><stop stop-color="var(--l)" /><stop offset=".45" stop-color="var(--e)" /><stop offset="1" stop-color="var(--b1)" /></linearGradient></defs>
      <path d={TICKS} stroke={tone ?? 'var(--red)'} stroke-width=".7" opacity=".55" />
      <circle cx="50" cy="50" r={R} fill="none" stroke="var(--panel2)" stroke-width="7" /><circle cx="50" cy="50" r="37.5" fill="none" stroke="var(--line)" stroke-width=".5" />
      {v > 0 && <g transform="rotate(-90 50 50)" fill="none" stroke-linecap="round" stroke-dasharray={dash}><circle cx="50" cy="50" r={R} stroke={stroke} stroke-width="11" opacity=".22" /><circle cx="50" cy="50" r={R} stroke={stroke} stroke-width="7" /></g>}
    </svg>
    <div>{children}</div></div>
}
export const clock = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
export const amount = (v: number, m: 'Reps' | 'Seconds') => (m === 'Reps' ? `${v} ${v === 1 ? 'rep' : 'reps'}` : `${v} s`)
