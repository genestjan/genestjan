import { useEffect, useState } from 'preact/hooks'
export type Route = [name: string, id?: string]
const read = (): Route => { const [name = '', id] = location.hash.replace(/^#\/?/, '').split('/'); let safe: string | undefined; try { safe = id ? decodeURIComponent(id) : undefined } catch { safe = undefined } return [name, safe] }
export const go = (name: string, id?: string) => { location.hash = `/${name}${id ? `/${encodeURIComponent(id)}` : ''}` }
export const href = (name: string, id?: string) => `#/${name}${id ? `/${encodeURIComponent(id)}` : ''}`
export function useRoute(): Route { const [r, set] = useState(read); useEffect(() => { const f = () => { set(read()); scrollTo(0, 0) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, []); return r }
