import { readFileSync } from 'node:fs'
import { expect, test, type Locator, type Page } from '@playwright/test'
import type { Block, BlockKind, Item, Program, SetLog, Settings } from '../../src/contract.ts'
import { createEngine } from '../../src/engine/client.ts'
import { aSet, looksRight, openApp, saved } from './helpers.ts'

test.use({ contextOptions: { reducedMotion: 'reduce' } })

const T0 = '2026-12-30T10:00:00'
const reps = (exerciseId: string, target = 8, more: Partial<Item> = {}): Item => ({ exerciseId, measure: 'Reps', target, perSide: false, tempo: null, restSec: 0, ...more })
const hold = (exerciseId: string, target = 30, more: Partial<Item> = {}): Item => reps(exerciseId, target, { measure: 'Seconds', ...more })
const block = (kind: BlockKind, items: Item[], more: Partial<Block> = {}): Block => ({ kind, rounds: 2, durationSec: 0, workSec: 0, restSec: 0, items, ...more })

/** Plans a day with the real engine, saves it as the workout in progress and opens it. */
async function live(page: Page, blocks: Block[], { at = T0, settings, routines }: { at?: string; settings?: Partial<Settings>; routines?: Program[] } = {}) {
  const engine = await createEngine(readFileSync(new URL('../../public/engine.wasm', import.meta.url)))
  const planned = engine.call('session.plan', { day: { name: 'Test day', blocks } }).session
  const { session } = engine.call('session.step', { session: planned, event: 'Start', nowMs: new Date(at).getTime() })
  await page.clock.install({ time: new Date(at) })
  await openApp(page, '', { settings, routines: routines ?? [] })
  await page.evaluate(row => new Promise<void>((ok, no) => {
    const q = indexedDB.open('calisthenics')
    q.onsuccess = () => { const t = q.result.transaction('live', 'readwrite'); t.objectStore('live').put(row); t.oncomplete = () => { q.result.close(); ok() }; t.onerror = () => no(t.error) }
  }), { id: 'main', sessionId: 'sess', programId: '', dayIndex: 0, title: 'Test day', session })
  await page.goto('#/session'); await page.reload()
}
const sets = async (page: Page) => (await saved<SetLog>(page, 'sets')).sort((a, b) => a.atMs - b.atMs || a.id.localeCompare(b.id))
const values = async (page: Page) => (await sets(page)).map(s => `${s.exerciseId} ${s.value}`)
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const timer = (page: Page) => page.getByRole('timer')
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true })
/** Past the short guard that stops a double tap, then tap. */
const tap = async (page: Page, name: string) => { await page.clock.runFor(500); await button(page, name).click() }
/** Two taps on the same button with the screen redrawn between them, at once however slow the machine is. */
const doubleTap = (target: Locator) => target.evaluate(async (b: HTMLButtonElement) => {
  b.click()
  await new Promise<void>(ok => { const c = new MessageChannel(); c.port1.onmessage = () => ok(); c.port2.postMessage(0) })
  b.click()
})
/** Every button in a workout is at least 56 px tall. */
const tall = async (page: Page) => expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('button,.btn')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 55.5).map(e => e.textContent || e.ariaLabel))).toEqual([])
/** Lets the clock jump, as when a phone was asleep. */
const jump = (page: Page, sec: number) => page.clock.fastForward(sec * 1000)

test('pounds are converted exactly, the load carries on, and a set can be edited and deleted', async ({ page }) => {
  await live(page, [block('Straight', [reps('push-up', 8, { restSec: 90 })], { rounds: 3 })], { settings: { units: 'lb' } })
  await tap(page, 'Complete set')
  await button(page, 'Edit last set').click()
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('button', { name: 'Weight', exact: true }).click()
  await sheet.getByLabel('Added weight in lb').fill('25')
  await sheet.getByRole('button', { name: '3', exact: true }).click()
  await sheet.getByRole('button', { name: 'Broke down' }).click()
  await sheet.getByRole('button', { name: 'Reps saved: less' }).click()
  await sheet.getByLabel('Down').fill('3')
  await sheet.getByLabel('Note').fill('Left elbow <b>tight</b>')
  await expect(sheet.getByLabel('Note')).toHaveAttribute('maxlength', '500')
  await looksRight(page)
  await sheet.getByRole('button', { name: 'Close' }).click()
  await expect.poll(async () => (await sets(page))[0]).toMatchObject({ id: 'sess:0:push-up', value: 7, rpe: 3, form: 'BrokeDown', note: 'Left elbow <b>tight</b>', load: { kind: 'Weight', amount: 25 * 0.45359237 }, tempo: { down: 3, pause: 0, up: 0, top: 0 } })
  await tap(page, 'Skip')
  await expect(page.getByText('With 25 lb added weight')).toBeVisible()
  await tap(page, 'Complete set')
  await expect.poll(async () => (await sets(page))[1]?.load).toEqual({ kind: 'Weight', amount: 25 * 0.45359237 })
  await button(page, 'Edit last set').click()
  await expect(sheet.getByLabel('Added weight in lb')).toHaveValue('25')
  await sheet.getByRole('button', { name: 'Delete set' }).click()
  await expect.poll(async () => (await sets(page)).length).toBe(1)
})

