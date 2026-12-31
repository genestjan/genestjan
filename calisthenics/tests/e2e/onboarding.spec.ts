import { expect, type Locator, type Page } from '@playwright/test'
import type { Override, SetLog, Settings } from '../../src/contract.ts'
import { aSet, firstLaunch, looksRight, openApp, saved, settle, test } from './helpers.ts'

/** Moves focus with the Tab key alone until it reaches the target. */
async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 60; i++) {
    if (await target.evaluate(e => e === document.activeElement)) return
    await page.keyboard.press('Tab')
  }
  throw new Error('The keyboard never reached it')
}
async function press(page: Page, target: Locator, key = 'Enter') { await tabTo(page, target); await page.keyboard.press(key) }
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' })
const heading = (page: Page, name: string) => page.getByRole('heading', { name, level: 1 })
const tick = (page: Page) => page.getByRole('checkbox', { name: 'I have read this and I accept it' })
const settingsNow = async (page: Page) => (await saved<Settings>(page, 'settings'))[0]
const floor = (page: Page) => page.getByRole('heading', { name: /^One push-up\./, level: 1 })
const title = (page: Page) => page.locator('.title-page h1')
/** The reader's place must be somewhere on the new page, never lost on the page body. */
const focusIsOnThePage = (page: Page, where: string) => expect.soft.poll(() => page.evaluate(() => !!document.activeElement?.closest('main')), `focus is on the page: ${where}`).toBe(true)
/** Nothing may count as accepted or finished yet. */
async function notAccepted(page: Page) {
  const s = await settingsNow(page)
  expect(s?.safetyAcceptedAt ?? 0).toBe(0); expect(s?.onboardedAt ?? 0).toBe(0)
}

test('the whole first launch works from the keyboard, and nothing is skipped silently', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('#/')
  await expect(heading(page, 'The sky fell seven years ago. It never went back up.')).toBeVisible()
  await focusIsOnThePage(page, 'begin')
  await press(page, button(page, 'Sound is on'))
  await expect.poll(async () => (await settingsNow(page))?.sound).toBe(false)
  await press(page, button(page, 'Begin'))

  await expect(heading(page, 'Get up')).toBeVisible()
  await focusIsOnThePage(page, 'story')
  await press(page, button(page, 'Get up'))

  await expect(floor(page)).toBeFocused()
  await expect(page.getByText('Stop if anything hurts.')).toBeVisible()
  // one stop for the Tab key in a group of choices; the arrows move inside it
  await tabTo(page, page.getByRole('radio', { name: /^Knee push-up/ }))
  await page.keyboard.press('ArrowUp')
  await expect(page.getByRole('radio', { name: /^Full push-up/ })).toBeChecked()
  await press(page, button(page, 'I am down and ready'))

  await expect(page.getByRole('button', { name: /^Down\. Then up\./ })).toBeVisible()
  await focusIsOnThePage(page, 'push-up')
  expect(await saved(page, 'sets')).toEqual([])
  await press(page, page.getByRole('button', { name: /^Down\. Then up\./ }))

  await expect(page.getByText('...One.')).toBeVisible()
  await focusIsOnThePage(page, 'title')
  await press(page, button(page, 'Next'))

  await expect(heading(page, 'Who are you?')).toBeFocused()
  await press(page, button(page, 'Strong'))
  await press(page, button(page, 'This is me'))

  await expect(heading(page, 'Safety')).toBeFocused()
  await expect(page.getByText('This app is not medical advice.')).toBeVisible()
  await press(page, button(page, 'Next'))
  await expect(page.getByRole('alert')).toContainText('Tick the box')
  await expect(heading(page, 'Safety')).toBeVisible()
  await press(page, tick(page), 'Space')
  await notAccepted(page)
  await press(page, button(page, 'Next'))

  await expect(heading(page, 'What you can do now')).toBeFocused()
  await press(page, button(page, 'Go down the stairs'))
  await expect(page.getByRole('alert')).toContainText('Full push-ups in a row, Seconds you can hold a plank, Squats in a row')
  for (const [label, value] of [['Full push-ups in a row', '13'], ['Squats in a row', '20']] as const) {
    await tabTo(page, page.getByRole('spinbutton', { name: label })); await page.keyboard.type(value)
  }
  await press(page, page.getByRole('checkbox', { name: "I don't know: Seconds you can hold a plank" }), 'Space')
  await notAccepted(page)
  await press(page, button(page, 'Go down the stairs'))

  await expect(heading(page, 'The stairs')).toBeVisible()
  await focusIsOnThePage(page, 'stairs')
  await expect(button(page, 'Fight The Slab')).toBeVisible()
  await press(page, button(page, 'Later'))

  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Story' })).toBeVisible()
  await expect(button(page, 'Start Absolute Beginner Full Body, Day A')).toBeVisible()
  const s = (await settingsNow(page))!
  expect(s).toMatchObject({ theme: 'dark', sound: false, scenesRead: 2 })
  expect(s.look).toMatchObject({ hair: 'swept', hairColour: '#3a2418' })
  expect(s.onboardedAt).toBeGreaterThan(0); expect(s.safetyAcceptedAt).toBeGreaterThan(0)
  const marks = await saved<Override>(page, 'overrides')
  expect(marks.map(o => o.exerciseId).sort()).toEqual(['push-up', 'squat'])
  expect(marks.every(o => o.state === 'Mastered' && o.reason === 'Baseline')).toBe(true)
  expect(await saved<SetLog>(page, 'sets')).toMatchObject([{ sessionId: 'prologue', exerciseId: 'push-up', value: 1 }])
})

