import { expect, test, type Locator, type Page } from '@playwright/test'
import type { Override, Settings } from '../../src/contract.ts'
import { aSet, looksRight, openApp, saved } from './helpers.ts'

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

test('the whole first launch works from the keyboard, and nothing is skipped silently', async ({ page }) => {
  await page.goto('#/')
  await expect(page.getByRole('img', { name: 'Blood Calisthenics. Master gravity.' })).toBeVisible()
  await press(page, button(page, 'Get started'))

  await expect(heading(page, 'Safety')).toBeFocused()
  await expect(page.getByText('This app is not medical advice.')).toBeVisible()
  await press(page, button(page, 'Next'))
  await expect(page.getByRole('alert')).toContainText('Tick the box')
  await press(page, page.getByRole('checkbox', { name: 'I have read this and I accept it' }), 'Space')
  await press(page, button(page, 'Next'))

  await expect(heading(page, 'Your equipment')).toBeFocused()
  await press(page, button(page, /^Bar at the park/))
  await expect(page.getByRole('checkbox', { name: 'Pull-up bar' })).toBeChecked()
  await press(page, button(page, 'Next'))

  await expect(heading(page, 'What you can do now')).toBeFocused()
  await press(page, button(page, 'Next'))
  await expect(page.getByRole('alert')).toContainText('Full push-ups in a row, Pull-ups in a row')
  for (const [label, value] of [['Full push-ups in a row', '13'], ['Pull-ups in a row', '6'], ['Seconds you can hang from a bar', '40'], ['Squats in a row', '20']] as const) {
    await tabTo(page, page.getByRole('spinbutton', { name: label })); await page.keyboard.type(value)
  }
  await press(page, page.getByRole('checkbox', { name: "I don't know: Seconds you can hold a plank" }), 'Space')
  await press(page, button(page, 'Next'))

  await expect(heading(page, 'How the app behaves')).toBeFocused()
  await press(page, button(page, 'lb'))
  await press(page, button(page, 'Light'))
  await press(page, page.getByRole('group', { name: 'Sound' }).getByRole('button', { name: 'Off' }))
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await press(page, button(page, 'Next'))

  await expect(heading(page, 'Your starting point')).toBeFocused()
  for (const name of ['Diamond push-up', 'Pull-up', 'Dead bug', 'Split squat']) await expect(page.locator('.starts').getByRole('link', { name: new RegExp(`${name}$`) })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Push, Pull, Legs' })).toBeVisible()
  expect(await saved(page, 'settings')).toEqual([])
  await press(page, button(page, 'Start training'))

  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Push, Pull, Legs: Push' })).toBeVisible()
  const [s] = await saved<Settings>(page, 'settings')
  expect(s).toMatchObject({ theme: 'light', units: 'lb', sound: false, haptics: true, equipment: ['floor', 'wall', 'pull-up-bar', 'low-bar', 'dip-bars', 'bench'] })
  expect(s!.onboardedAt).toBeGreaterThan(0); expect(s!.safetyAcceptedAt).toBeGreaterThan(0)
  const marks = await saved<Override>(page, 'overrides')
  expect(marks.map(o => o.exerciseId).sort()).toEqual(['chin-up', 'push-up', 'squat'])
  expect(marks.every(o => o.state === 'Mastered' && o.reason === 'Baseline')).toBe(true)
})

async function toResult(page: Page) {
  await page.getByRole('button', { name: 'Get started' }).click()
  await page.getByRole('checkbox', { name: /I accept it/ }).check()
  await button(page, 'Next').click()
  await button(page, 'Next').click()
  for (const box of await page.getByRole('checkbox', { name: /^I don't know/ }).all()) await box.check()
  await button(page, 'Next').click()
  await button(page, 'Next').click()
}

test('with no bar the hanging questions are not asked, and Back keeps every answer', async ({ page }) => {
  await page.goto('#/')
  await toResult(page)
  await expect(page.getByRole('heading', { name: 'Minimalist 20 Minutes' })).toBeVisible()
  await button(page, 'Back').click(); await button(page, 'Back').click()
  await expect(page.getByRole('spinbutton')).toHaveCount(3)
  await expect(page.getByRole('checkbox', { name: /^I don't know/ }).first()).toBeChecked()
  await button(page, 'Back').click(); await button(page, 'Back').click()
  await expect(page.getByRole('checkbox', { name: /I accept it/ })).toBeChecked()
})

test('the privacy page and the YouTube terms are there before anything is accepted', async ({ page }) => {
  await page.goto('#/')
  await page.getByRole('button', { name: 'Get started' }).click()
  await page.getByRole('checkbox', { name: /I accept it/ }).check()
  await expect(page.getByRole('link', { name: 'YouTube Terms of Service' })).toHaveAttribute('href', 'https://www.youtube.com/t/terms')
  await button(page, 'Privacy').click()
  const sheet = page.getByRole('dialog', { name: 'Privacy' })
  await expect(sheet.getByRole('link', { name: 'Google Privacy Policy' })).toHaveAttribute('href', 'https://policies.google.com/privacy')
  await sheet.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('checkbox', { name: /I accept it/ })).toBeChecked()
})

test('a starting exercise opens only after everything is saved', async ({ page }) => {
  await page.goto('#/')
  await toResult(page)
  await page.locator('.starts').getByRole('link', { name: /Wall push-up$/ }).click()
  await expect(page.getByRole('heading', { name: 'Wall push-up' })).toBeVisible()
  expect((await saved<Settings>(page, 'settings'))[0]!.onboardedAt).toBeGreaterThan(0)
})

test('a backup restored on the first screen goes straight to the app', async ({ page }) => {
  await page.goto('#/')
  await page.getByRole('button', { name: 'Get started' }).click()
  const settings: Settings = { id: 'main', theme: 'dark', units: 'kg', sound: true, haptics: true, autoRest: true, restSec: 90, equipment: ['floor', 'wall'], onboardedAt: 5, safetyAcceptedAt: 5, lastBackupAt: 0, programId: '', programAt: 0, chestsOpened: 0, scenesRead: 0, skin: '', frame: '', spark: '' }
  const file = { app: 'calisthenics', schemaVersion: 1, exportedAt: 1_800_000_000_000, data: { settings: [settings], sets: [aSet('push-up', 9, '2026-12-01')], sessions: [], routines: [], favourites: [], overrides: [], checkins: [] } }
  await page.getByLabel('Restore a backup').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
  await expect(page.getByRole('button', { name: 'Save current data first' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Replace with 1 set from the file' }).click()
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
  expect(await saved(page, 'sets')).toEqual(file.data.sets)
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
    'dead-bug Baseline Mastered', 'incline-push-up Baseline Mastered', 'l-sit User Training', 'split-squat Baseline Mastered', 'squat User Training'])
  expect(await saved(page, 'sets')).toEqual(sets)
})

for (const theme of ['dark', 'light'] as const) test(`every first-launch screen is readable and reachable, ${theme}`, async ({ page }) => {
  await openApp(page, '', { settings: { theme, onboardedAt: 0, safetyAcceptedAt: 0 } })
  await expect(button(page, 'Get started')).toBeVisible(); await looksRight(page)
  await button(page, 'Get started').click(); await expect(heading(page, 'Safety')).toBeVisible(); await looksRight(page)
  await page.getByRole('checkbox', { name: /I accept it/ }).check()
  for (const name of ['Your equipment', 'What you can do now']) { await button(page, 'Next').click(); await expect(heading(page, name)).toBeVisible(); await looksRight(page) }
  for (const box of await page.getByRole('checkbox', { name: /^I don't know/ }).all()) await box.check()
  for (const name of ['How the app behaves', 'Your starting point']) { await button(page, 'Next').click(); await expect(heading(page, name)).toBeVisible(); await looksRight(page) }
})

test('a program swaps exercises that are still locked, and the plan as written is one tap away', async ({ page }) => {
  await openApp(page)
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

test('a program leaves out what the person has no equipment for, also in the workout it starts', async ({ page }) => {
  await openApp(page, '', { settings: { programId: 'beginner-full-body', programAt: 1 } })
  const next = page.getByRole('region', { name: 'Next workout' })
  await expect(next).toContainText('Inverted row is left out, as you do not have: low bar (waist height).')
  await expect(next.locator('.block').getByText('Inverted row')).toHaveCount(0)
  await page.getByRole('button', { name: 'Start Day A' }).click()
  await expect.poll(async () => (await saved<{ session: { steps: { exerciseId: string }[] } }>(page, 'live'))[0]?.session.steps.filter(s => s.exerciseId === 'inverted-row').length).toBe(0)
})