test('a double tap logs one set and does not skip the rest, and going back never logs twice', async ({ page }) => {
  await live(page, [block('Straight', [reps('push-up', 8, { restSec: 90 })])])
  await page.clock.runFor(500)
  await doubleTap(button(page, 'Complete set'))
  await expect(heading(page, 'Rest')).toBeVisible()
  await button(page, '8').click()
  await expect.poll(() => values(page)).toEqual(['push-up 8'])
  await button(page, 'Back').click()
  await expect(page.getByText('Already saved: 8 reps.')).toBeVisible()
  await button(page, 'Reps done: less').click()
  await tap(page, 'Complete set')
  await expect(heading(page, 'Rest')).toBeVisible()
  await expect.poll(() => values(page)).toEqual(['push-up 7'])
  expect((await sets(page))[0]).toMatchObject({ rpe: 8 })
})

test('supersets and circuits show the round and what comes next', async ({ page }) => {
  await live(page, [block('Superset', [reps('push-up'), reps('inverted-row')], { restSec: 60 }), block('Circuit', [reps('squat'), reps('push-up')], { restSec: 30 })])
  await expect(page.getByText('Round 1 of 2')).toBeVisible()
  await expect(page.getByText('Then Inverted row')).toBeVisible()
  await tap(page, 'Complete set'); await expect(heading(page, 'Inverted row')).toBeVisible()
  await tap(page, 'Complete set'); await expect(heading(page, 'Rest')).toBeVisible()
  await expect(page.getByText('Round 2 of 2. Next: Full push-up, 8 reps')).toBeVisible()
  await page.reload(); await expect(timer(page)).toBeVisible()
  await jump(page, 61); await expect(page.getByText('Round 2 of 2')).toBeVisible()
  expect(await values(page)).toEqual(['push-up 8', 'inverted-row 8'])
})

test('an EMOM keeps its minute after Done, logs reps, and a missed minute logs nothing', async ({ page }) => {
  await live(page, [block('Emom', [reps('push-up', 5), reps('squat', 10)], { durationSec: 180 })])
  await jump(page, 6); await expect(page.getByText('Minute 1 of 3')).toBeVisible()
  await button(page, 'Reps done: more').click()
  await tap(page, 'Done')
  await expect(page.getByText('Done. Breathe until the next minute starts.')).toBeVisible()
  await expect(button(page, 'Done')).toBeDisabled()
  await page.reload()
  await expect(button(page, 'Done')).toBeDisabled()
  await jump(page, 60); await expect(page.getByText('Minute 2 of 3')).toBeVisible()
  await jump(page, 60); await expect(page.getByText('Minute 3 of 3')).toBeVisible()
  expect((await sets(page)).map(s => `${s.exerciseId} ${s.value} ${s.measure}`)).toEqual(['push-up 6 Reps'])
})

test('an AMRAP logs each finished round once and nothing when the time runs out', async ({ page }) => {
  await live(page, [block('Amrap', [reps('push-up', 5), hold('plank', 20)], { durationSec: 120 })])
  await jump(page, 6)
  await expect(heading(page, 'AMRAP')).toBeVisible()
  await expect(button(page, 'Swap')).toBeDisabled()
  await tap(page, 'Round done'); await expect(page.getByText('Rounds done: 1')).toBeVisible()
  await page.clock.runFor(500)
  await doubleTap(button(page, 'Round done'))
  await expect(page.getByText('Rounds done: 2')).toBeVisible()
  await page.reload(); await expect(page.getByText('Rounds done: 2')).toBeVisible()
  await looksRight(page)
  await jump(page, 200)
  await expect(page.getByRole('heading', { name: 'Workout done' })).toBeVisible()
  expect((await sets(page)).map(s => `${s.id} ${s.exerciseId} ${s.value} ${s.measure}`)).toEqual(['sess:1:0:0 push-up 5 Reps', 'sess:1:0:1 plank 20 Seconds', 'sess:1:1:0 push-up 5 Reps', 'sess:1:1:1 plank 20 Seconds'])
})

