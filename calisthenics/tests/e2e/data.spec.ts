import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { BackupData, Settings } from '../../src/contract.ts'
import { aSet, looksRight, openApp, saved } from './helpers.ts'

const now = new Date('2026-12-30T10:00:00')
const STORES = ['settings', 'sets', 'sessions', 'routines', 'favourites', 'overrides', 'checkins'] as const
const everything = async (page: Page) => Object.fromEntries(await Promise.all(STORES.map(async s => [s, await saved(page, s)])))

const data = (): Omit<BackupData, 'settings'> => ({
  sets: [
    aSet('push-up', 12, '2026-12-29', { id: 'one', rpe: 8, note: '=HYPERLINK("http://example.com","x")', load: { kind: 'Weight', amount: 2.5 }, tempo: { down: 3, pause: 1, up: 1, top: 0, upFirst: false } }),
    aSet('plank', 30, '2026-12-29', { id: 'two', measure: 'Seconds', note: 'Zoë 💪, "good"' }),
  ],
  sessions: [{ id: 's-2026-12-29', programId: 'mine', dayIndex: 0, day: '2026-12-29', startedAtMs: 1, endedAtMs: 2, status: 'Done', note: 'fine' }],
  routines: [{ id: 'mine', name: 'My push', goal: '', level: 1, daysPerWeek: 1, equipment: [], days: [{ name: 'Press', blocks: [{ kind: 'Straight', rounds: 3, durationSec: 0, workSec: 0, restSec: 0, items: [{ exerciseId: 'push-up', measure: 'Reps', target: 10, perSide: false, tempo: null, restSec: 60 }] }] }] }],
  favourites: [{ id: 'push-up', atMs: 5 }],
  overrides: [{ exerciseId: 'squat', state: 'Mastered', atMs: 6, reason: 'User' }],
  checkins: [{ day: '2026-12-29', sleep: 4, soreness: 2, energy: 3, ill: false }],
})
const asFile = (name: string, body: string | Buffer) => ({ name, mimeType: 'application/json', buffer: Buffer.from(body) })
const fileWith = (d: Partial<BackupData>, more: object = {}) => JSON.stringify({ app: 'calisthenics', schemaVersion: 1, exportedAt: 1_800_000_000_000, data: { settings: [], sets: [], sessions: [], routines: [], favourites: [], overrides: [], checkins: [], ...d }, ...more })
const picker = (page: Page) => page.getByLabel('Restore a backup')
async function download(page: Page, button: string) {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: button }).click()])
  return { name: d.suggestedFilename(), text: readFileSync(await d.path(), 'utf8') }
}

test.beforeEach(async ({ page }) => { await page.clock.install({ time: now }) })

test('a backup, erase and restore give back identical data', async ({ page }) => {
  await openApp(page, 'more/backup', { ...data(), settings: { units: 'lb' } })
  await page.evaluate(() => { for (const k of ['library', 'library-scroll', 'tree-view', 'tree-category', 'calis-draft:x', 'not-ours']) sessionStorage.setItem(k, '1') })
  const file = await download(page, 'Save backup file')
  expect(file.name).toBe('calisthenics-backup-2026-12-30.json')
  await expect.poll(async () => (await saved<Settings>(page, 'settings'))[0]!.lastBackupAt).toBeGreaterThan(0)
  const before = await everything(page)
  expect(JSON.parse(file.text)).toMatchObject({ app: 'calisthenics', schemaVersion: 1 })

  await page.goto('#/more/erase')
  const erase = page.getByRole('button', { name: 'Erase everything' })
  await expect(erase).toBeDisabled()
  await page.getByLabel('Type ERASE to confirm').fill('erase')
  await erase.click()
  await expect(page.getByRole('button', { name: 'Get started' })).toBeVisible()
  for (const s of STORES) expect(await saved(page, s)).toEqual([])
  expect(await page.evaluate(() => Object.keys(sessionStorage))).toEqual(['not-ours'])

  await page.getByRole('button', { name: 'Get started' }).click()
  await picker(page).setInputFiles(asFile(file.name, file.text))
  await page.getByRole('button', { name: 'Replace with 2 sets from the file' }).click()
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
  expect(await everything(page)).toEqual(before)
})

test('restoring shows what will be replaced and offers to save the current data first', async ({ page }) => {
  await openApp(page, 'more/backup', data())
  await picker(page).setInputFiles(asFile('b.json', fileWith({ sets: [aSet('squat', 9, '2026-12-01')] })))
  const found = page.getByRole('region', { name: 'What is in this backup' })
  await expect(found.getByRole('row', { name: 'Sets 1 2' })).toBeVisible()
  await expect(found.getByRole('row', { name: 'Your routines 0 1' })).toBeVisible()
  await looksRight(page)
  expect((await download(page, 'Save current data first')).text).toContain('HYPERLINK')
  await found.getByRole('button', { name: 'Cancel' }).click()
  expect(await saved(page, 'sets')).toHaveLength(2)
})

