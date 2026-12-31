import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import type { SetLog, Settings } from '../../src/contract.ts'
import { LOOK } from '../../src/look.ts'
import { looksRight, openApp, saved, settle, test } from './helpers.ts'

interface Scene { id: string; title: string; panels: { alt: string; words: { as: string; text: string; sub?: string }[] }[] }
const scenes = JSON.parse(readFileSync(new URL('../../content/story.json', import.meta.url), 'utf8')) as Scene[]
const scene = (id: string) => scenes.find(s => s.id === id)!

const T0 = new Date('2026-12-30T10:00:00')
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' })
const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { name, level: 1 })
const settingsNow = async (page: Page) => (await saved<Settings>(page, 'settings'))[0]!
const anywhere = (page: Page) => page.getByRole('button', { name: /^Down\. Then up\./ })
const newcomer = { onboardedAt: 0, safetyAcceptedAt: 0 }

/** Every word of the scene is text on the page that can be read aloud, and every picture says what it shows. */
async function wordsAndPictures(page: Page, id: string) {
  const { panels } = scene(id)
  await expect(page.locator('.strip li')).toHaveCount(panels.length)
  expect(await page.locator('.strip canvas').evaluateAll(all => all.map(c => [c.getAttribute('role'), c.getAttribute('aria-label')]))).toEqual(panels.map(p => ['img', p.alt]))
  for (const p of panels) await expect(page.getByRole('img', { name: p.alt, exact: true })).toHaveCount(1)
  const spoken = await page.locator('.strip li').evaluateAll(all => all.map(li => { const copy = li.cloneNode(true) as HTMLElement; copy.querySelectorAll('[aria-hidden=true]').forEach(e => e.remove()); return copy.textContent ?? '' }))
  panels.forEach((p, i) => { for (const w of p.words) if (w.as !== 'sfx') for (const words of [w.text, w.sub]) if (words) expect(spoken[i]).toContain(words) })
  // and they can be seen once the reader gets to them
  for (const [i, p] of panels.entries()) {
    const li = page.locator('.strip li').nth(i)
    await li.locator('figure').evaluate(e => e.scrollIntoView({ block: 'center' }))
    for (let k = 0; k < p.words.length; k++) await expect(li.locator('.w').nth(k)).toHaveCSS('opacity', '1')
  }
}

test('the story reader shows real words and described pictures, and Skip goes on', async ({ page }) => {
  await page.goto('#/')
  await button(page, 'Begin').click()
  await expect(heading(page, scene('prologue').title)).toBeVisible()
  await wordsAndPictures(page, 'prologue')
  await page.evaluate(() => scrollTo(0, 0))
  await button(page, 'Skip to the push-up').click()
  await expect(heading(page, /^One push-up\./)).toBeFocused()
})

test('Skip on a later episode goes to the end of it, on the first choice', async ({ page }) => {
  // the drawn characters are slow without a graphics chip
  test.setTimeout(120_000)
  await openApp(page, 'story/stairs', { settings: { scenesRead: 1, look: LOOK } })
  await expect(heading(page, 'The stairs')).toBeVisible()
  await wordsAndPictures(page, 'stairs')
  await page.evaluate(() => scrollTo(0, 0))
  await button(page, 'Skip').click()
  await expect(button(page, 'Fight The Slab')).toBeFocused()
  await expect(button(page, 'Fight The Slab')).toBeInViewport()
  await expect(button(page, 'Later')).toBeInViewport()
  expect((await settingsNow(page)).scenesRead).toBe(1)
  await button(page, 'Later').click()
  await expect(page.getByRole('region', { name: 'Story' })).toBeVisible()
  expect((await settingsNow(page)).scenesRead).toBe(2)
})