test('a Tabata runs itself and a long sleep logs each interval once, in reps, at its own time', async ({ page }) => {
  await live(page, [block('Tabata', [reps('squat', 10)], { rounds: 4, workSec: 20, restSec: 10 })])
  await jump(page, 6); await expect(page.getByText('Round 1 of 4')).toBeVisible()
  await expect(button(page, 'Complete set')).toHaveCount(0)
  await jump(page, 20); await expect(heading(page, 'Rest')).toBeVisible()
  await page.reload()
  await jump(page, 300); await expect(page.getByRole('heading', { name: 'Workout done' })).toBeVisible()
  await page.reload(); await expect(page.getByRole('heading', { name: 'Workout done' })).toBeVisible()
  const all = await sets(page), start = new Date(T0).getTime()
  expect(all.map(s => s.atMs - start)).toEqual([25_000, 55_000, 85_000, 115_000])
  expect(all.map(s => `${s.value} ${s.measure}`)).toEqual(Array(4).fill('10 Reps'))
})

test('a hold counts down, survives an hour of pause, and logs the seconds really held', async ({ page }) => {
  await live(page, [block('Straight', [hold('plank', 45, { restSec: 30 })])])
  await expect(heading(page, 'Get ready')).toBeVisible()
  await page.reload(); await expect(heading(page, 'Get ready')).toBeVisible()
  await jump(page, 5); await expect(heading(page, 'Plank')).toBeVisible()
  await jump(page, 10); await expect(timer(page)).toHaveText(/0:3\d/)
  await button(page, 'Pause').click()
  await expect(button(page, 'Complete set')).toBeDisabled()
  const stopped = await timer(page).textContent()
  await jump(page, 3600); await page.reload()
  await expect(timer(page)).toHaveText(stopped!)
  await button(page, 'Resume').click()
  await page.reload(); await expect(timer(page)).toHaveText(/0:3\d/)
  await jump(page, 5); await tap(page, 'Complete set')
  await expect(heading(page, 'Rest')).toBeVisible()
  await expect.poll(async () => (await sets(page)).length).toBe(1)
  const [first] = await sets(page)
  expect(first!.value).toBeGreaterThanOrEqual(15); expect(first!.value).toBeLessThanOrEqual(25)
})

test('a tap that lands after the clock ran out does not log twice or skip a step', async ({ page }) => {
  await live(page, [block('Straight', [hold('plank', 20, { restSec: 60 })])])
  await jump(page, 6); await expect(heading(page, 'Plank')).toBeVisible()
  await page.clock.runFor(500)
  // the time passes without the interval running, then the tap arrives first
  await page.clock.pauseAt(new Date(new Date(T0).getTime() + 15_000))
  await page.clock.setSystemTime(new Date(new Date(T0).getTime() + 40_000))
  await button(page, 'Complete set').click()
  await expect(heading(page, 'Rest')).toBeVisible()
  await expect.poll(() => values(page)).toEqual(['plank 20'])
})

test('a workout over midnight stays on the day it began', async ({ page }) => {
  await live(page, [block('Straight', [reps('push-up', 8, { restSec: 90 })])], { at: '2026-12-30T23:59:00' })
  await tap(page, 'Complete set'); await jump(page, 120)
  await expect(page.getByText('Set 2 of 2')).toBeVisible()
  await tap(page, 'Complete set')
  await page.getByLabel('Note about this workout').fill('Late one')
  await button(page, 'Finish').click()
  await expect.poll(() => saved(page, 'sessions')).toMatchObject([{ id: 'sess', day: '2026-12-30', status: 'Done', note: 'Late one' }])
  expect((await sets(page)).map(s => s.day)).toEqual(['2026-12-30', '2026-12-30'])
  expect(await saved(page, 'live')).toEqual([])
})

test('the finish screen adds up the workout', async ({ page }) => {
  await live(page, [block('Straight', [reps('push-up', 8)]), block('Straight', [hold('plank', 20)], { rounds: 1 })])
  await tap(page, 'Complete set'); await tap(page, 'Complete set')
  await jump(page, 40)
  await expect(page.getByRole('heading', { name: 'Workout done' })).toBeVisible()
  await expect(page.getByText('3 sets saved.')).toBeVisible()
  await expect(page.locator('.totals')).toContainText('Reps16')
  await expect(page.locator('.totals')).toContainText('Hold seconds20')
  await expect(page.getByText('2 sets, 16 reps')).toBeVisible()
  await looksRight(page); await tall(page)
  await button(page, 'Edit last set').click(); await tall(page)
})

test('with automatic rest off, rests are passed both ways', async ({ page }) => {
  await live(page, [block('Straight', [reps('push-up', 8, { restSec: 90 })])], { settings: { autoRest: false } })
  await tap(page, 'Complete set')
  await expect(page.getByText('Set 2 of 2')).toBeVisible()
  await button(page, 'Back').click()
  await expect(page.getByText('Set 1 of 2')).toBeVisible()
})

