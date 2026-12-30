import { readFileSync, readdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import type { Exercise, Program } from '../../src/contract.ts'
import { aSet, looksRight, openApp, saved } from './helpers.ts'

const dir = new URL('../../content/exercises/', import.meta.url)
const ALL = readdirSync(dir).filter(f => f.endsWith('.json')).flatMap(f => JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as Exercise[])

const cards = (page: Page) => page.locator('.card')
const names = (page: Page) => page.locator('.card b').allTextContents()
const quick = (page: Page, name: string) => page.getByRole('group', { name: 'Quick filters' }).getByRole('button', { name, exact: true })
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Filters' })
const openFilters = (page: Page) => page.getByRole('button', { name: /^Filters/ }).click()
const clearAll = (page: Page) => page.getByRole('group', { name: 'Active filters' }).getByRole('button', { name: 'Clear all' }).click()

test('all 60 are listed by category, and search forgives spelling', async ({ page }) => {
  await openApp(page, 'library')
  await expect(cards(page)).toHaveCount(60)
  await expect(page.locator('.group h2')).toHaveText([/Push\s+12/, /Pull\s+9/, /Core\s+10/, /Legs\s+11/, /Skills\s+10/, /Mobility\s+8/])
  const box = page.getByRole('searchbox', { name: 'Search exercises' })
  const found: string[][] = []
  for (const spelling of ['push up', 'pushup', 'Push-Up']) { await box.fill(spelling); await expect(page.locator('.group h2')).toHaveText([/Best matches/]); found.push(await names(page)) }
  expect(found[1]).toEqual(found[0]); expect(found[2]).toEqual(found[0])
  expect(found[0]).toContain('Full push-up')
  await box.fill('zzzz')
  await expect(page.getByRole('heading', { name: 'Nothing matches' })).toBeVisible()
  await page.getByRole('button', { name: 'Show all exercises' }).click()
  await expect(cards(page)).toHaveCount(60)
})

test('every filter narrows the list, shows a chip and can be removed', async ({ page }) => {
  await openApp(page, 'library', { favourites: [{ id: 'plank', atMs: 1 }] })
  const count = (f: (e: Exercise) => boolean) => ALL.filter(f).length

  await quick(page, 'Legs').click(); await expect(cards(page)).toHaveCount(11)
  await page.getByRole('button', { name: 'Remove filter: Legs' }).click(); await expect(cards(page)).toHaveCount(60)

  await openFilters(page); await sheet(page).getByRole('button', { name: 'Chest', exact: true }).click()
  await sheet(page).getByRole('button', { name: /^Show \d+/ }).click()
  await expect(cards(page)).toHaveCount(count(e => e.muscles.primary.includes('Chest')))
  await expect(page.getByRole('button', { name: /^Filters/ })).toHaveText('Filters1')
  await clearAll(page); await expect(cards(page)).toHaveCount(60)

  await openFilters(page); await sheet(page).getByRole('button', { name: 'Rings', exact: true }).click()
  await expect(sheet(page).getByRole('button', { name: 'Show 3' })).toBeVisible()
  await sheet(page).getByRole('button', { name: 'Close' }).click(); await clearAll(page)

  await openFilters(page); await sheet(page).getByLabel('Lowest level').selectOption('8'); await sheet(page).getByLabel('Highest level').selectOption('8')
  await sheet(page).getByRole('button', { name: 'Close' }).click()
  await expect(cards(page)).toHaveCount(count(e => e.level === 8)); await clearAll(page)

  await openFilters(page); await sheet(page).getByLabel('Skill path to').selectOption('push-up')
  await sheet(page).getByRole('button', { name: 'Close' }).click()
  await expect.poll(() => names(page)).toEqual(['Wall push-up', 'Incline push-up', 'Knee push-up', 'Full push-up'])
  await page.getByRole('button', { name: 'Remove filter: Path to Full push-up' }).click(); await expect(cards(page)).toHaveCount(60)

  await quick(page, 'Favourites').click(); await expect.poll(() => names(page)).toEqual(['Plank'])
  await openFilters(page); await sheet(page).getByRole('button', { name: 'Clear all' }).click(); await expect(sheet(page).getByRole('button', { name: 'Show 60' })).toBeVisible()
})

test('ready for me depends on the equipment you own', async ({ page }) => {
  await openApp(page, 'library')
  await quick(page, 'Ready for me').click()
  await expect(page.getByRole('link', { name: /Wall push-up/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Dead hang/ })).toHaveCount(0)
  await openApp(page, 'library', { settings: { equipment: ['floor', 'wall', 'pull-up-bar'] } })
  await expect(quick(page, 'Ready for me')).toHaveAttribute('aria-pressed', 'true') // the choice lasts as long as the tab
  await expect(page.getByRole('link', { name: /Dead hang/ })).toBeVisible()
})

test('a level whose equipment you lack is waived', async ({ page }) => {
  await openApp(page, 'library', { sets: [1, 2, 3].map(n => aSet('wall-push-up', 15, '2026-03-04', { atMs: n })) })
  await quick(page, 'Ready for me').click()
  await expect(page.getByRole('link', { name: /Knee push-up/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Incline push-up/ })).toHaveCount(0)
})

test('Back returns to the same search, filters and place in the list', async ({ page }) => {
  await openApp(page, 'library')
  await quick(page, 'Push').click(); await quick(page, 'Legs').click()
  await page.getByRole('searchbox').fill('s')
  const card = page.getByRole('link', { name: /Nordic curl/ })
  await card.scrollIntoViewIfNeeded()
  const before = await page.evaluate(() => scrollY), list = await names(page)
  expect(before).toBeGreaterThan(200)
  await card.click()
  await expect(page.getByRole('heading', { level: 1, name: 'Nordic curl' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('searchbox')).toHaveValue('s')
  await expect(quick(page, 'Legs')).toHaveAttribute('aria-pressed', 'true')
  expect(await names(page)).toEqual(list)
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(before)
})

test('favourites are saved and survive a reload', async ({ page }) => {
  await openApp(page, 'library')
  const star = page.getByRole('button', { name: 'Favourite Plank', exact: true })
  await star.click(); await expect(star).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await saved(page, 'favourites')).map(f => f.id)).toEqual(['plank'])
  await page.reload(); await expect(star).toHaveAttribute('aria-pressed', 'true')
  await star.click(); await expect.poll(async () => (await saved(page, 'favourites')).length).toBe(0)
})

for (const category of ['push', 'pull', 'core', 'legs', 'skill', 'mobility']) test(`every ${category} exercise page opens complete and without errors`, async ({ page }) => {
  const errors: string[] = []
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', e => errors.push(e.message))
  await openApp(page, 'library')
  await expect(cards(page)).toHaveCount(60) // the app is up and listening for the address to change
  const list = ALL.filter(e => e.category === category)
  expect(list.length).toBeGreaterThan(0)
  for (const e of list) {
    await page.evaluate(id => { location.hash = `/exercise/${id}` }, e.id)
    await expect(page.getByRole('heading', { level: 1, name: e.name, exact: true })).toBeVisible()
    await expect(page.getByText(e.safety[0]!, { exact: true })).toBeVisible()
    await expect(page.locator('.media')).toBeVisible()
    await expect(page.locator('.actions').getByText(e.requires.length ? /^(Start \d+ x \d+|First: )/ : /^Start \d+ x \d+/)).toBeVisible()
    const text = await page.locator('main').textContent() ?? ''
    for (const part of [...e.setup, ...e.steps, e.breathing, ...e.readyCheck, ...e.mistakes.map(m => m.fix)]) expect(text, `${e.id}: ${part}`).toContain(part)
    expect(text, e.id).not.toMatch(/undefined|NaN|\[object|null/)
  }
  expect(errors).toEqual([])
})

test('an unknown exercise has a friendly page with a way back', async ({ page }) => {
  await openApp(page, 'exercise/flying')
  await expect(page.getByRole('heading', { name: 'We do not have that exercise' })).toBeVisible()
  await page.getByRole('link', { name: 'Open the library' }).click()
  await expect(cards(page)).toHaveCount(60)
})

test('a locked exercise says what is missing, can be trained anyway, and that can be undone', async ({ page }) => {
  await openApp(page, 'exercise/diamond-push-up')
  const locked = page.getByRole('region', { name: 'Locked' })
  await expect(locked.getByRole('link', { name: 'Full push-up' })).toBeVisible()
  await page.getByRole('button', { name: 'Train anyway' }).click()
  await page.getByRole('button', { name: 'Not yet' }).click()
  expect(await saved(page, 'overrides')).toHaveLength(0)
  await page.getByRole('button', { name: 'Train anyway' }).click()
  await page.getByRole('button', { name: 'Yes, train it' }).click()
  await expect(locked).toHaveCount(0)
  await expect(page.locator('header .state-Training')).toBeVisible()
  expect(await saved(page, 'overrides')).toMatchObject([{ exerciseId: 'diamond-push-up', state: 'Training', reason: 'User' }])
  await page.reload()
  await page.getByRole('button', { name: 'Undo train anyway' }).click()
  await expect(page.locator('header .state-Locked')).toBeVisible()
  expect(await saved(page, 'overrides')).toHaveLength(0)
})

test('a locked exercise cannot be started until you choose to train it anyway', async ({ page }) => {
  await openApp(page, 'exercise/wall-handstand-push-up')
  await expect(page.locator('.actions')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Start/ })).toHaveCount(0)
  const first = page.locator('.actions').getByRole('link', { name: /^First: / })
  const name = (await first.textContent())!.replace('First: ', '')
  await page.getByRole('button', { name: 'Train anyway' }).click()
  await page.getByRole('button', { name: 'Yes, train it' }).click()
  await expect(page.getByRole('button', { name: /^Start \d+ x \d+/ })).toBeVisible()
  await page.getByRole('button', { name: 'Undo train anyway' }).click()
  await first.click()
  await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible()
})