/** From a fresh start to the character maker, without the push-up. */
async function toMaker(page: Page) {
  await button(page, 'Begin').click()
  await button(page, 'Skip to the push-up').click()
  await button(page, 'Skip the push-up').click()
  await button(page, 'Next').click()
  await expect(heading(page, 'Who are you?')).toBeVisible()
}

test('three questions are asked, and Back keeps every answer', async ({ page }) => {
  await page.goto('#/')
  await toMaker(page)
  await button(page, 'Strong').click()
  await button(page, 'This is me').click()
  await tick(page).check()
  await button(page, 'Next').click()
  await expect(page.getByRole('spinbutton')).toHaveCount(3)
  await page.getByRole('spinbutton', { name: 'Full push-ups in a row' }).fill('7')
  await page.getByRole('checkbox', { name: "I don't know: Seconds you can hold a plank" }).check()
  await page.getByRole('spinbutton', { name: 'Squats in a row' }).fill('31')
  await button(page, 'Back').click()
  await expect(tick(page)).toBeChecked()
  await button(page, 'Back').click()
  await button(page, 'Hair').click()
  await expect(button(page, 'Swept back')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'This is me').click()
  await expect(tick(page)).toBeChecked()
  await button(page, 'Next').click()
  await expect(page.getByRole('spinbutton', { name: 'Full push-ups in a row' })).toHaveValue('7')
  await expect(page.getByRole('spinbutton', { name: 'Squats in a row' })).toHaveValue('31')
  await expect(page.getByRole('checkbox', { name: "I don't know: Seconds you can hold a plank" })).toBeChecked()
  await notAccepted(page)
})

test('the privacy page and the YouTube terms are there before anything is accepted', async ({ page }) => {
  await page.goto('#/')
  const reachable = async () => {
    await expect(page.getByRole('link', { name: 'YouTube Terms of Service' })).toHaveAttribute('href', 'https://www.youtube.com/t/terms')
    await button(page, 'Privacy').click()
    const sheet = page.getByRole('dialog', { name: 'Privacy' })
    await expect(sheet.getByRole('link', { name: 'Google Privacy Policy' })).toHaveAttribute('href', 'https://policies.google.com/privacy')
    await sheet.getByRole('button', { name: 'Close' }).click()
    await expect(sheet).toHaveCount(0)
    await notAccepted(page)
  }
  // on the very first page
  await reachable()
  // and again beside the box that accepts
  await toMaker(page)
  await button(page, 'This is me').click()
  await reachable()
  await tick(page).check()
  await reachable()
  await expect(tick(page)).toBeChecked()
})