test('an AMRAP done again after Back adds rounds and never writes over them', async ({ page }) => {
  await live(page, [block('Amrap', [reps('push-up', 5)], { durationSec: 600 }), block('Straight', [reps('squat')])])
  await jump(page, 6); await expect(heading(page, 'AMRAP')).toBeVisible()
  await tap(page, 'Round done'); await expect(page.getByText('Rounds done: 1')).toBeVisible()
  await tap(page, 'Round done')
  await expect(page.getByText('Rounds done: 2')).toBeVisible()
  await tap(page, 'Skip'); await expect(heading(page, 'Bodyweight squat')).toBeVisible()
  await button(page, 'Back').click()
  await expect(page.getByText('Rounds done: 2')).toBeVisible()
  await tap(page, 'Round done')
  await expect(page.getByText('Rounds done: 3')).toBeVisible()
  await expect.poll(async () => (await sets(page)).map(s => s.id)).toEqual(['sess:1:0:0', 'sess:1:1:0', 'sess:1:2:0'])
})

test('with automatic rest off, a hold waits to be started instead of logging itself', async ({ page }) => {
  await live(page, [block('Straight', [hold('plank', 20, { restSec: 60 })], { rounds: 3 })], { settings: { autoRest: false } })
  await jump(page, 6); await expect(page.getByText('Set 1 of 3')).toBeVisible()
  await jump(page, 21); await expect(page.getByText('Set 2 of 3')).toBeVisible()
  await jump(page, 3600)
  await expect(timer(page)).toHaveText('0:20')
  expect(await values(page)).toEqual(['plank 20'])
  await tap(page, 'Resume'); await jump(page, 21)
  await expect(page.getByText('Set 3 of 3')).toBeVisible()
  await expect.poll(() => values(page)).toEqual(['plank 20', 'plank 20'])
})

test('a tempo added to a pull-up set keeps the way up first', async ({ page }) => {
  await live(page, [block('Straight', [reps('pull-up', 5, { restSec: 90 })])])
  await tap(page, 'Complete set')
  await button(page, 'Edit last set').click()
  await page.getByRole('dialog').getByLabel('Up').fill('2')
  await expect.poll(async () => (await sets(page))[0]?.tempo).toEqual({ down: 0, pause: 0, up: 2, top: 0, upFirst: true })
})

test('leaving asks first and keeps what was done', async ({ page }) => {
  await live(page, [block('Straight', [reps('push-up', 8, { restSec: 90 })])])
  await tap(page, 'Complete set')
  await button(page, 'End').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await expect(heading(page, 'Rest')).toBeVisible()
  await button(page, 'End').click(); await button(page, 'End workout').click()
  await expect.poll(() => saved(page, 'sessions')).toMatchObject([{ status: 'Stopped' }])
  expect(await values(page)).toEqual(['push-up 8'])
})

test('one tap swaps to easier, at 60% of its mastery target', async ({ page }) => {
  await live(page, [block('Straight', [reps('push-up', 12, { restSec: 90 })])])
  await button(page, 'Swap').click()
  await button(page, 'Easier: Knee push-up').click()
  await expect(heading(page, 'Knee push-up')).toBeVisible()
  await tap(page, 'Complete set')
  await expect.poll(async () => (await sets(page)).length).toBe(1)
  const [first] = await sets(page)
  expect(first!.exerciseId).toBe('knee-push-up')
  await expect(page.getByText(`Next: Knee push-up, ${first!.value} reps`)).toBeVisible()
})

test('a swap to a one-sided hold gives each side its own turn, and time to get ready', async ({ page }) => {
  await live(page, [block('Straight', [reps('squat', 12, { restSec: 60 })])])
  await button(page, 'Swap').click(); await button(page, 'Choose another exercise').click()
  await page.getByRole('searchbox').fill('side plank'); await page.getByRole('button', { name: /^Side plank/ }).click()
  await expect(heading(page, 'Get ready')).toBeVisible()
  await expect(page.getByText(/Next: Side plank, \d+ s, left side/)).toBeVisible()
  await jump(page, 5); await expect(page.getByText('Set 1 of 2, left side')).toBeVisible()
  await tap(page, 'Skip'); await expect(page.getByText(/Next: Side plank, \d+ s, right side/)).toBeVisible()
  await jump(page, 5); await expect(page.getByText('Set 1 of 2, right side')).toBeVisible()
  await jump(page, 60); await expect.poll(async () => (await sets(page)).map(s => `${s.exerciseId} ${s.side}`)).toEqual(['side-plank Right'])
})

test('a workout left lying about is only as long as it was used', async ({ page }) => {
  await live(page, [block('Straight', [reps('squat', 12)], { rounds: 1 })])
  await jump(page, 120); await tap(page, 'Complete set')
  await expect(heading(page, 'Workout done')).toBeVisible()
  await jump(page, 4 * 3600); await button(page, 'Finish').click()
  await expect.poll(async () => (await saved<{ endedAtMs: number }>(page, 'sessions')).length).toBe(1)
  const [row] = await saved<{ startedAtMs: number; endedAtMs: number }>(page, 'sessions')
  expect(row!.endedAtMs - row!.startedAtMs).toBeLessThan(180_000)
})