/** The first painting of the story, as it is drawn now. */
const picture = (page: Page) => page.locator('.strip canvas').first().evaluate((c: HTMLCanvasElement) => c.toDataURL())
for (const motion of ['reduce', 'no-preference'] as const) test(`the story ${motion === 'reduce' ? 'holds still for somebody who wants no motion' : 'moves for everybody else'}`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: motion })
  await page.goto('#/')
  await button(page, 'Begin').click()
  const first = page.locator('.strip li').first()
  await first.locator('figure').evaluate(e => e.scrollIntoView({ block: 'center' }))
  await expect(first).toHaveClass(/drawn/)
  // a balloon further down, not yet reached: it waits lower down only when it is going to slide up
  await expect(page.locator('.strip li').last().locator('.w').first()).toHaveCSS('transform', motion === 'reduce' ? 'none' : 'matrix(1, 0, 0, 1, 0, 12)')
  const before = await picture(page)
  await page.waitForTimeout(800)
  if (motion === 'reduce') expect(await picture(page)).toBe(before)
  else expect(await picture(page)).not.toBe(before)
})

test('the first push-up logs exactly one rep, however often the screen is tapped', async ({ page }) => {
  await openApp(page, '', { settings: newcomer })
  await button(page, 'Begin').click(); await button(page, 'Skip to the push-up').click()
  await page.getByRole('radio', { name: /^Wall push-up/ }).check()
  await button(page, 'I am down and ready').click()
  // Back from the floor keeps the way that was picked
  await button(page, 'Back').click()
  await expect(page.getByRole('radio', { name: /^Wall push-up/ })).toBeChecked()
  await button(page, 'I am down and ready').click()
  await expect(anywhere(page)).toBeVisible()
  expect(await saved(page, 'sets')).toEqual([])
  // a tap in the top corner, far from the words: the whole screen is the button
  await page.mouse.click(360, 120)
  await page.mouse.click(360, 120)
  await expect(page.getByRole('button', { name: 'Get up' })).toBeVisible()
  await expect(page.getByText('...One.')).toBeVisible()
  const sets = await saved<SetLog>(page, 'sets')
  expect(sets).toHaveLength(1)
  expect(sets[0]).toMatchObject({ sessionId: 'prologue', exerciseId: 'wall-push-up', measure: 'Reps', value: 1 })
})

test('skipping the first push-up logs nothing and never says it was done', async ({ page }) => {
  await openApp(page, '', { settings: newcomer })
  await button(page, 'Begin').click(); await button(page, 'Skip to the push-up').click()
  await button(page, 'Skip the push-up').click()
  await expect(page.getByText('Get up when you are ready.')).toBeVisible()
  await expect(page.getByText('...One.')).toHaveCount(0)
  expect(await saved(page, 'sets')).toEqual([])
})

test('the character that is made is saved and is still there after the app is closed', async ({ page }) => {
  await openApp(page, '', { settings: newcomer })
  await button(page, 'Begin').click(); await button(page, 'Skip to the push-up').click(); await button(page, 'Skip the push-up').click(); await button(page, 'Next').click()
  await button(page, 'Tall').click()
  await button(page, 'Hair').click(); await button(page, 'Afro').click(); await button(page, 'Hair colour 9').click()
  await button(page, 'Clothes').click(); await button(page, 'Top 3').click()
  await button(page, 'This is me').click()
  await expect(heading(page, 'Safety')).toBeVisible()
  const made = { hair: 'afro', hairColour: '#b3203a', top: '#7d1f2e', skin: '#70422a', eyes: '#ffc04a', height: .8 }
  expect((await settingsNow(page)).look).toMatchObject(made)
  await page.reload()
  await expect(heading(page, 'Safety')).toBeVisible()
  expect((await settingsNow(page)).look).toMatchObject(made)
  await button(page, 'Back').click()
  await button(page, 'Hair').click()
  await expect(button(page, 'Afro')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Hair colour 9')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Clothes').click()
  await expect(button(page, 'Top 3')).toHaveAttribute('aria-pressed', 'true')
})