test('nothing opens before the first launch is done, and the story opens only after everything is saved', async ({ page }) => {
  await page.goto('#/exercise/wall-push-up')
  await expect(button(page, 'Begin')).toBeVisible()
  await page.goto('#/')
  await firstLaunch(page)
  const s = (await settingsNow(page))!
  expect(s.onboardedAt).toBeGreaterThan(0); expect(s.safetyAcceptedAt).toBeGreaterThan(0); expect(s.look).not.toBeNull()
  await page.goto('#/exercise/wall-push-up')
  await expect(page.getByRole('heading', { name: 'Wall push-up' })).toBeVisible()
})

test('closing the app part way comes back to the right place', async ({ page }) => {
  await page.goto('#/')
  const begin = button(page, 'Begin')
  await begin.click()
  await expect(heading(page, 'Get up')).toBeVisible()
  await page.reload(); await expect(begin).toBeVisible()
  await begin.click(); await button(page, 'Skip to the push-up').click()
  await expect(floor(page)).toBeVisible()
  await page.reload(); await expect(begin).toBeVisible()

  await begin.click(); await button(page, 'Skip to the push-up').click()
  await button(page, 'I am down and ready').click()
  await page.getByRole('button', { name: /^Down\. Then up\./ }).click()
  await expect.poll(async () => (await saved(page, 'sets')).length).toBe(1)
  // closed while still getting up: the rep is kept and the title comes next
  await page.reload()
  await expect(page.getByText('...One.')).toBeVisible()
  await expect(title(page)).toBeVisible()
  await expect.poll(async () => (await settingsNow(page))?.scenesRead).toBe(1)
  await page.reload(); await expect(heading(page, 'Who are you?')).toBeVisible()

  await button(page, 'This is me').click()
  await expect(heading(page, 'Safety')).toBeVisible()
  await page.reload(); await expect(heading(page, 'Safety')).toBeVisible()
  await tick(page).check(); await button(page, 'Next').click()
  await expect(heading(page, 'What you can do now')).toBeVisible()
  // the tick was not saved, so it is asked again
  await page.reload()
  await expect(heading(page, 'Safety')).toBeVisible()
  await expect(tick(page)).not.toBeChecked()
  await notAccepted(page)
  expect(await saved(page, 'sets')).toHaveLength(1)

  await tick(page).check(); await button(page, 'Next').click()
  for (const box of await page.getByRole('checkbox', { name: /^I don't know/ }).all()) await box.check()
  await button(page, 'Go down the stairs').click()
  await expect(heading(page, 'The stairs')).toBeVisible()
  await page.reload(); await expect(heading(page, 'The stairs')).toBeVisible()
})

test('a backup restored on the first screen goes straight to the app', async ({ page }) => {
  await page.goto('#/')
  const settings: Settings = { id: 'main', theme: 'dark', units: 'kg', sound: true, haptics: true, autoRest: true, restSec: 90, onboardedAt: 5, safetyAcceptedAt: 5, lastBackupAt: 0, programId: '', programAt: 0, chestsOpened: 0, scenesRead: 0, skin: '', frame: '', spark: '', music: 0, effects: 0, look: null, relic: '', freed: [] }
  const file = { app: 'calisthenics', schemaVersion: 1, exportedAt: 1_800_000_000_000, data: { settings: [settings], sets: [aSet('push-up', 9, '2026-12-01')], sessions: [], routines: [], favourites: [], overrides: [], checkins: [] } }
  await page.getByText('Used the app before?').click()
  await page.getByLabel('Restore a backup').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
  await expect(page.getByRole('button', { name: 'Save current data first' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Replace with 1 set from the file' }).click()
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
  expect(await saved(page, 'sets')).toEqual(file.data.sets)
})

test('a backup with no settings brings the data back and carries on with setting up', async ({ page }) => {
  await page.goto('#/')
  const file = { app: 'calisthenics', schemaVersion: 1, exportedAt: 1_800_000_000_000, data: { settings: [], sets: [aSet('push-up', 9, '2026-12-01')], sessions: [], routines: [], favourites: [], overrides: [], checkins: [] } }
  await page.getByText('Used the app before?').click()
  await page.getByLabel('Restore a backup').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
  await page.getByRole('button', { name: 'Replace with 1 set from the file' }).click()
  await expect(page.getByText('Your data is back. Carry on to finish setting up.')).toBeVisible()
  await expect(button(page, 'Begin')).toBeVisible()
  expect(await saved(page, 'sets')).toEqual(file.data.sets)
})

test('the starting point check shows where each path starts and a programme', async ({ page }) => {
  await openApp(page, 'more/baseline')
  await page.getByRole('spinbutton', { name: 'Full push-ups in a row' }).fill('13')
  await page.getByRole('checkbox', { name: "I don't know: Seconds you can hold a plank" }).check()
  await page.getByRole('spinbutton', { name: 'Squats in a row' }).fill('20')
  await button(page, 'See my starting point').click()
  for (const name of ['Diamond push-up', 'Superman hold', 'Dead bug', 'Split squat', 'Wrist prep', 'Cat-cow', 'Jab and cross']) await expect(page.locator('.starts').getByRole('link', { name: new RegExp(`${name}$`) })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Absolute Beginner Full Body' })).toBeVisible()
  expect(await saved(page, 'overrides')).toEqual([])
})

test('checking the starting point again replaces only the earlier marks from the check', async ({ page }) => {
  const sets = [aSet('wall-push-up', 10, '2026-12-01')]
  const overrides: Override[] = [
    { exerciseId: 'push-up', state: 'Mastered', atMs: 1, reason: 'Baseline' },
    { exerciseId: 'squat', state: 'Training', atMs: 2, reason: 'User' },
    { exerciseId: 'l-sit', state: 'Training', atMs: 3, reason: 'User' },
  ]
  await openApp(page, 'more/baseline', { sets, overrides })
  for (const [label, value] of [['Full push-ups in a row', '3'], ['Seconds you can hold a plank', '25'], ['Squats in a row', '40']] as const) await page.getByRole('spinbutton', { name: label }).fill(value)
  await button(page, 'See my starting point').click()
  await expect(page.locator('.starts').getByRole('link', { name: /Knee push-up$/ })).toBeVisible()
  await button(page, 'Use this starting point').click()
  await expect(page.getByRole('status')).toContainText('saved')
  const marks = await saved<Override>(page, 'overrides')
  expect(marks.map(o => `${o.exerciseId} ${o.reason} ${o.state}`).sort()).toEqual([
    'dead-bug Baseline Mastered', 'l-sit User Training', 'split-squat Baseline Mastered', 'squat User Training', 'wall-push-up Baseline Mastered'])
  expect(await saved(page, 'sets')).toEqual(sets)
})

/** No faults now, with every fade finished. */
const readable = async (page: Page) => { await settle(page); await looksRight(page) }
/** Scrolls down the strip as a reader does, so that every balloon has arrived. */
async function readThrough(page: Page) {
  for (const panel of await page.locator('.strip li').all()) {
    await panel.locator('figure').evaluate(e => e.scrollIntoView({ block: 'center' }))
    await expect(panel).toHaveClass(/\bin\b/)
  }
}

for (const theme of ['dark', 'light'] as const) {
  const fresh = { theme, onboardedAt: 0, safetyAcceptedAt: 0 }
  test(`every first-launch screen is readable and reachable, ${theme}`, async ({ page }) => {
    test.setTimeout(150_000)
    await openApp(page, '', { settings: fresh })
    await expect(button(page, 'Begin')).toBeVisible(); await readable(page)
    await button(page, 'Privacy').click(); await expect(page.getByRole('dialog', { name: 'Privacy' })).toBeVisible(); await readable(page)
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
    await button(page, 'Begin').click(); await expect(heading(page, 'Get up')).toBeVisible(); await readThrough(page); await readable(page)
    await button(page, 'Get up').click(); await expect(floor(page)).toBeVisible(); await readable(page)
    await button(page, 'I am down and ready').click()
    await expect(page.getByRole('button', { name: /^Down\. Then up\./ })).toBeVisible(); await readable(page)
    await page.getByRole('button', { name: /^Down\. Then up\./ }).click()
    await expect(page.getByText('...One.')).toBeVisible(); await readable(page)
    await button(page, 'Next').click(); await expect(heading(page, 'Who are you?')).toBeVisible()
    for (const tab of ['Body', 'Face', 'Hair', 'Clothes']) { await button(page, tab).click(); await readable(page) }
    await button(page, 'This is me').click(); await expect(heading(page, 'Safety')).toBeVisible(); await readable(page)
    await button(page, 'Next').click(); await expect(page.getByRole('alert')).toBeVisible(); await readable(page)
    await tick(page).check(); await button(page, 'Next').click(); await expect(heading(page, 'What you can do now')).toBeVisible(); await readable(page)
    await button(page, 'Go down the stairs').click(); await expect(page.getByRole('alert')).toBeVisible(); await readable(page)
    for (const box of await page.getByRole('checkbox', { name: /^I don't know/ }).all()) await box.check()
    await button(page, 'Go down the stairs').click(); await expect(heading(page, 'The stairs')).toBeVisible(); await readThrough(page); await readable(page)
    await button(page, 'Later').click(); await expect(page.getByRole('region', { name: 'Story' })).toBeVisible(); await readable(page)
  })
  test(`the restore box on the first screen is readable and reachable, ${theme}`, async ({ page }) => {
    await openApp(page, '', { settings: fresh })
    await page.getByText('Used the app before?').click(); await expect(page.getByLabel('Restore a backup')).toBeVisible(); await readable(page)
  })
  test(`the title page after a skipped push-up is readable and reachable, ${theme}`, async ({ page }) => {
    await openApp(page, '', { settings: fresh })
    await button(page, 'Begin').click(); await button(page, 'Skip to the push-up').click(); await button(page, 'Skip the push-up').click()
    await expect(page.getByText('Get up when you are ready.')).toBeVisible(); await readable(page)
  })
}

test('a program swaps exercises that are still locked, and the plan as written is one tap away', async ({ page }) => {
  await openApp(page, '', { settings: { programId: 'minimalist-20', programAt: 1 } })
  const next = page.getByRole('region', { name: 'Next workout' })
  await expect(next).toContainText('Wall push-up in place of Knee push-up, which you have not unlocked yet.')
  await expect(next.locator('.block').getByText('Knee push-up')).toHaveCount(0)
  await next.getByRole('checkbox', { name: 'Use the original plan' }).check()
  await expect(next.locator('.block').getByText('Knee push-up').first()).toBeVisible()
})

test('a chosen program is still chosen after the app is closed', async ({ page }) => {
  await openApp(page, 'today/programs')
  await page.getByRole('button', { name: 'Choose Core and Mobility' }).click()
  const next = page.getByRole('region', { name: 'Next workout' })
  await expect(next).toContainText('Core and Mobility')
  await page.reload()
  await expect(next).toContainText('Core and Mobility')
})

test('a swap also applies to the workout the program starts', async ({ page }) => {
  await openApp(page, '', { settings: { programId: 'minimalist-20', programAt: 1 } })
  await page.getByRole('button', { name: 'Start Every minute' }).click()
  await expect.poll(async () => (await saved<{ session: { steps: { exerciseId: string }[] } }>(page, 'live'))[0]?.session.steps.filter(s => s.exerciseId === 'wall-push-up').length).toBeGreaterThan(0)
  expect((await saved<{ session: { steps: { exerciseId: string }[] } }>(page, 'live'))[0]!.session.steps.filter(s => s.exerciseId === 'knee-push-up')).toHaveLength(0)
})
