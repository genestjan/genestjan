import { expect } from '@playwright/test'
import { looksRight, openApp, saved, test } from './helpers.ts'

/** Push-ups are open, as they are after the starting-point check. */
const open = { overrides: [{ exerciseId: 'push-up', state: 'Training' as const, atMs: 1, reason: 'Baseline' as const }] }

test('the demonstration really plays, slows down, mirrors and loops a section', async ({ page }) => {
  await openApp(page, 'exercise/push-up')
  const v = page.locator('video')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  const time = () => v.evaluate((e: HTMLVideoElement) => e.currentTime)
  const a = await time(); await expect.poll(time).toBeGreaterThan(a + .1)
  expect(await v.evaluate((e: HTMLVideoElement) => [e.error, e.videoWidth])).toEqual([null, 360])
  await page.getByRole('button', { name: '0.25x' }).click()
  expect(await v.evaluate((e: HTMLVideoElement) => e.playbackRate)).toBe(.25)
  await page.getByRole('button', { name: 'Mirror' }).click()
  expect(await v.evaluate(e => getComputedStyle(e).transform)).toBe('matrix(-1, 0, 0, 1, 0, 0)')
  await page.getByRole('button', { name: '1x', exact: true }).click()
  await v.evaluate((e: HTMLVideoElement) => { e.pause(); e.currentTime = 1 }); await page.getByRole('button', { name: 'Set A' }).click()
  await v.evaluate((e: HTMLVideoElement) => { e.currentTime = 1.6 }); await page.getByRole('button', { name: 'Set B' }).click()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  for (let i = 0; i < 12; i++) { await page.waitForTimeout(120); const t = await time(); expect(t).toBeGreaterThan(.9); expect(t).toBeLessThan(1.8) }
})

test('a set is saved, rest counts down, and a reload loses nothing', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-30T10:00:00') })
  await openApp(page, 'exercise/push-up', open)
  await page.getByRole('button', { name: /^Start 3 x 8/ }).click()
  await expect(page.getByText('Set 1 of 3')).toBeVisible()
  await page.getByRole('button', { name: 'Reps done: less' }).click()
  // the clock runs, so each reading may be up to 9 seconds on
  await page.getByRole('button', { name: 'Complete set' }).click()
  await expect(page.getByRole('heading', { name: 'Rest' })).toBeVisible()
  await expect(page.getByRole('timer')).toHaveText(/^1:(30|2\d)$/)
  await page.getByRole('button', { name: '+15 s' }).click(); await expect(page.getByRole('timer')).toHaveText(/^1:(4[0-5]|3\d)$/)
  await page.getByRole('button', { name: '8', exact: true }).click()
  await page.clock.fastForward(45_000); await expect(page.getByRole('timer')).toHaveText(/^(1:00|0:5\d)$/)
  await page.reload(); await expect(page.getByRole('timer')).toHaveText(/^(1:00|0:[45]\d)$/)
  await page.clock.fastForward(60_000); await expect(page.getByText('Set 2 of 3')).toBeVisible()
  const sets = await saved(page, 'sets')
  expect(sets).toHaveLength(1); expect(sets[0]).toMatchObject({ exerciseId: 'push-up', value: 7, rpe: 8, day: '2026-12-30' })
})

for (const theme of ['dark', 'light'] as const) test(`exercise and workout screens are readable and reachable, ${theme}`, async ({ page }) => {
  await openApp(page, 'exercise/push-up', { ...open, settings: { theme } })
  await expect(page.getByRole('heading', { name: 'Full push-up' })).toBeVisible(); await looksRight(page)
  await page.getByRole('button', { name: /^Start 3 x 8/ }).click(); await expect(page.getByText('Set 1 of 3')).toBeVisible(); await looksRight(page)
  await page.getByRole('button', { name: 'Complete set' }).click(); await expect(page.getByRole('heading', { name: 'Rest' })).toBeVisible(); await looksRight(page)
})