test('bad files are refused in plain words and nothing changes', async ({ page }) => {
  await openApp(page, 'more/backup', data())
  const before = await everything(page)
  const cases: [string | Buffer, string][] = [
    ['', 'This file is empty.'],
    [Buffer.alloc(25 * 1024 * 1024 + 1, 32), 'larger than 25 MB'],
    ['{"app":"calisthenics",', 'not a readable backup'],
    [fileWith({}, { app: 'other' }), 'not a backup from this app'],
    [fileWith({}, { schemaVersion: 2 }), 'newer version of the app'],
    [fileWith({ sets: [aSet('squat', 1, '2026-12-01'), aSet('squat', 5000, '2026-12-01')] }), 'set number 2'],
  ]
  for (const [body, words] of cases) {
    await picker(page).setInputFiles(asFile('bad.json', body))
    await expect(page.getByRole('alert')).toContainText(words)
    await expect(page.getByRole('button', { name: /^Replace with/ })).toHaveCount(0)
  }
  expect(await everything(page)).toEqual(before)
})

test('a restore that fails part way leaves the old data in place', async ({ page }) => {
  await openApp(page, 'more/backup', data())
  const before = await everything(page)
  await picker(page).setInputFiles(asFile('b.json', fileWith({ sets: [1, 2, 3].map(n => aSet('squat', n, '2026-12-01')) })))
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    let calls = 0
    IDBObjectStore.prototype.put = function (...args) { if (++calls === 2) throw new DOMException('full', 'QuotaExceededError'); return put.apply(this, args) }
  })
  await page.getByRole('button', { name: 'Replace with 3 sets from the file' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'was not restored' })).toBeVisible()
  expect(await everything(page)).toEqual(before)
})

test('the spreadsheet cannot start a formula from a note', async ({ page }) => {
  await openApp(page, 'more/backup', data())
  const file = await download(page, 'Export CSV')
  expect(file.name).toBe('calisthenics-sets-2026-12-30.csv')
  expect(file.text.startsWith('\uFEFFlocal_day,utc_time,')).toBe(true)
  expect(file.text).toContain(',load_kg,')
  expect(file.text).toContain(`"'=HYPERLINK(""http://example.com"",""x"")"`)
  expect(file.text).not.toMatch(/(^|,)"?=/m)
  expect(file.text.trim().split('\r\n')).toHaveLength(3)
})

test('sharing counts as a backup only when it goes through', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { cancel: boolean; shared: string[] }
    w.cancel = true; w.shared = []
    navigator.canShare = () => true
    navigator.share = async d => { if (w.cancel) throw new DOMException('no', 'AbortError'); w.shared.push(d!.files![0]!.name) }
  })
  await openApp(page, 'more/backup', data())
  await page.getByRole('button', { name: 'Share backup' }).click()
  await page.evaluate(() => { (window as unknown as { cancel: boolean }).cancel = false })
  expect((await saved<Settings>(page, 'settings'))[0]!.lastBackupAt).toBe(0)
  await page.getByRole('button', { name: 'Share backup' }).click()
  await expect(page.getByRole('status')).toHaveText('Backup shared.')
  expect(await page.evaluate(() => (window as unknown as { shared: string[] }).shared)).toEqual(['calisthenics-backup-2026-12-30.json'])
  expect((await saved<Settings>(page, 'settings'))[0]!.lastBackupAt).toBeGreaterThan(0)
})

