import { expect, test as base, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import type { BackupData, SetLog, Settings } from '../../src/contract.ts'
import { DB, KEYS, VERSION } from '../../src/storage/db.ts'

/** Every test also fails when the app throws an error nobody caught, also inside a moving picture. */
export const test = base.extend<{ calm: void }>({ calm: [async ({ page }, use) => { const faults: string[] = []; page.on('pageerror', e => faults.push(e.stack ?? e.message)); await use(); expect([...new Set(faults)]).toEqual([]) }, { auto: true }] })

const settings: Settings = { id: 'main', theme: 'dark', units: 'kg', sound: false, haptics: false, autoRest: true, restSec: 90, onboardedAt: 1, safetyAcceptedAt: 1, lastBackupAt: 0, programId: '', programAt: 0, chestsOpened: 0, scenesRead: 0, skin: '', frame: '', spark: '', music: 0, effects: 0, look: null, relic: '', freed: [] }
type Seed = Partial<Omit<BackupData, 'settings'>> & { settings?: Partial<Settings> }

/** Opens a page as a returning user with this saved data. Without it the first-launch screens would show. */
export async function openApp(page: Page, hash = '', data: Seed = {}) {
  await page.goto('manifest.webmanifest')
  const rows = { ...data, settings: [{ ...settings, ...data.settings }] }
  await page.evaluate(([name, version, keys, rows]) => new Promise<void>((ok, no) => {
    const q = indexedDB.open(name, version)
    q.onupgradeneeded = () => { for (const [s, keyPath] of Object.entries(keys)) q.result.createObjectStore(s, { keyPath }) }
    q.onerror = () => no(q.error)
    q.onsuccess = () => {
      const t = q.result.transaction(Object.keys(keys), 'readwrite')
      for (const [s, list] of Object.entries(rows)) for (const r of list as object[]) t.objectStore(s).put(r)
      t.oncomplete = () => { q.result.close(); ok() }; t.onerror = () => no(t.error)
    }
  }), [DB, VERSION, KEYS, rows] as const)
  await page.goto(`#/${hash}`); await page.reload()
}
/** Everything saved in one store. */
export const saved = <T = Record<string, unknown>>(page: Page, store: keyof typeof KEYS) => page.evaluate(([name, store]) => new Promise<unknown[]>(ok => {
  const q = indexedDB.open(name); q.onsuccess = () => { const r = q.result.transaction(store).objectStore(store).getAll(); r.onsuccess = () => { q.result.close(); ok(r.result) } }
}), [DB, store] as const) as Promise<T[]>

/** One logged set, clean and unrated unless told otherwise. */
export const aSet = (exerciseId: string, value: number, day: string, more: Partial<SetLog> = {}): SetLog => ({ id: crypto.randomUUID(), sessionId: `s-${day}`, exerciseId, day, atMs: Date.parse(`${day}T10:00:00`), measure: 'Reps', value, side: 'Both', tempo: null, load: { kind: 'None', amount: 0 }, rpe: 0, form: 'Clean', note: '', ...more })

/** No accessibility faults, nothing wider than the screen, no touch target under 48 px tall. */
export async function looksRight(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  expect(violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`)).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('button,.btn,nav a,select')].filter(e => e.offsetParent && !e.closest('p') && e.getBoundingClientRect().height < 47.5).map(e => e.textContent || e.ariaLabel))).toEqual([])
}

/** Waits for every animation and transition that ends, so nothing is measured half way through a fade. */
export const settle = (page: Page) => page.evaluate(async () => { await Promise.all(document.getAnimations().filter(a => a.effect?.getComputedTiming().endTime !== Infinity).map(a => a.finished.catch(() => undefined))) })

/** The first launch by the shortest honest way: no push-up, the usual character, nothing known. Ends on the episode "The stairs". */
export async function firstLaunch(page: Page) {
  await page.getByRole('button', { name: 'Begin', exact: true }).click()
  await page.getByRole('button', { name: 'Skip to the push-up', exact: true }).click()
  await page.getByRole('button', { name: 'Skip the push-up' }).click()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.getByRole('button', { name: 'This is me' }).click()
  await page.getByRole('checkbox', { name: /I accept it/ }).check()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  for (const box of await page.getByRole('checkbox', { name: /^I don't know/ }).all()) await box.check()
  await page.getByRole('button', { name: 'Go down the stairs' }).click()
  await expect(page.getByRole('heading', { name: 'The stairs', level: 1 })).toBeVisible()
}
