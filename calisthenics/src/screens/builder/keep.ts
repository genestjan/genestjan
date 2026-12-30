/** Unsaved edits, kept until the app is closed, so a tap on another page or a reload does not lose them. */
import type { Draft } from './model.ts'

export interface Kept { draft: Draft; saved: string }
const PREFIX = 'calis-draft:'
/** Private browsing can refuse storage; the builder then works without this. */
const safely = <T>(f: () => T): T | null => { try { return f() } catch { return null } }
export const keep = (id: string, k: Kept) => { safely(() => sessionStorage.setItem(PREFIX + id, JSON.stringify(k))) }
export const kept = (id: string): Kept | null => safely(() => JSON.parse(sessionStorage.getItem(PREFIX + id) ?? 'null') as Kept | null)
export const forget = (id: string) => { safely(() => sessionStorage.removeItem(PREFIX + id)) }
export const forgetAll = () => { safely(() => Object.keys(sessionStorage).filter(k => k.startsWith(PREFIX)).forEach(k => sessionStorage.removeItem(k))) }