test('an open YouTube player is taken away when a sheet opens or the drawer closes', async ({ page }) => {
  // stands in for YouTube's script, which this machine cannot reach
  await page.route('https://www.youtube.com/iframe_api', r => r.fulfill({ contentType: 'text/javascript', body: `window.YT = { Player: class { constructor(el) { this.f = document.createElement('iframe'); el.replaceWith(this.f) } getIframe() { return this.f } destroy() { this.f.remove() } } }; window.onYouTubeIframeAPIReady()` }))
  await live(page, [block('Straight', [reps('squat', 12)])])
  const player = page.locator('iframe'), start = async () => { const online = button(page, 'Online video'); if (await online.getAttribute('aria-pressed') !== 'true') await online.click(); await page.getByRole('button', { name: /^Play/ }).first().click() }
  await button(page, 'Video').click(); await start(); await expect(player).toHaveCount(1)
  await button(page, 'End').click(); await expect(player).toHaveCount(0)
  await page.getByRole('button', { name: 'Close' }).click()
  await button(page, 'Video').click(); await start(); await expect(player).toHaveCount(1)
  await button(page, 'Video').click(); await expect(player).toHaveCount(0)
})

test('any other exercise can be chosen for a swap', async ({ page }) => {
  await live(page, [block('Straight', [reps('push-up', 12)])])
  await button(page, 'Swap').click()
  await button(page, 'Choose another exercise').click()
  await page.getByRole('searchbox', { name: 'Search' }).fill('bodyweight squat')
  await page.getByRole('button', { name: /^Bodyweight squat/ }).click()
  await expect(heading(page, 'Bodyweight squat')).toBeVisible()
  await expect(page.locator('.big-num')).toHaveText('9')
})

test('the tempo line follows the rep and one region announces steps and ten seconds', async ({ page }) => {
  await live(page, [block('Straight', [reps('push-up', 8, { tempo: { down: 2, pause: 1, up: 1, top: 0 }, restSec: 30 })])])
  const tempo = page.getByRole('group', { name: 'Tempo' }), on = tempo.locator('[aria-current=step]')
  await expect(tempo.locator('span')).toHaveText([/Down/, /Pause/, /Up/])
  // stop the clock at the start of the third rep, so only the test moves it
  await page.clock.pauseAt(new Date(new Date(T0).getTime() + 8_000))
  await page.clock.runFor(200); await expect(on).toHaveText('Down 1')
  await page.clock.runFor(2_000); await expect(on).toHaveText('Pause 1')
  await page.clock.runFor(1_000); await expect(on).toHaveText('Up 1')
  await expect(page.locator('[aria-live]')).toHaveCount(1)
  await expect(page.locator('[aria-live]')).toHaveText('Go: Full push-up, 8 reps, set number 1.')
  await tap(page, 'Complete set'); await page.clock.runFor(200)
  await expect(page.locator('[aria-live]')).toHaveText('Resting. Coming up: Full push-up, 8 reps, set number 2.')
  await page.clock.runFor(20_500); await expect(page.locator('[aria-live]')).toHaveText('10 seconds left.')
})

test('a rep that starts by going up is shown that way round', async ({ page }) => {
  await live(page, [block('Straight', [reps('pull-up', 5, { tempo: { down: 2, pause: 0, up: 1, top: 1, upFirst: true } })])])
  await expect(page.getByRole('group', { name: 'Tempo' }).locator('span')).toHaveText([/Up/, /Top/, /Down/])
})

test('the video drawer keeps the clock running and its own speed', async ({ page }) => {
  await live(page, [block('Straight', [reps('push-up', 8, { restSec: 90 })])])
  await tap(page, 'Complete set')
  await button(page, 'Video').click(); await button(page, '0.5x').click()
  await button(page, 'Video').click(); await expect(page.locator('video')).toBeHidden()
  await jump(page, 30); await expect(timer(page)).toHaveText(/(1:00|0:5\d)/)
  await button(page, 'Video').click()
  await expect(button(page, '0.5x')).toHaveAttribute('aria-pressed', 'true')
})

