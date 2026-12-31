import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import type { SetLog } from '../../src/contract.ts'
import { saved } from './helpers.ts'

test.use({ contextOptions: { reducedMotion: 'reduce' } })
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' })
const next = (page: Page) => page.getByRole('region', { name: 'Next workout' })

/** Does the running workout as a person would: finish each set, wait out each clock. */
async function train(page: Page) {
  const done = page.getByRole('heading', { name: 'Workout done' })
  let missed = 0
  for (let i = 0; i < 400; i++) {
    await page.clock.runFor(450)
    if (await done.isVisible()) return
    const set = button(page, /^(Complete set|Done)$/), clock = page.getByRole('timer')
    // one look that never waits: a hold can end between two looks, and on the last step the button never comes back
    if (await set.and(page.locator(':enabled')).isVisible() && !(await clock.isVisible() && await button(page, 'Complete set').isVisible())) await set.click({ timeout: 2000 }).catch(() => { if (++missed > 3) throw new Error('Complete set cannot be pressed') })
    else await page.clock.fastForward(5000)
  }
  throw new Error('The workout never ended')
}

test('a beginner starts, trains twice, once offline, and moves to a new phone with a backup', async ({ page, context }) => {
  test.setTimeout(90_000)
  const problems: string[] = []
  page.on('pageerror', e => problems.push(e.message)); page.on('console', m => { if (m.type() === 'error') problems.push(m.text()) })
  await page.clock.install({ time: new Date('2026-12-28T18:00:00') })
  await page.goto('./')

  // first launch: two push-ups, everything else unknown
  await button(page, 'Get started').click()
  await page.getByRole('checkbox', { name: /I accept it/ }).check()
  await button(page, 'Next').click()
  await page.getByRole('spinbutton', { name: 'Full push-ups in a row' }).fill('2')
  for (const box of await page.getByRole('checkbox', { name: /^I don't know/ }).all()) if (!/push-ups/.test(await box.getAttribute('aria-label') ?? '')) await box.check()
  await button(page, 'Next').click(); await button(page, 'Next').click()
  await expect(page.getByRole('heading', { name: 'Your starting point' })).toBeVisible()
  await button(page, 'Start training').click()

  // day one
  await expect(next(page)).toContainText('Absolute Beginner Full Body')
  const first = (await next(page).getByRole('heading', { level: 2 }).first().textContent())!
  await button(page, 'Start Day A').click()
  await train(page)
  const one = await saved<SetLog>(page, 'sets')
  expect(one.length).toBeGreaterThan(10); expect(new Set(one.map(s => s.day))).toEqual(new Set(['2026-12-28'])); expect(new Set(one.map(s => s.id)).size).toBe(one.length)
  await page.getByLabel('Note about this workout').fill('First one')
  await button(page, 'Finish').click()
  await expect(next(page)).toBeVisible()
  expect((await next(page).getByRole('heading', { level: 2 }).first().textContent())!).not.toBe(first)

  // day two, with no connection at all, after the app was closed
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).length)).toBeGreaterThan(0)
  await context.setOffline(true)
  await page.clock.setSystemTime(new Date('2026-12-29T18:00:00'))
  await page.goto('#/'); await page.reload()
  await expect(page.getByText('training day in your streak')).toBeVisible()
  await button(page, 'Start Day B').click()
  await train(page)
  await button(page, 'Finish').click()
  await expect(page.getByText('training days in your streak')).toBeVisible()
  const both = await saved<SetLog>(page, 'sets')
  expect(new Set(both.map(s => s.day))).toEqual(new Set(['2026-12-28', '2026-12-29']))
  await page.goto('#/progress')
  await expect(page.getByRole('heading', { name: 'December 2026' })).toBeVisible()
  await expect(page.getByText('First session')).toBeVisible()

  // a new phone: save, wipe, restore
  await page.goto('#/more/backup')
  const [d] = await Promise.all([page.waitForEvent('download'), button(page, 'Save backup file').click()])
  const text = readFileSync(await d.path(), 'utf8')
  await page.goto('#/more/erase')
  await page.getByLabel('Type ERASE to confirm').fill('ERASE'); await button(page, 'Erase everything').click()
  await button(page, 'Get started').click()
  await page.getByLabel('Restore a backup').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) })
  await button(page, `Replace with ${both.length} sets from the file`).click()
  await expect(next(page)).toBeVisible()
  const byId = (l: SetLog[]) => l.toSorted((a, b) => a.id.localeCompare(b.id))
  expect(byId(await saved<SetLog>(page, 'sets'))).toEqual(byId(both))
  expect(problems.filter(p => !/ERR_INTERNET_DISCONNECTED/.test(p))).toEqual([])
})
