/** The parts that make progress visible. They only show what they are given; the engine decides everything. */
import type { ComponentChildren } from 'preact'
import type { Category, Quest } from '../contract.ts'
import { useEffect, useRef } from 'preact/hooks'
import { href } from '../router.ts'
import { offlineClip } from '../content.ts'
import { Icon } from './kit.tsx'
import { calm } from './fx.ts'

export type Tier = 'none' | 'bronze' | 'silver' | 'gold' | 'blood'
const METAL: Record<Tier, [string, string, string]> = { none: ['#3a404d', '#20242e', '#4a5160'], bronze: ['#e79a5f', '#7a3d17', '#ffcfa3'], silver: ['#dfe6f2', '#6d778a', '#fff'], gold: ['#ffd36b', '#a15c06', '#fff0c2'], blood: ['#ff4b52', '#7d0014', '#ffb3a8'] }
const HEX = 'M50 3l41 23.5v47L50 97 9 73.500v-47z', INNER = 'M50 13l32.500 18.600v36.800L50 87 17.500 68.400V31.600z'
let ids = 0
/** Hexagon medal in metal. Put a number or an icon in it. */
export function Hex({ tier = 'blood', size = 60, children }: { tier?: Tier; size?: number; children?: ComponentChildren }) {
  const id = useRef(`hex${ids++}`).current, [light, dark, rim] = METAL[tier]
  return <span class="hex" style={`width:${size}px;font-size:${size * .42}px`}>
    <svg viewBox="0 0 100 100" aria-hidden="true"><defs>
      <linearGradient id={`${id}a`} x1="0" y1="0" x2=".7" y2="1"><stop stop-color={rim} /><stop offset=".35" stop-color={light} /><stop offset="1" stop-color={dark} /></linearGradient>
      <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1"><stop stop-color="#23141a" /><stop offset="1" stop-color="#0c0a0e" /></linearGradient></defs>
      <path d={HEX} fill={`url(#${id}a)`} /><path d={INNER} fill={`url(#${id}b)`} stroke={dark} stroke-width="1.500" /></svg>
    <span>{children}</span></span>
}
/** Three licking tongues. Grey and still when `on` is false. */
export const Flame = ({ size = 40, on = true }: { size?: number; on?: boolean }) => <svg class={`flame ${on ? 'on' : ''}`} width={size} height={size * 1.2} viewBox="0 0 50 60" aria-hidden="true">
  <path d="M25 1c3 10 17 17 17 35 0 13-8 22-17 22S8 49 8 36c0-8 4-13 7-17 1 5 3 7 5 8C19 17 20 8 25 1z" fill={on ? '#e5162a' : '#3a404d'} />
  <path d="M27 17c1 8 10 12 10 24 0 10-6 16-12 16s-13-6-13-16c0-6 3-9 5-12 1 4 3 5 4 6 0-7 2-13 6-18z" fill={on ? '#ff7a2f' : '#4a5160'} />
  <path d="M26 33c0 5 6 7 6 14 0 6-3 10-7 10s-8-4-8-10c0-4 2-6 4-8 1 2 2 3 3 3 0-4 1-7 2-9z" fill={on ? '#ffd36b' : '#5b6374'} /></svg>

export const Bar = ({ value, label }: { value: number; label: string }) => { const v = Math.max(0, Math.min(1, value)); return <div class="bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)}><i style={`transform:scaleX(${v})`} /></div> }

/** Counts up to the number. The final number is there from the start, for screen readers and for anyone who wants no motion. */
export function Count({ to, from = 0 }: { to: number; from?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (calm() || from === to) return
    const el = ref.current!, t0 = performance.now(); let id = 0
    const step = (t: number) => { const p = Math.min(1, (t - t0) / 900), e = 1 - (1 - p) ** 3; el.dataset.at = String(Math.round(from + (to - from) * e)); if (p < 1) id = requestAnimationFrame(step); else delete el.dataset.at }
    id = requestAnimationFrame(step); return () => cancelAnimationFrame(id)
  }, [to, from])
  return <span class="count-up num" ref={ref}>{to}</span>
}

/** Level, XP and streak in one line, at the top of the main screens. */
export const LevelBar = ({ level, rank, xp, from, to, streak, alive }: { level: number; rank?: string; xp: number; from: number; to: number; streak: number; alive: boolean }) => <section class="panel level" aria-label="Your level">
  <Hex size={62}>{level}</Hex>
  <div><b>Level {level}{rank && ` · ${rank}`}</b><Bar value={(xp - from) / (to - from)} label={`Level ${level}`} /><small class="num">{xp - from} / {to - from} XP</small></div>
  <a class="fire" href={href('progress')} aria-label={`Streak: ${streak} training ${streak === 1 ? 'day' : 'days'}`}><Flame size={34} on={alive && streak > 0} /><span class="num">{streak}</span></a>