/** A player who has read both episodes, standing in front of the first Keeper. */
async function beforeTheFight(page: Page) {
  await page.clock.install({ time: T0 })
  // no set is saved yet, so nothing has landed on the Keeper
  await openApp(page, '', { settings: { scenesRead: 2, look: LOOK } })
  await page.getByRole('region', { name: 'Story' }).getByRole('button', { name: 'Fight The Slab' }).click()
  await expect(page.getByRole('progressbar', { name: 'The Slab: health left' })).toBeVisible()
}
const health = (page: Page) => page.locator('.foe-hud span')
/** Finishes sets and passes rests until `n` sets are saved in the fight. */
async function fightUntil(page: Page, n: number) {
  const inFight = async () => (await saved<SetLog>(page, 'sets')).length
  for (let i = 0; i < 80 && await inFight() < n; i++) {
    // past the guard against a double tap
    await page.clock.fastForward(500)
    const done = button(page, 'Complete set'), skip = button(page, 'Skip'), had = await inFight()
    if (await done.isVisible() && await done.isEnabled()) { await done.click(); await expect.poll(inFight).toBeGreaterThan(had) }
    else await skip.first().click()
  }
  expect(await inFight()).toBe(n)
}

test('a whole fight takes the Slab to nothing, it says its piece, and its gift is kept', async ({ page }) => {
  test.setTimeout(150_000)
  await beforeTheFight(page)
  await expect(health(page)).toHaveText('120 / 120')
  await fightUntil(page, 1)
  // a move it is weak to lands harder
  await expect(health(page)).toHaveText('105 / 120')
  await fightUntil(page, 2)
  await expect(health(page)).toHaveText('95 / 120')
  await fightUntil(page, 8)
  await expect(health(page)).toHaveText('15 / 120')
  expect((await settingsNow(page)).freed).toEqual([])
  await fightUntil(page, 9)

  await expect(heading(page, 'The Slab is on its knees')).toBeVisible()
  await expect.poll(async () => (await settingsNow(page)).freed).toEqual(['2026-12-30'])
  expect((await settingsNow(page)).relic).toBe('')
  await button(page, 'Go to it').click()
  await expect(heading(page, scene('free-slab').title)).toBeVisible()
  await expect(page.getByText('Is everybody out?')).toHaveCount(1)
  await button(page, 'Put them on').click()
  await expect(heading(page, 'Workout done')).toBeVisible()
  await expect.poll(async () => (await settingsNow(page)).relic).toBe('docker-guards')
  expect((await settingsNow(page)).freed).toEqual(['2026-12-30'])
  await button(page, 'Finish').click()
  await expect(page.getByRole('region', { name: 'Story' })).toContainText('Something is coming')
  await expect.poll(() => saved(page, 'sessions')).toMatchObject([{ status: 'Done' }])
})

test('the duck and its counter play through several reps without a fault', async ({ page }) => {
  await beforeTheFight(page)
  await expect(page.getByRole('heading', { name: 'Duck under' })).toBeVisible()
  await page.waitForTimeout(9_000)   // two whole reps of the moving picture; the shared check fails on any error it throws
  await expect(button(page, 'Complete set')).toBeVisible()
})

test('ending the fight early saves it as stopped at once and still shows the last page', async ({ page }) => {
  await beforeTheFight(page)
  await fightUntil(page, 1)
  await button(page, 'End').click()
  await button(page, 'End workout').click()
  // saved and closed before anything else is pressed
  await expect.poll(() => saved(page, 'sessions')).toMatchObject([{ status: 'Stopped' }])
  expect(await saved(page, 'live')).toEqual([])
  await expect(heading(page, 'Workout done')).toBeVisible()
  await expect(page.getByText('1 set saved.')).toBeVisible()
  await settle(page); await looksRight(page)
  await page.getByLabel('Note about this workout').fill('Had to stop')
  await button(page, 'Finish').click()
  await expect(page.getByRole('region', { name: 'Story' })).toBeVisible()
  await expect.poll(() => saved(page, 'sessions')).toMatchObject([{ status: 'Stopped', note: 'Had to stop' }])
  expect((await settingsNow(page)).freed).toEqual([])
})