test('the backup reminder needs an old backup and ten newer sets', async ({ page }) => {
  const sets = Array.from({ length: 10 }, (_, i) => aSet('squat', i + 1, '2026-12-20'))
  await openApp(page, 'more', { sets: sets.slice(1) })
  await expect(page.getByRole('heading', { name: 'More' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Backup reminder' })).toHaveCount(0)
  await openApp(page, 'more', { sets })
  await page.getByRole('region', { name: 'Backup reminder' }).getByRole('link', { name: 'Back up now' }).click()
  await download(page, 'Save backup file')
  await page.goto('#/more')
  await expect(page.getByRole('heading', { name: 'More' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Backup reminder' })).toHaveCount(0)
})

test('settings and equipment are saved', async ({ page }) => {
  await openApp(page, 'more/settings')
  await page.getByRole('button', { name: 'lb', exact: true }).click()
  await page.getByRole('button', { name: 'Light' }).click()
  await page.getByRole('group', { name: 'Automatic rest' }).getByRole('button', { name: 'Off' }).click()
  await page.getByRole('button', { name: 'Rest seconds: more' }).click()
  await expect.poll(() => saved<Settings>(page, 'settings')).toMatchObject([{ units: 'lb', theme: 'light', autoRest: false, restSec: 105 }])
  await page.goto('#/more/equipment')
  await page.getByRole('checkbox', { name: 'Gym rings' }).check()
  await expect.poll(async () => (await saved<Settings>(page, 'settings'))[0]!.equipment).toEqual(['floor', 'wall', 'rings'])
})

test('clips can be saved for a program and cleared, and YouTube is said to be left out', async ({ page }) => {
  await openApp(page, 'more/storage')
  await expect(page.getByText('YouTube videos cannot be saved.')).toBeVisible()
  await page.getByLabel('What to save').selectOption('minimalist-20')
  await page.getByRole('button', { name: 'Save for offline' }).click()
  await expect(page.getByRole('status')).toContainText('ready to use with no connection')
  await expect(page.getByText(/^[1-9]\d* of \d+ exercises with an offline clip or drawing are saved/)).toBeVisible()
  await page.getByRole('button', { name: 'Clear saved clips' }).click()
  await expect(page.getByText(/^0 of \d+ exercises/)).toBeVisible()
})

test('legal pages are one tap from More, and every picture and video is credited', async ({ page }) => {
  await openApp(page, 'more')
  await expect(page.getByRole('link', { name: 'YouTube Terms of Service' })).toHaveAttribute('href', 'https://www.youtube.com/t/terms')
  await expect(page.getByRole('link', { name: 'Google Privacy Policy' })).toHaveAttribute('href', 'https://policies.google.com/privacy')
  await page.getByRole('link', { name: /^Privacy/ }).click()
  await expect(page.getByText('YouTube is contacted only after you tap')).toBeVisible()
  await page.goto('#/more/credits')
  const media = JSON.parse(readFileSync(new URL('../../content/media.json', import.meta.url), 'utf8')) as { attribution: string }[]
  await expect(page.locator('.credits li')).toHaveCount(media.length)
  for (const summary of await page.locator('summary').all()) await summary.click()
  await expect(page.getByText('Copyright (c) 2026 Anomaly')).toBeVisible()
  await expect(page.getByText(/Jason Miller/)).toBeVisible()
  await expect(page.getByText(/SIL OPEN FONT LICENSE/i).first()).toBeVisible()
  await looksRight(page)
  await page.goto('#/more/about')
  const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string }
  await expect(page.getByText(`Version ${version}`)).toBeVisible()
})

test('a running workout blocks erase, restore and a new starting point', async ({ page }) => {
  await openApp(page, 'exercise/wall-push-up')
  await page.getByRole('button', { name: /^Start \d/ }).click()
  await expect(page.getByText('Set 1 of 3')).toBeVisible()
  await page.goto('#/more/erase'); await expect(page.getByText('Finish or end your workout first.')).toBeVisible()
  await page.goto('#/more/baseline'); await expect(page.getByText('Finish or end your workout first.')).toBeVisible()
  await page.goto('#/more/backup')
  await picker(page).setInputFiles(asFile('b.json', fileWith({})))
  await page.getByRole('button', { name: 'Replace with 0 sets from the file' }).click()
  await expect(page.getByRole('alert')).toContainText('Finish or end your workout first')
  expect(await saved(page, 'live')).toHaveLength(1)
  // The floating way back never covers the last thing on a page.
  for (const [tab, title] of [['#/', /^Good /], ['#/progress', 'Progress'], ['#/more', 'More']] as const) {
    await page.goto(tab)
    await expect(page.getByRole('heading', { name: title, level: 1, exact: true })).toBeVisible()
    const back = page.getByRole('button', { name: 'Return to your workout' })
    await expect(back).toBeVisible()
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
    const lowest = await page.evaluate(() => Math.max(...[...document.querySelectorAll('main *')].map(e => e.getBoundingClientRect().bottom)))
    expect(lowest).toBeLessThanOrEqual((await back.boundingBox())!.y)
  }
})

for (const theme of ['dark', 'light'] as const) test(`every More page is readable and reachable, ${theme}`, async ({ page }) => {
  await openApp(page, 'more', { ...data(), settings: { theme } })
  await expect(page.getByRole('heading', { name: 'More' })).toBeVisible(); await looksRight(page)
  for (const [name, title] of [['settings', 'Settings'], ['equipment', 'My equipment'], ['baseline', 'Check my starting point again'], ['backup', 'Backup and export'], ['storage', 'Storage and offline'], ['privacy', 'Privacy'], ['safety', 'Safety'], ['about', 'About'], ['erase', 'Erase everything']] as const) {
    await page.goto(`#/more/${name}`); await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible(); await looksRight(page)
  }
})
