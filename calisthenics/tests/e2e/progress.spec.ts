import { expect, test, type Page } from '@playwright/test'
import type { Program, SessionLog, SetLog } from '../../src/contract.ts'
import { aSet, looksRight, openApp, saved } from './helpers.ts'

const now = new Date('2026-12-30T10:00:00') // a Wednesday
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const session = (id: string, programId: string, dayIndex: number, day: string, status: SessionLog['status'] = 'Done'): SessionLog =>
  ({ id, programId, dayIndex, day, startedAtMs: Date.parse(`${day}T09:00:00`), endedAtMs: Date.parse(`${day}T09:30:00`), status, note: '' })
/** Three sets of one exercise in one session. */
const three = (value: number, day: string, exerciseId = 'push-up', sessionId = `s-${day}`): SetLog[] => [0, 1, 2].map(i => aSet(exerciseId, value, day, { sessionId, atMs: Date.parse(`${day}T09:0${i}:00`) }))
const routine: Program = { id: 'mine', name: 'My push', goal: '', level: 1, daysPerWeek: 1, equipment: [], days: [{ name: 'Press', blocks: [{ kind: 'Straight', rounds: 3, durationSec: 0, workSec: 0, restSec: 0, items: [{ exerciseId: 'push-up', measure: 'Reps', target: 10, perSide: false, tempo: null, restSec: 60 }] }] }] }

test.beforeEach(async ({ page }) => { await page.clock.install({ time: now }) })