test('a phone without sound, vibration or screen lock still works, also offline', async ({ page, context }) => {
  const faults: string[] = []
  page.on('pageerror', e => faults.push(e.message))
  await page.addInitScript(() => {
    for (const [o, k] of [[window, 'AudioContext'], [Navigator.prototype, 'vibrate'], [Navigator.prototype, 'wakeLock']] as const) Object.defineProperty(o, k, { value: undefined, configurable: true })
  })
  await live(page, [block('Straight', [hold('plank', 20, { restSec: 20 })])], { settings: { sound: true, haptics: true } })
  await expect(page.getByText('Your phone will not let us keep the screen on.', { exact: false })).toBeVisible()
  await context.setOffline(true)
  for (let i = 0; i < 6; i++) await page.clock.runFor(1_000)
  await expect(heading(page, 'Plank')).toBeVisible()
  await button(page, 'Pause').click(); await button(page, 'Resume').click()
  await jump(page, 25); await expect(heading(page, 'Rest')).toBeVisible()
  await expect.poll(() => values(page)).toEqual(['plank 20'])
  expect(faults).toEqual([])
})

for (const theme of ['dark', 'light'] as const) test(`every kind of step is readable and reachable, ${theme}`, async ({ page }) => {
  await live(page, [block('Straight', [reps('push-up', 8, { tempo: { down: 2, pause: 1, up: 1, top: 0 }, restSec: 30 })], { rounds: 2 }), block('Emom', [reps('squat')], { durationSec: 60 }), block('Tabata', [hold('plank', 20)], { rounds: 1, workSec: 20, restSec: 10 })], { settings: { theme } })
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
  await looksRight(page); await tall(page)
  await tap(page, 'Complete set'); await expect(heading(page, 'Rest')).toBeVisible(); await looksRight(page); await tall(page)
  await button(page, 'Edit last set').click(); await tall(page); await button(page, 'Close').click()
  await tap(page, 'Skip'); await tap(page, 'Complete set'); await expect(heading(page, 'Rest')).toBeVisible()
  await tap(page, 'Skip'); await expect(page.getByText('Minute 1 of 1')).toBeVisible(); await looksRight(page)
  await tap(page, 'Skip'); await expect(heading(page, 'Plank')).toBeVisible(); await looksRight(page)
  await button(page, 'Swap').click(); await looksRight(page); await tall(page)
  await button(page, 'Choose another exercise').click(); await expect(page.getByRole('searchbox')).toBeVisible(); await tall(page)
})

// ---------- bugs fixed: these must not come back ----------
const tabata = (items: Item[], rounds = 3) => block('Tabata', items, { rounds, workSec: 20, restSec: 10 })
type Live = { sessionId: string; session: { index: number; status: string } }
const liveRows = (page: Page) => saved<Live>(page, 'live')

test('Edit last set stays with the set it was opened for', async ({ page }) => {
  await live(page, [block('Tabata', [reps('squat', 10)], { rounds: 3, workSec: 20, restSec: 10 })])
  await jump(page, 26)
  await expect.poll(() => values(page)).toEqual(['squat 10'])
  await button(page, 'Edit last set').click()
  await jump(page, 10); await jump(page, 20)
  await expect.poll(async () => (await sets(page)).length).toBe(2)
  await page.getByRole('dialog').getByRole('button', { name: 'Delete set' }).click()
  await expect.poll(async () => (await sets(page)).map(s => s.id)).toEqual(['sess:3:squat'])
})