</section>

/** A window of the System: cut corners, bright edges, opens from a line of light. */
export const Sys = ({ tag, label, children, class: extra = '' }: { tag?: string; label?: string; children: ComponentChildren; class?: string }) => <section class={`sys ${extra}`} aria-label={label ?? tag}>{tag && <p class="sys-tag">{tag}</p>}{children}</section>

const GAME: Record<Quest['id'], (q: Quest) => string> = {
  'check-in': () => 'Say how you feel', mobility: () => 'Loosen up: 1 mobility set', 'new-move': () => 'Try a move you have not done this week', rest: () => 'Rest today. No strength work',
  'eight-sets': q => `Finish ${q.goal} sets`, 'weak-link': q => `Weak link: ${q.goal} ${CATEGORY[q.category ?? 'push'].toLowerCase()} sets`, effort: q => `Rate how hard ${q.goal} sets felt`,
  'three-days': q => `Train on ${q.goal} days`, 'all-round': () => 'Train every part of your body', record: () => 'Beat one of your records', volume: q => `Do ${q.goal} reps`, hold: q => `Hold for ${q.goal} seconds`,
}
export const CATEGORY: Record<Category, string> = { push: 'Push', pull: 'Back', legs: 'Legs', core: 'Core', skill: 'Skill', mobility: 'Mobility', fight: 'Fight' }
export const questText = (q: Quest) => GAME[q.id](q)
/** One quest. With an address it is a link to the place where it can be done. */
export function QuestRow({ q, to }: { q: Quest; to?: string }) {
  const met = q.done >= q.goal, inside = <><span class="box">{met && <Icon name="check" />}</span><b>{questText(q)}</b><span class="xp">{met ? 'Done' : `+${q.xp} XP`}</span>{q.goal > 1 && !met && <Bar value={q.done / q.goal} label={`${q.done} of ${q.goal}`} />}</>
  return to && !met ? <a class="quest" href={to}>{inside}</a> : <div class={`quest ${met ? 'met' : ''}`}>{inside}</div>
}
/** The white line drawing of an exercise. */
export function Art({ id, class: name = 'art' }: { id: string; class?: string }) {
  const m = offlineClip(id), src = m?.poster ?? (m?.type === 'drawing' ? m.source : null)
  return src ? <img class={name} src={`${import.meta.env.BASE_URL}${src}`} alt="" decoding="async" /> : null
}
const POINTS: [Category, number, number][] = (['push', 'pull', 'core', 'mobility', 'legs', 'skill', 'fight'] as const).map((c, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / 7; return [c, Math.cos(a), Math.sin(a)] })
/** Seven stats as a heptagon. The words beside the corners carry the numbers. */
export function StatHex({ stats }: { stats: Record<Category, number> }) {
  const top = Math.max(10, ...Object.values(stats)), web = (k: number) => POINTS.map(([, x, y]) => `${100 + x * 62 * k},${80 + y * 62 * k}`).join(' ')
  return <svg class="stats6" viewBox="0 0 200 160" role="img" aria-label={`Stats: ${POINTS.map(([c]) => `${CATEGORY[c]} ${stats[c]}`).join(', ')}`}>
    {[1, .66, .33].map(k => <polygon points={web(k)} fill="none" stroke="var(--line)" />)}
    {POINTS.map(([, x, y]) => <line x1="100" y1="80" x2={100 + x * 62} y2={80 + y * 62} stroke="var(--line)" />)}
    <polygon points={POINTS.map(([c, x, y]) => { const k = .12 + .88 * stats[c] / top; return `${100 + x * 62 * k},${80 + y * 62 * k}` }).join(' ')} fill="rgb(var(--sys) / .35)" stroke="var(--red)" stroke-width="2.500" stroke-linejoin="round" />
    {POINTS.map(([c, x, y]) => <text x={100 + x * 74} y={80 + y * 74 + 1} text-anchor={x > .1 ? 'start' : x < -.1 ? 'end' : 'middle'} fill="var(--soft)">{CATEGORY[c]}<tspan x={100 + x * 74} dy="12" fill="var(--ink)" font-size="14">{stats[c]}</tspan></text>)}
  </svg>
}