test('the next workout is the day after the last one, and a stopped day is offered again', async ({ page }) => {
  await openApp(page, '', { sets: three(5, '2026-12-28', 'dip', 'a'), sessions: [session('a', 'push-pull-legs', 0, '2026-12-28')], settings: { equipment: ['floor', 'wall', 'pull-up-bar', 'dip-bars'] } })
  await expect(page.getByRole('heading', { name: 'Good morning' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Push, Pull, Legs: Pull' })).toBeVisible()
  const start = page.getByRole('button', { name: 'Start Pull', exact: true })
  expect((await start.boundingBox())!.y).toBeGreaterThan(844 * 2 / 3)

  await openApp(page, '', { sets: three(5, '2026-12-29', 'dip', 'b'), sessions: [session('b', 'push-pull-legs', 2, '2026-12-29', 'Stopped')] })
  await expect(page.getByRole('heading', { name: 'Push, Pull, Legs: Legs' })).toBeVisible()
})

test('a day is fitted to the last session, says what changed, and can be put back', async ({ page }) => {
  await openApp(page, '', { routines: [routine], sets: three(7, '2026-12-28', 'push-up', 'a'), sessions: [session('a', 'mine', 0, '2026-12-28')] })
  const next = region(page, 'Next workout')
  await expect(next.getByText('Adjusted for you')).toBeVisible()
  await expect(next.getByText('Full push-up: 10 reps to 8 reps.')).toBeVisible()
  await next.getByRole('checkbox', { name: 'Use the original plan' }).check()
  await expect(next.getByRole('listitem').filter({ hasText: /^Full push-up10 reps$/ })).toBeVisible()
  await next.getByRole('checkbox', { name: 'Use the original plan' }).uncheck()
  await page.getByRole('button', { name: 'Start Press' }).click()
  await expect(page.getByText('Set 1 of 3')).toBeVisible()
  await expect(page.locator('.big-num')).toHaveText('8')
  expect(await saved(page, 'live')).toMatchObject([{ programId: 'mine', dayIndex: 0 }])
  await page.goto('#/')
  await expect(page.getByRole('button', { name: 'Return to your workout' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start Press' })).toHaveCount(0)
  expect(await saved(page, 'routines')).toEqual([routine])
})

test('choosing a program shows what it needs and puts it next', async ({ page }) => {
  await openApp(page, '')
  await expect(page.getByRole('heading', { name: 'Minimalist 20 Minutes: Every minute' })).toBeVisible()
  await page.getByRole('link', { name: 'Choose a programme' }).click()
  await expect(page.getByRole('button', { name: /^Choose / })).toHaveCount(5)
  const ppl = region(page, 'Push, Pull, Legs')
  await expect(ppl).toContainText('You do not have: dip bars, pull-up bar.')
  await expect(ppl).toContainText(/about \d+( to \d+)? min/)
  await looksRight(page)
  await page.getByRole('button', { name: 'Choose Core and Mobility' }).click()
  await expect(page.getByRole('heading', { name: 'Core and Mobility: Front' })).toBeVisible()
  await page.getByRole('button', { name: 'Start Core and Mobility, Sides' }).click()
  await expect(page.getByRole('dialog', { name: 'Core and Mobility: Sides' })).toBeVisible()
  await page.getByRole('button', { name: 'Start workout' }).click()
  await expect.poll(() => saved(page, 'live')).toMatchObject([{ programId: 'core-mobility', dayIndex: 1 }])
})

test('own routines can be started, edited and made', async ({ page }) => {
  await openApp(page, '', { routines: [routine] })
  const mine = region(page, 'My workouts')
  await expect(mine.getByRole('button', { name: 'Start My push, Press' })).toBeVisible()
  await expect(mine.getByRole('link', { name: 'Edit My push' })).toHaveAttribute('href', '#/builder/mine')
  await expect(mine.getByRole('link', { name: 'New routine' })).toHaveAttribute('href', '#/builder')
})

test('the check-in is kept once a day, can be changed, and changes the advice', async ({ page }) => {
  await openApp(page, '', { sets: three(9, '2026-12-28') })
  const next = region(page, 'Next step'), card = region(page, 'Check-in')
  await expect(next).toContainText('You finished every set last time, so go for 3 sets of 10 reps.')
  for (const name of ['Sleep 1 of 5, very poor', 'Soreness 5 of 5, very sore', 'Energy 2 of 5, low']) await card.getByRole('button', { name }).click()
  await card.getByRole('button', { name: 'Save check-in' }).click()
  await expect(card).toContainText('Sleep: very poor · Soreness: very sore · Energy: low')
  await expect(next).toContainText('take it lighter with 2 sets of 8 reps.')
  await card.getByRole('button', { name: 'Change' }).click()
  for (const name of ['Sleep 4 of 5, good', 'Soreness 1 of 5, none']) await card.getByRole('button', { name }).click()
  await card.getByRole('button', { name: 'Save check-in' }).click()
  await expect(next).toContainText('go for 3 sets of 10 reps.')
  expect(await saved(page, 'checkins')).toEqual([{ day: '2026-12-30', sleep: 4, soreness: 1, energy: 2, ill: false }])
})

for (const [zone, offset] of [['Asia/Manila', '+08:00'], ['America/Los_Angeles', '-08:00']] as const) test.describe(`in ${zone}`, () => {
  test.use({ timezoneId: zone })
  test('today is the local day, across midnight, and the streak follows it', async ({ page }) => {
    const at = (t: string) => Date.parse(`${t}${offset}`)
    await page.clock.setSystemTime(at('2026-12-30T23:59:00'))
    await openApp(page, '', { sets: [aSet('push-up', 9, '2026-12-30', { atMs: at('2026-12-30T23:00:00') })] })
    await expect(page.getByText('Wednesday 30 December')).toBeVisible()
    const week = region(page, 'This week')
    await expect(week.getByRole('listitem').filter({ hasText: 'Today' })).toHaveText('Wed30TrainedToday')
    await expect(week).toContainText('1training day in your streak')

    await page.clock.fastForward(120_000)
    await expect(page.getByText('Thursday 31 December')).toBeVisible()
    await expect(week.getByRole('listitem').filter({ hasText: 'Today' })).toHaveText('Thu31Today')
    await expect(week).toContainText('1training day in your streak')

    // A set logged just after midnight belongs to the new day.
    await page.goto('#/exercise/wall-push-up')
    await page.getByRole('button', { name: /^Start \d/ }).click()
    await page.getByRole('button', { name: 'Complete set' }).click()
    await expect.poll(async () => (await saved<SetLog>(page, 'sets')).map(s => s.day).sort()).toEqual(['2026-12-30', '2026-12-31'])
    await page.goto('#/progress')
    await expect(page.getByRole('button', { name: 'Wednesday 30 December, 1 session, 1 set', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Thursday 31 December, today, 1 session, 1 set', exact: true })).toBeVisible()

    // Three full days off end the streak.
    await page.clock.setSystemTime(at('2027-01-04T08:00:00'))
    await page.clock.runFor(20_000)
    await expect(region(page, 'Level and streak')).toContainText('Streak0')
    await expect(region(page, 'Level and streak')).toContainText('Best streak2')
  })
})

/** Two weeks of known numbers. */
const history = (): SetLog[] => [
  ...three(8, '2026-12-22'), ...three(10, '2026-12-29'),
  aSet('plank', 30, '2026-12-29', { sessionId: 's-2026-12-29', measure: 'Seconds', atMs: Date.parse('2026-12-29T09:10:00') }),
]
const rows = (page: Page, title: string) => region(page, title === 'Reps' || title === 'Hold seconds' ? 'Volume per week' : 'Best set per session').locator('figure', { has: page.getByRole('heading', { name: title, exact: true }) }).locator('tbody tr')

test('the charts and bests show the logged numbers, reps and holds apart', async ({ page }) => {
  await openApp(page, 'progress', { sets: history(), checkins: [{ day: '2026-12-29', sleep: 4, soreness: 2, energy: 3 }] })
  await expect(rows(page, 'Reps')).toHaveCount(8)
  await expect(rows(page, 'Reps').nth(6)).toHaveText('21 Dec24 reps')
  await expect(rows(page, 'Reps').nth(7)).toHaveText('28 Dec30 reps')
  await expect(rows(page, 'Hold seconds').nth(6)).toHaveText('21 Dec0 s')
  await expect(rows(page, 'Hold seconds').nth(7)).toHaveText('28 Dec30 s')
  await page.getByRole('combobox', { name: 'Exercise' }).selectOption('push-up')
  await expect(rows(page, 'Full push-up')).toHaveText(['22 Dec8 reps', '29 Dec10 reps'])
  await expect(region(page, 'Personal bests').getByRole('link', { name: /Full push-up/ })).toContainText('10 reps')
  await expect(region(page, 'Readiness')).toContainText('4, good')
  await page.getByRole('group', { name: /^Reps, chart/ }).focus()
  await page.keyboard.press('ArrowLeft')
  await expect(region(page, 'Volume per week').locator('.readout').first()).toHaveText('21 Dec 24 reps')
  await page.getByText('Reps as a table').click()
  await expect(rows(page, 'Reps').first()).toBeVisible()
  await expect(region(page, 'Trophies').getByRole('listitem').filter({ hasText: 'First session' })).toContainText('Earned 22 Dec 2026')
  await expect(region(page, 'Trophies').getByRole('listitem')).toHaveCount(9)
})

test('deleting a set asks first and then updates everything', async ({ page }) => {
  await openApp(page, 'progress', { sets: [aSet('push-up', 20, '2026-12-30'), aSet('push-up', 11, '2026-12-30', { atMs: Date.parse('2026-12-30T10:05:00') })] })
  const level = region(page, 'Level and streak'), bests = region(page, 'Personal bests')
  await expect(level).toContainText('130 XP')
  await expect(bests).toContainText('20 reps')
  await page.getByRole('button', { name: 'Delete set: Full push-up, 20 reps' }).click()
  await page.getByRole('button', { name: 'Keep it' }).click()
  expect(await saved(page, 'sets')).toHaveLength(2)
  await page.getByRole('button', { name: 'Delete set: Full push-up, 20 reps' }).click()
  await page.getByRole('button', { name: 'Delete set', exact: true }).click()
  await expect(bests).toContainText('11 reps')
  await expect(bests).not.toContainText('20 reps')
  await expect(rows(page, 'Full push-up')).toHaveText(['30 Dec11 reps'])
  await expect(region(page, 'Sessions')).toContainText('1 set')
  await expect(region(page, 'Volume per week')).toContainText('11 reps')
  expect(await saved(page, 'sets')).toHaveLength(1)
  await page.getByRole('button', { name: 'Delete set: Full push-up, 11 reps' }).click()
  await page.getByRole('button', { name: 'Delete set', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Your story starts with one set' })).toBeVisible()
  await expect(level).toContainText('Streak0')
})

test('with nothing logged there are no charts and no made-up numbers', async ({ page }) => {
  await openApp(page, 'progress')
  await expect(page.getByRole('heading', { name: 'Your story starts with one set' })).toBeVisible()
  await expect(page.locator('figure')).toHaveCount(0)
  await expect(region(page, 'Level and streak')).toContainText('0 XP')
  await expect(region(page, 'Readiness')).toContainText('check-in')
})

for (const theme of ['dark', 'light'] as const) test(`Today and Progress are readable and reachable, ${theme}`, async ({ page }) => {
  const data = { settings: { theme }, routines: [routine], sets: history(), sessions: [session('s-2026-12-29', 'mine', 0, '2026-12-29')], checkins: [{ day: '2026-12-29', sleep: 4, soreness: 2, energy: 3 }] }
  await openApp(page, '', data)
  await expect(page.getByRole('heading', { name: 'My push: Press' })).toBeVisible(); await looksRight(page)
  await page.goto('#/progress'); await expect(page.getByRole('heading', { name: 'Personal bests' })).toBeVisible(); await looksRight(page)
})