test('a swap list closes when the workout moves on', async ({ page }) => {
  await live(page, [block('Superset', [hold('plank', 20), reps('push-up')])])
  await jump(page, 6); await expect(heading(page, 'Plank')).toBeVisible()
  await button(page, 'Swap').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await jump(page, 21)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('a swap after Back keeps the set already done', async ({ page }) => {
  await live(page, [block('Straight', [reps('push-up', 8, { restSec: 60 })])])
  await tap(page, 'Complete set')
  await expect(heading(page, 'Rest')).toBeVisible()
  await button(page, 'Back').click()
  await button(page, 'Swap').click(); await button(page, 'Easier: Knee push-up').click()
  await expect(heading(page, 'Knee push-up')).toBeVisible()
  await tap(page, 'Complete set')
  await expect.poll(async () => (await sets(page)).map(s => s.exerciseId).sort()).toEqual(['knee-push-up', 'push-up'])
})

test('a set saved under the old kind of id is replaced, not copied', async ({ page }) => {
  await live(page, [block('Straight', [reps('push-up', 8, { restSec: 60 })])])
  await page.evaluate(row => new Promise<void>(ok => {
    const q = indexedDB.open('calisthenics')
    q.onsuccess = () => { const t = q.result.transaction('sets', 'readwrite'); t.objectStore('sets').put(row); t.oncomplete = () => { q.result.close(); ok() } }
  }), aSet('push-up', 6, '2026-12-30', { id: 'sess:0', sessionId: 'sess', rpe: 9 }))
  await page.reload()
  await expect(page.getByText('Already saved: 6 reps.')).toBeVisible()
  await tap(page, 'Complete set')
  await expect(heading(page, 'Rest')).toBeVisible()
  expect((await sets(page)).map(s => `${s.id} ${s.value} ${s.rpe}`)).toEqual(['sess:0 6 9'])
})

test('with automatic rest off, a sleeping phone logs no hold that nobody started', async ({ page }) => {
  await live(page, [block('Straight', [hold('side-plank', 20, { perSide: true, restSec: 60 })])], { settings: { autoRest: false } })
  await jump(page, 6); await expect(page.getByText('Set 1 of 2, left side')).toBeVisible()
  await jump(page, 3600)
  await expect(heading(page, 'Get ready')).toBeVisible()
  await expect(timer(page)).toHaveText('0:05')
  await jump(page, 3600)
  expect((await sets(page)).map(s => s.side)).toEqual(['Left'])
})

for (const kind of ['Tabata', 'Emom'] as const) test(`with automatic rest off, the rest before ${kind} stays`, async ({ page }) => {
  await live(page, [block('Straight', [reps('push-up', 8, { restSec: 90 })], { rounds: 1 }), kind === 'Tabata' ? tabata([reps('squat', 10)]) : block('Emom', [reps('squat')], { durationSec: 120 })], { settings: { autoRest: false } })
  await tap(page, 'Complete set')
  await expect(heading(page, 'Rest')).toBeVisible()
  await expect(timer(page)).toHaveText(/1:\d\d/)
})

test('starting another routine after the last set keeps the workout as done, with its note', async ({ page }) => {
  await live(page, [block('Straight', [reps('push-up', 8)], { rounds: 1 })], { routines: [morning] })
  await tap(page, 'Complete set')
  await page.getByLabel('Note about this workout').fill('great')
  await expect.poll(async () => (await saved<{ note: string }>(page, 'live'))[0]?.note).toBe('great')
  await page.reload()
  await expect(page.getByLabel('Note about this workout')).toHaveValue('great')
  await page.goto('#/builder/r1')
  await button(page, 'Start Day 1').click()
  await button(page, 'Start this one').click()
  await expect.poll(() => saved(page, 'sessions')).toMatchObject([{ id: 'sess', status: 'Done', note: 'great' }])
})

test('the screen-lock warning goes once the lock is given', async ({ page }) => {
  await page.addInitScript(() => {
    let shown = 'hidden'
    Object.defineProperty(document, 'visibilityState', { get: () => shown, configurable: true })
    Object.assign(window, { show: () => { shown = 'visible'; document.dispatchEvent(new Event('visibilitychange')) } })
    Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => ({ release: async () => {}, addEventListener() {} }) }, configurable: true })
  })
  await live(page, [block('Straight', [reps('push-up')])])
  const warning = page.getByText('Your phone will not let us keep the screen on.', { exact: false })
  await expect(warning).toBeVisible()
  await page.evaluate(() => (window as unknown as { show(): void }).show())
  await expect(warning).toHaveCount(0)
})

test('a set that cannot be saved keeps the workout on its step', async ({ page }) => {
  await live(page, [block('Straight', [reps('push-up', 8, { restSec: 90 })])])
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'sets' && !(window as unknown as { room: boolean }).room) throw new DOMException('full', 'QuotaExceededError')
      return put.apply(this, args)
    }
  })
  await tap(page, 'Complete set')
  await expect(page.getByRole('alert')).toContainText('Not saved')
  await expect(heading(page, 'Full push-up')).toBeVisible()
  await page.evaluate(() => { (window as unknown as { room: boolean }).room = true })
  await tap(page, 'Complete set')
  await expect(heading(page, 'Rest')).toBeVisible()
  await expect.poll(() => values(page)).toEqual(['push-up 8'])
})

const morning: Program = { id: 'r1', name: 'Mornings', goal: '', level: 1, daysPerWeek: 1, equipment: [], days: [{ name: 'Day 1', blocks: [block('Straight', [reps('squat')])] }] }
/** A second tab on the same workout. `deaf` takes away the message between tabs, leaving only the check made on saving. */
async function secondTab(page: Page, hash: string) {
  const other = await page.context().newPage()
  await other.clock.install({ time: new Date(T0) })
  await other.goto(`#/${hash}`)
  return other
}
for (const deaf of [false, true]) test(`a tab left behind never writes over the other${deaf ? ', even without hearing from it' : ''}`, async ({ page, context }) => {
  if (deaf) await context.addInitScript(() => Object.defineProperty(window, 'BroadcastChannel', { value: undefined }))
  await live(page, [block('Straight', [reps('push-up', 8, { restSec: 30 })], { rounds: 3 })])
  const other = await secondTab(page, 'session')
  await expect(heading(other, 'Full push-up')).toBeVisible()
  await button(page, 'Reps done: more').click()
  await tap(page, 'Complete set'); await expect(heading(page, 'Rest')).toBeVisible()
  await button(page, 'End').click(); await button(page, 'End workout').click()
  await expect.poll(() => liveRows(page)).toEqual([])
  // the other tab still shows the first set, unless it has heard
  if (deaf) await tap(other, 'Complete set')
  await expect(other.getByRole('heading', { name: 'No workout running' })).toBeVisible()
  expect(await liveRows(page)).toEqual([])
  expect(await values(page)).toEqual(['push-up 9'])
})

