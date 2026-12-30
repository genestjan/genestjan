import { expect, test, type Locator, type Page } from '@playwright/test'
import type { Program } from '../../src/contract.ts'
import { looksRight, openApp, saved } from './helpers.ts'

test.use({ contextOptions: { reducedMotion: 'reduce' } })

const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true })
const block = (page: Page, n: number, kind: string) => page.getByRole('listitem', { name: `Block ${n}: ${kind}`, exact: true })
const routines = (page: Page) => saved<Program>(page, 'routines')
async function add(page: Page, n: number, exercise: string) {
  await button(page, `Add exercise to block ${n}`).click()
  const picker = page.getByRole('dialog')
  await picker.getByRole('searchbox', { name: 'Search' }).fill(exercise)
  await picker.getByRole('button', { name: new RegExp(`^${exercise}`) }).first().click()
  await expect(picker).toBeHidden()
}
const routine: Program = {
  id: 'r1', name: 'Mornings', goal: '', level: 1, daysPerWeek: 1, equipment: [],
  days: [{ name: 'Day 1', blocks: [
    { kind: 'Straight', rounds: 2, durationSec: 0, workSec: 0, restSec: 0, items: [{ exerciseId: 'push-up', measure: 'Reps', target: 8, perSide: false, tempo: null, restSec: 60 }, { exerciseId: 'squat', measure: 'Reps', target: 10, perSide: false, tempo: null, restSec: 60 }] },
    { kind: 'Amrap', rounds: 1, durationSec: 300, workSec: 0, restSec: 0, items: [{ exerciseId: 'plank', measure: 'Seconds', target: 20, perSide: false, tempo: null, restSec: 0 }] },
  ] }],
}

test('a routine with every kind of block is built, saved, edited, started and deleted', async ({ page }) => {
  await openApp(page, 'builder')
  await expect(page.getByRole('heading', { name: 'New routine' })).toBeVisible()
  const kinds: [string, string, string][] = [['Straight sets', 'Straight sets', 'Full push-up'], ['Superset', 'Superset', 'Inverted row'], ['Circuit', 'Circuit', 'Bodyweight squat'], ['EMOM', 'EMOM', 'Full push-up'], ['AMRAP', 'AMRAP', 'Bodyweight squat'], ['Tabata', 'Tabata', 'Plank']]
  for (const [i, [add_, kind, ex]] of kinds.entries()) {
    await button(page, add_).click()
    await expect(block(page, i + 1, kind).getByRole('alert')).toHaveText('A block needs 1 to 30 exercises.')
    await add(page, i + 1, ex)
    await expect(block(page, i + 1, kind).getByRole('alert')).toHaveCount(0)
  }
  // only the fields a kind uses
  await expect(block(page, 1, 'Straight sets').getByLabel('Sets', { exact: true })).toHaveValue('3')
  await expect(block(page, 1, 'Straight sets').getByLabel('Full push-up reps', { exact: true })).toHaveValue('8')
  await expect(block(page, 1, 'Straight sets').getByLabel('Full push-up rest (s)', { exact: true })).toHaveValue('90')
  await expect(block(page, 4, 'EMOM').getByLabel('Length (min)', { exact: true })).toHaveValue('10')
  await expect(block(page, 4, 'EMOM').getByLabel('Rounds', { exact: true })).toHaveCount(0)
  await expect(block(page, 6, 'Tabata').getByLabel('Work (s)', { exact: true })).toHaveValue('20')
  await expect(block(page, 6, 'Tabata').getByLabel('Plank hold (s)', { exact: true })).toHaveCount(0)
  await expect(page.locator('.estimate')).toContainText(/About \d+ min, \d+ sets/)

  await button(page, 'Save').click()
  await expect(page.getByRole('alert')).toHaveText('Give the routine a name.')
  await page.getByLabel('Routine name').fill('All <i>kinds</i>')
  await block(page, 1, 'Straight sets').getByLabel('Tempo for Full push-up').selectOption({ label: 'Slow lower 3-1-1-0' })
  await button(page, 'Save').click()
  await expect(page.getByRole('heading', { name: 'Edit routine' })).toBeVisible()
  const [first] = await routines(page)
  expect(page.url()).toContain(`#/builder/${first!.id}`)
  expect(first!.name).toBe('All <i>kinds</i>')
  expect(first!.days[0]!.blocks.map(b => [b.kind, b.rounds, b.durationSec, b.workSec, b.restSec])).toEqual([['Straight', 3, 0, 0, 0], ['Superset', 3, 0, 0, 90], ['Circuit', 3, 0, 0, 90], ['Emom', 1, 600, 0, 0], ['Amrap', 1, 600, 0, 0], ['Tabata', 8, 0, 20, 10]])
  expect(first!.days[0]!.blocks[0]!.items[0]).toMatchObject({ exerciseId: 'push-up', target: 8, restSec: 90, tempo: { down: 3, pause: 1, up: 1, top: 0 } })
  expect(first!.days[0]!.blocks[5]!.items[0]).toMatchObject({ exerciseId: 'plank', measure: 'Seconds', target: 20, tempo: null })

  await page.reload()
  await expect(page.getByLabel('Routine name')).toHaveValue('All <i>kinds</i>')
  await button(block(page, 1, 'Straight sets'), 'Sets: more').click()
  await button(page, 'Save').click()
  await expect.poll(async () => (await routines(page))[0]!.days[0]!.blocks[0]!.rounds).toBe(4)
  expect(await routines(page)).toHaveLength(1)

  await button(page, 'Start Day 1').click()
  await expect(page.getByRole('heading', { level: 1, name: 'Full push-up' })).toBeVisible()
  await expect(page.getByText('Set 1 of 4')).toBeVisible()
  await expect.poll(() => saved(page, 'live')).toMatchObject([{ programId: first!.id, dayIndex: 0 }])

  await page.goto(`#/builder/${first!.id}`)
  await button(page, 'Start Day 1').click()
  await expect(page.getByRole('dialog', { name: 'A workout is already running' })).toBeVisible()
  await button(page, 'Close').click()
  await button(page, 'Delete routine').click()
  await button(page.getByRole('dialog'), 'Delete').click()
  await expect.poll(() => routines(page)).toEqual([])
})