test('with nothing logged, Start uses the starting target and not the full standard', async ({ page }) => {
  await openApp(page, 'exercise/wall-push-up')
  const words = await page.getByRole('region', { name: 'Next step' }).textContent()
  const target = /stop at (\d+) reps/.exec(words!)![1]
  expect(Number(target)).toBeLessThan(ALL.find(e => e.id === 'wall-push-up')!.mastery.target)
  await expect(page.getByRole('button', { name: `Start 3 x ${target} reps` })).toBeVisible()
})

test('a running workout is never replaced from an exercise page', async ({ page }) => {
  await openApp(page, 'exercise/wall-push-up')
  await page.getByRole('button', { name: /^Start/ }).click()
  await page.getByRole('button', { name: 'Complete set' }).click()
  const [before] = await saved<{ sessionId: string }>(page, 'live')
  await page.goto('#/exercise/squat')
  await expect(page.getByRole('heading', { level: 1, name: 'Bodyweight squat' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Start/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Return to your workout' })).toHaveCount(1)
  await expect(page.locator('.resume')).toHaveCount(0) // nothing floats over the player
  await page.getByRole('button', { name: 'Return to your workout' }).click()
  await expect(page.getByRole('heading', { name: 'Rest' })).toBeVisible()
  expect((await saved<{ sessionId: string }>(page, 'live'))[0]!.sessionId).toBe(before!.sessionId)
})

test('three good sets master it and point to the next step', async ({ page }) => {
  await openApp(page, 'exercise/push-up', { sets: [1, 2, 3].map(n => aSet('push-up', 12, '2026-03-04', { atMs: Date.parse('2026-03-04T10:00:00') + n })) })
  await expect(page.locator('header .state-Mastered')).toBeVisible()
  await expect(page.locator('header').getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100')
  const next = page.getByRole('region', { name: 'Next step' })
  await expect(next).toContainText('You have mastered this one, so move on to')
  await expect(next.getByRole('link')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Start 3 x 12 reps' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Ready to progress' })).toContainText('12 reps, 12 reps, 12 reps')
  await expect(page.getByRole('region', { name: 'Your history' })).toContainText('4 Mar 2026')
})

/** Opened early, the way "Train anyway" saves it. */
const opened = (exerciseId: string) => [{ exerciseId, state: 'Training' as const, atMs: 1, reason: 'User' as const }]

test('Start follows the suggestion once there is history, and only three sessions are listed', async ({ page }) => {
  const sets = ['2026-03-02', '2026-03-04', '2026-03-06', '2026-03-09'].flatMap(day => [1, 2, 3].map(n => aSet('push-up', 8, day, { atMs: Date.parse(`${day}T10:00:00`) + n })))
  await openApp(page, 'exercise/push-up', { sets, overrides: opened('push-up') })
  await expect(page.getByRole('button', { name: 'Start 3 x 9 reps' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Next step' })).toContainText('aim for 9 reps a set')
  await expect(page.locator('.past li')).toHaveCount(3)
  await expect(page.locator('.past li').first()).toContainText('9 Mar 2026')
})

test('the best session is the one that came closest, not the one with the most reps', async ({ page }) => {
  const close = [12, 12, 10].map((v, n) => aSet('push-up', v, '2026-03-02', { atMs: Date.parse('2026-03-02T10:00:00') + n }))
  const many = Array.from({ length: 10 }, (_, n) => aSet('push-up', 5, '2026-03-04', { atMs: Date.parse('2026-03-04T10:00:00') + n }))
  await openApp(page, 'exercise/push-up', { sets: [...close, ...many] })
  const ready = page.getByRole('region', { name: 'Ready to progress' })
  await expect(ready).toContainText('12 reps, 12 reps, 10 reps')
  await expect(ready.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '94')
})

test('slowing down a mastered pull keeps the way up first', async ({ page }) => {
  await openApp(page, 'exercise/muscle-up', { sets: [1, 2, 3].map(n => aSet('muscle-up', 3, '2026-03-04', { atMs: Date.parse('2026-03-04T10:00:00') + n })), settings: { equipment: ['floor', 'wall', 'pull-up-bar'] } })
  await expect(page.getByRole('region', { name: 'Next step' })).toContainText(/slow it down: 3 sets of 3 reps, 1 s up, then .*3 s down/)
  await page.getByRole('button', { name: /^Start 3 x 3/ }).click()
  await expect(page.getByText('Set 1 of 3')).toBeVisible()
  const [live] = await saved<{ session: { steps: { kind: string; tempo: unknown }[] } }>(page, 'live')
  expect(live!.session.steps.find(s => s.kind === 'Work')!.tempo).toMatchObject({ down: 3, upFirst: true })
})

test('skin the cat has no tempo, even once it is mastered with nothing harder open', async ({ page }) => {
  await openApp(page, 'exercise/skin-the-cat', { sets: [1, 2, 3].map(n => aSet('skin-the-cat', 5, '2026-03-04', { atMs: Date.parse('2026-03-04T10:00:00') + n })), settings: { equipment: ['floor', 'wall', 'rings'] } })
  await expect(page.getByRole('region', { name: 'Next step' })).toContainText('keep it at 3 sets of 5 reps')
  await page.getByRole('button', { name: /^Start 3 x 5/ }).click()
  await expect(page.getByText('Set 1 of 3')).toBeVisible()
  const [live] = await saved<{ session: { steps: { kind: string; tempo: unknown }[] } }>(page, 'live')
  expect(live!.session.steps.find(s => s.kind === 'Work')!.tempo).toBeNull()
})

test('on a phone the Start button stays in reach below the video, and never over it', async ({ page }) => {
  await openApp(page, 'exercise/diamond-push-up', { overrides: opened('diamond-push-up') })
  const start = page.getByRole('button', { name: /^Start/ })
  await expect(page.locator('.actions')).toBeAttached() // drawn, so the page is tall enough to scroll
  for (const to of [500, 900, 1400]) {
    await page.evaluate(y => scrollTo(0, y), to)
    await expect(start).toBeInViewport({ ratio: 1 })
    expect((await start.boundingBox())!.y).toBeGreaterThan(844 * 2 / 3)
    expect(await page.evaluate(() => { const bar = document.querySelector('.actions')!.getBoundingClientRect(), media = document.querySelector('.media')!.getBoundingClientRect(); return bar.top >= media.bottom })).toBe(true)
  }
})

test('adds a block to one of your own workouts', async ({ page }) => {
  await openApp(page, 'exercise/plank')
  await expect(page.getByRole('button', { name: 'Add to a workout' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'make one in the builder' })).toHaveAttribute('href', '#/builder')
  const routine: Program = { id: 'mine', name: 'My plan', goal: '', level: 1, daysPerWeek: 2, equipment: ['floor'], days: [{ name: 'Day A', blocks: [] }, { name: 'Day B', blocks: [] }] }
  await openApp(page, 'exercise/plank', { routines: [routine] })
  await page.getByRole('button', { name: 'Add to a workout' }).click()
  await page.getByRole('button', { name: 'Day B' }).click()
  await expect(page.getByRole('status')).toHaveText('Added to My plan, Day B.')
  const [row] = await saved<Program>(page, 'routines')
  expect(row!.days[0]!.blocks).toHaveLength(0)
  expect(row!.days[1]!.blocks).toMatchObject([{ kind: 'Straight', items: [{ exerciseId: 'plank', measure: 'Seconds' }] }])
})

for (const theme of ['dark', 'light'] as const) test(`library, filters and a locked exercise are readable and reachable, ${theme}`, async ({ page }) => {
  await openApp(page, 'library', { settings: { theme } })
  await expect(cards(page)).toHaveCount(60); await looksRight(page)
  await openFilters(page); await expect(sheet(page)).toBeVisible(); await looksRight(page)
  await openApp(page, 'exercise/muscle-up', { settings: { theme }, sets: [aSet('push-up', 5, '2026-03-04')] })
  await expect(page.getByRole('region', { name: 'Locked' })).toBeVisible(); await looksRight(page)
  await openApp(page, 'exercise/flying', { settings: { theme } })
  await expect(page.getByRole('heading', { name: 'We do not have that exercise' })).toBeVisible(); await looksRight(page)
})
