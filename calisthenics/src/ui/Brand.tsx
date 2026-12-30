import { useEffect, useRef } from 'preact/hooks'
import { createMark } from '../brand/mark3d.js'
import { createLockup } from '../brand/lockup.js'
import '../brand/lockup.css'
import flat from '../brand/mark-red.svg'

interface Mark3D { setBuild(v: number): void; beat(x?: number, y?: number, power?: number): void; spin(v?: number): void; intro(): void; wake(): void; destroy(): void }

/** The living emblem. `build` 0 to 1 forges it piece by piece; change `beat` to make it pulse. Use at most one on a screen. */
export function Mark({ build, beat = 0, size = 240, interactive = false }: { build?: number; beat?: number; size?: number; interactive?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null), mark = useRef<Mark3D | null>(null), first = useRef(true)
  useEffect(() => { mark.current = createMark(canvas.current!, { pad: size * .08, interactive }) as Mark3D | null; if (!mark.current) canvas.current!.style.background = `url(${flat}) center/70% no-repeat`; return () => { mark.current?.destroy(); mark.current = null } }, [])
  useEffect(() => { if (build != null) mark.current?.setBuild(build) }, [build])
  useEffect(() => { if (first.current) { first.current = false; return } mark.current?.beat(0, 60, build === 1 ? 1.8 : .6); mark.current?.wake() }, [beat])
  return <canvas ref={canvas} aria-hidden="true" style={`display:block;width:100%;max-width:${size}px;aspect-ratio:1;margin:auto`} />
}
/** The full animated logo with the name, for the first launch. */
export function Lockup({ height = '62svh' }: { height?: string }) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => { const m = createLockup(host.current!, { pad: 20 }) as Mark3D | null; return () => m?.destroy() }, [])
  return <div ref={host} role="img" aria-label="Blood Calisthenics. Master gravity." style={`height:${height};min-height:320px`} />
}
/** Small flat logo for headers. */
export const Badge = ({ size = 36 }: { size?: number }) => <img src={flat} alt="" width={size} height={size} />