test('rows are reordered with the keyboard, copied, deleted and brought back', async ({ page }) => {
  await openApp(page, 'builder/r1', { routines: [routine] })
  const straight = () => page.locator('.items').first().locator(':scope > li h3')
  await expect(straight()).toHaveText(['Full push-up', 'Bodyweight squat'])
  await button(page, 'Move Full push-up down').focus()
  await page.keyboard.press('Enter')
  await expect(straight()).toHaveText(['Bodyweight squat', 'Full push-up'])
  await expect(button(page, 'Move Full push-up down')).toBeFocused()
  await expect(button(page, 'Move Full push-up down')).toHaveAttribute('aria-disabled', 'true')
  await expect(page.locator('[aria-live]')).toHaveText('Full push-up moved to place 2 of 2.')
  await button(page, 'Move block 2 up').focus()
  await page.keyboard.press('Space')
  await expect(block(page, 1, 'AMRAP')).toBeVisible()
  await expect(button(page, 'Move block 1 up')).toBeFocused()

  await button(page, 'Copy block 1').click()
  await expect(block(page, 2, 'AMRAP')).toBeVisible()
  await button(page, 'Delete block 2').click()
  await expect(block(page, 2, 'AMRAP')).toHaveCount(0)
  await button(page, 'Undo').click()
  await expect(block(page, 2, 'AMRAP')).toBeVisible()
  await button(page, 'Delete Bodyweight squat').click()
  await expect(page.getByText('Deleted Bodyweight squat.')).toBeVisible()
  await button(page, 'Undo').click()
  await expect(button(page, 'Delete Bodyweight squat')).toBeVisible()

  await button(page, 'Copy day').click()
  await expect(button(page, 'Day 1 copy')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Delete day').click()
  await expect(button(page, 'Day 1 copy')).toHaveCount(0)
  await button(page, 'Undo').click()
  await expect(button(page, 'Day 1 copy')).toBeVisible()
  await button(page, 'Save').click()
  await expect.poll(async () => (await routines(page))[0]!.days.map(d => d.blocks.map(b => b.kind))).toEqual([['Amrap', 'Amrap', 'Straight'], ['Amrap', 'Amrap', 'Straight']])
})

test('engine refusals show next to the block and nothing broken is saved', async ({ page }) => {
  await openApp(page, 'builder/r1', { routines: [routine] })
  const first = block(page, 1, 'Straight sets')
  await first.getByLabel('Full push-up reps', { exact: true }).fill('0'); await first.getByLabel('Full push-up reps', { exact: true }).blur()
  await expect(first.getByRole('alert')).toHaveText('Full push-up: An exercise needs a name, a target above 0 and a rest of 60 minutes or less.')
  await expect(button(page, 'Start Day 1')).toBeDisabled()
  await first.getByLabel('Sets', { exact: true }).fill('99'); await first.getByLabel('Sets', { exact: true }).blur()
  await expect(first.getByRole('alert')).toHaveText('Rounds must be 1 to 50.')
  await button(page, 'Save').click()
  await expect(page.locator('.savebar').getByRole('alert')).toHaveText('Fix the marked blocks in Day 1.')
  expect((await routines(page))[0]!.days[0]!.blocks[0]!.rounds).toBe(2)
})

test('leaving with changes asks first', async ({ page }) => {
  await openApp(page, 'builder/r1', { routines: [routine] })
  await page.getByLabel('Routine name').fill('Evenings')
  await button(page, 'Back').click()
  await button(page, 'Keep editing').click()
  await expect(page.getByLabel('Routine name')).toHaveValue('Evenings')
  await button(page, 'Back').click()
  await button(page, 'Leave without saving').click()
  await expect(page).toHaveURL(/#\/$/)
  expect((await routines(page))[0]!.name).toBe('Mornings')
})

test('unsaved changes survive another page and a reload, until they are saved or dropped', async ({ page }) => {
  await openApp(page, 'builder/r1', { routines: [routine] })
  const name = page.getByLabel('Routine name')
  await name.fill('Evenings')
  await page.getByRole('link', { name: 'Library' }).click()
  await expect(page).toHaveURL(/library/)
  await page.goBack(); await expect(name).toHaveValue('Evenings')
  await expect(page.getByText('Your unsaved changes are back.')).toBeVisible()
  await page.reload(); await expect(name).toHaveValue('Evenings')
  expect((await routines(page))[0]!.name).toBe('Mornings')
  await button(page, 'Back').click(); await button(page, 'Leave without saving').click()
  await expect(page.getByRole('region', { name: 'Next workout' })).toBeVisible()
  await page.goto('#/builder/r1'); await expect(name).toHaveValue('Mornings')
})

test('a ready-made program is copied into a new routine', async ({ page }) => {
  await openApp(page, 'builder/beginner-full-body')
  await expect(page.getByLabel('Routine name')).toHaveValue('Absolute Beginner Full Body (my copy)')
  await button(page, 'Save').click()
  await expect(page.getByRole('heading', { name: 'Edit routine' })).toBeVisible()
  const [copy] = await routines(page)
  expect(copy!.id).not.toBe('beginner-full-body')
  expect(copy!.days).toHaveLength(2)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Edit routine' })).toBeVisible()
  expect(await routines(page)).toHaveLength(1)
})

test('a pulling exercise keeps its way up first in any tempo picked', async ({ page }) => {
  await openApp(page, 'builder')
  await page.getByLabel('Routine name').fill('Pulls')
  await button(page, 'Straight sets').click(); await add(page, 1, 'Pull-up')
  await page.getByLabel('Tempo for Pull-up').selectOption({ label: 'Slow lower 3-1-1-0' })
  await expect(page.locator('.fields.four .numf > span')).toHaveText(['Up (s)', 'Top (s)', 'Down (s)', 'Pause (s)'])
  await button(page, 'Save').click()
  await expect.poll(async () => (await routines(page))[0]?.days[0]!.blocks[0]!.items[0]!.tempo).toEqual({ down: 3, pause: 1, up: 1, top: 0, upFirst: true })
})

for (const theme of ['dark', 'light'] as const) test(`the builder is readable and reachable, ${theme}`, async ({ page }) => {
  await openApp(page, 'builder/r1', { routines: [routine], settings: { theme } })
  // the theme is set just after the first paint; checking colours before that reads a half-changed page
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
  await expect(page.getByRole('heading', { name: 'Edit routine' })).toBeVisible()
  await page.getByLabel('Tempo for Full push-up').selectOption('own')
  await looksRight(page)
  await button(page, 'Delete block 2').click(); await looksRight(page)
})

test('starting over a running workout asks, and the old one is kept as stopped', async ({ page }) => {
  await openApp(page, 'builder/r1', { routines: [routine] })
  await button(page, 'Start Day 1').click()
  await button(page, 'Complete set').click()
  await expect.poll(async () => (await saved(page, 'sets')).length).toBe(1)
  const [old] = await saved<{ sessionId: string }>(page, 'live')
  await page.goto('#/builder/r1')
  await button(page, 'Start Day 1').click()
  await button(page.getByRole('dialog', { name: 'A workout is already running' }), 'Start this one').click()
  await expect(page.getByText('Set 1 of 2')).toBeVisible()
  await expect.poll(() => saved(page, 'sessions')).toMatchObject([{ id: old!.sessionId, status: 'Stopped', programId: 'r1' }])
  expect((await saved<{ sessionId: string }>(page, 'live'))[0]!.sessionId).not.toBe(old!.sessionId)
})

test('a routine stops at the 200 blocks a restore accepts, for copies and for saving', async ({ page }) => {
  const block = { kind: 'Straight' as const, rounds: 1, durationSec: 0, workSec: 0, restSec: 0, items: [{ exerciseId: 'push-up', measure: 'Reps' as const, target: 5, perSide: false, tempo: null, restSec: 0 }] }
  const long = (id: string, rest: number) => ({ id, name: id, goal: '', level: 1, daysPerWeek: 2, equipment: [], days: [{ name: 'One', blocks: [block] }, { name: 'Two', blocks: Array.from({ length: rest }, () => block) }] })
  const message = page.getByRole('alert').filter({ hasText: 'at most 200 blocks' })
  await openApp(page, 'builder/full', { routines: [long('full', 199), long('over', 200)] })
  await page.getByRole('button', { name: 'Copy block 1' }).click()
  await expect(message).toBeVisible()
  await expect(page.getByRole('button', { name: 'Copy block 2' })).toHaveCount(0)
  await page.getByLabel('Routine name').fill('full!')
  await expect(message).toHaveCount(0)
  await page.getByRole('button', { name: 'Copy day' }).click()
  await expect(message).toBeVisible()
  await expect(page.getByRole('button', { name: 'One copy' })).toHaveCount(0)
  await page.goto('#/builder/over')
  await page.getByLabel('Routine name').fill('longer')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(message).toBeVisible()
  expect((await saved(page, 'routines')).map(r => r.name)).toEqual(['full', 'over'])
})