test('a stale tab is refused while the workout is still running, whichever tab it is', async ({ page, context }) => {
  await context.addInitScript(() => Object.defineProperty(window, 'BroadcastChannel', { value: undefined }))
  await live(page, [block('Straight', [reps('push-up', 8, { restSec: 90 })], { rounds: 3 })])
  const other = await secondTab(page, 'session')
  await expect(heading(other, 'Full push-up')).toBeVisible()
  await button(page, 'Reps done: more').click()
  await tap(page, 'Complete set'); await expect(heading(page, 'Rest')).toBeVisible()
  await tap(other, 'Complete set'); await expect(heading(other, 'Rest')).toBeVisible()
  expect(await values(page)).toEqual(['push-up 9'])
  await tap(other, 'Skip'); await expect(heading(other, 'Full push-up')).toBeVisible()
  await expect.poll(async () => (await liveRows(page))[0]!.session.index).toBe(2)
  // now the first tab is the one behind: it still shows the rest
  await tap(page, 'Skip'); await expect(heading(page, 'Full push-up')).toBeVisible()
  expect((await liveRows(page))[0]!.session.index).toBe(2)
  expect(await values(page)).toEqual(['push-up 9'])
})

for (const deaf of [false, true]) test(`after erasing in one tab, another cannot write anything back${deaf ? ', even without hearing' : ''}`, async ({ page, context }) => {
  if (deaf) await context.addInitScript(() => Object.defineProperty(window, 'BroadcastChannel', { value: undefined }))
  await openApp(page, 'more/erase', { sets: [aSet('push-up', 8, '2026-12-29')] })
  const other = await context.newPage()
  await other.goto('#/more/settings')
  await expect(other.getByRole('button', { name: 'lb', exact: true })).toBeVisible()
  await page.getByLabel('Type ERASE to confirm').fill('ERASE')
  await button(page, 'Erase everything').click()
  await expect(page.getByRole('button', { name: 'Get started' })).toBeVisible()
  if (deaf) await button(other, 'lb').click()
  await expect(other.getByRole('button', { name: 'Get started' })).toBeVisible()
  expect(await saved(page, 'settings')).toEqual([])
  expect(await saved(page, 'sets')).toEqual([])
})

test('two quick setting changes both stick', async ({ page }) => {
  await openApp(page, 'more/settings')
  await expect(button(page, 'lb')).toBeVisible()
  await page.evaluate(() => { for (const [group, label] of [['Weight units', 'lb'], ['Automatic rest', 'Off']]) [...document.querySelectorAll('fieldset')].find(f => f.querySelector('legend')!.textContent === group)!.querySelectorAll('button').forEach(b => { if (b.textContent === label) b.click() }) })
  await expect.poll(async () => (await saved<Settings>(page, 'settings'))[0]).toMatchObject({ units: 'lb', autoRest: false })
})

test('a restore does not delete a workout running in another tab', async ({ page, context }) => {
  await context.addInitScript(() => Object.defineProperty(window, 'BroadcastChannel', { value: undefined }))
  await openApp(page, 'more/backup', { routines: [morning] })
  await expect(page.getByLabel('Restore a backup')).toBeVisible()
  const other = await context.newPage()
  await other.goto('#/builder/r1')
  await other.getByRole('button', { name: 'Start Day 1' }).click()
  await expect.poll(async () => (await liveRows(page)).length).toBe(1)
  const file = { app: 'calisthenics', schemaVersion: 1, exportedAt: 1_800_000_000_000, data: { settings: [], sets: [], sessions: [], routines: [], favourites: [], overrides: [], checkins: [] } }
  await page.getByLabel('Restore a backup').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
  await page.getByRole('button', { name: /^Replace with/ }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Finish or end your workout first' })).toBeVisible()
  expect(await liveRows(page)).toHaveLength(1)
})

test('a restore forgets unsaved routine drafts', async ({ page }) => {
  await openApp(page, 'builder')
  await page.getByLabel('Routine name').fill('Old draft')
  const drafts = () => page.evaluate(() => Object.keys(sessionStorage).filter(k => k.startsWith('calis-draft:')).length)
  await expect.poll(drafts).toBe(1)
  await page.goto('#/more/backup')
  const file = { app: 'calisthenics', schemaVersion: 1, exportedAt: 1_800_000_000_000, data: { settings: [], sets: [], sessions: [], routines: [], favourites: [], overrides: [], checkins: [] } }
  await page.getByLabel('Restore a backup').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
  await page.getByRole('button', { name: /^Replace with/ }).click()
  await expect.poll(drafts).toBe(0)
})
