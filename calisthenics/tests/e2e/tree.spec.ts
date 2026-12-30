import { expect, test, type Page } from '@playwright/test'
import { aSet, looksRight, openApp, saved } from './helpers.ts'

const nodes = (page: Page) => page.locator('.node')
const mastered = [1, 2, 3].map(n => aSet('wall-push-up', 15, '2026-03-04', { atMs: n }))

/** Measured on screen: no two nodes touch, and every name fits inside its own node. */
async function noOverlap(page: Page) {
  const faults = await page.evaluate(() => {
    const all = [...document.querySelectorAll<HTMLElement>('.node')].map(n => ({ id: n.dataset.node!, box: n.getBoundingClientRect(), parts: [...n.querySelectorAll('.ring,.label,.word')].map(p => p.getBoundingClientRect()), clipped: n.querySelector('.label')!.scrollHeight - n.querySelector('.label')!.clientHeight > 1, off: (() => { const r = n.querySelector('.ring')!.getBoundingClientRect(), i = n.querySelector('.ring .icon')!.getBoundingClientRect(); return Math.abs(r.x + r.width / 2 - i.x - i.width / 2) > 1.5 || Math.abs(r.y + r.height / 2 - i.y - i.height / 2) > 1.5 })() }))
    const hit = (a: DOMRect, b: DOMRect) => a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .5 && b.top < a.bottom - .5
    return all.flatMap((a, i) => [
      ...all.slice(i + 1).filter(b => hit(a.box, b.box)).map(b => `${a.id} overlaps ${b.id}`),
      ...(a.parts.some(p => p.left < a.box.left - .5 || p.right > a.box.right + .5 || p.bottom > a.box.bottom + .5) ? [`${a.id} spills out`] : []),
      ...(a.clipped ? [`${a.id} name is cut off`] : []),
      ...(a.off ? [`${a.id} icon is not in the middle of its ring`] : []),
    ])
  })
  expect(faults).toEqual([])
}

test('a phone shows one path at a time, without overlaps, and remembers which', async ({ page }) => {
  await openApp(page, 'tree', { sets: mastered })
  const group = page.getByRole('group', { name: 'Category' })
  for (const [name, count] of [['Push', 12], ['Pull', 9], ['Core', 10], ['Legs', 11], ['Skills', 10], ['Mobility', 8]] as const) {
    await group.getByRole('button', { name: new RegExp(`^${name}`) }).click()
    await expect(nodes(page)).toHaveCount(count); await noOverlap(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  }
  await expect(group.getByRole('button', { name: /^Push/ })).toContainText('1/12')
  await page.reload(); await expect(group.getByRole('button', { name: /^Mobility/ })).toHaveAttribute('aria-pressed', 'true')
})

test('a node says its standard, what is missing, and can be trained anyway', async ({ page }) => {
  await openApp(page, 'tree')
  await page.locator('[data-node="push-up"]').click()
  const d = page.getByRole('dialog', { name: 'Full push-up' })
  await expect(d).toContainText('3 sets of 12 reps in one session')
  await expect(d).toContainText('Knee push-up: 3 sets of 12 reps in one session. Still to do.')
  await expect(d).toContainText('Missing: Knee push-up.')
  await d.getByRole('button', { name: 'Train anyway' }).click(); await d.getByRole('button', { name: 'Yes, train it' }).click()
  await expect(d.locator('.state-Training')).toBeVisible()
  expect(await saved(page, 'overrides')).toMatchObject([{ exerciseId: 'push-up', state: 'Training', reason: 'User' }])
  await expect(page.locator('[data-node="push-up"]')).toHaveClass(/Training/)
  await d.getByRole('button', { name: 'Undo train anyway' }).click()
  await expect(d.locator('.state-Locked')).toBeVisible()
  await d.getByRole('link', { name: 'Open exercise' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Full push-up' })).toBeVisible()
})

test('missing equipment is said in words', async ({ page }) => {
  await openApp(page, 'tree')
  await expect(page.locator('[data-node="incline-push-up"]')).toContainText('no kit')
  await page.locator('[data-node="incline-push-up"]').click()
  await expect(page.getByRole('dialog')).toContainText('You do not have the equipment: bench.')
})

test('the list gives the same information and works by keyboard', async ({ page }) => {
  await openApp(page, 'tree')
  await page.getByRole('button', { name: 'List', exact: true }).focus(); await page.keyboard.press('Enter')
  await expect(page.locator('.tree-list li.panel')).toHaveCount(60)
  const item = page.locator('.tree-list li.panel', { has: page.getByRole('heading', { name: 'Full push-up', exact: true }) })
  await expect(item).toContainText('Locked')
  await expect(item).toContainText('To master: 3 sets of 12 reps in one session.')
  await expect(item).toContainText('0% of the standard')
  await expect(item).toContainText('Missing: Knee push-up.')
  const details = page.getByRole('button', { name: 'Details: Full push-up' })
  await details.focus(); await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Full push-up' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(details).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByRole('link', { name: 'Full push-up', exact: true })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Full push-up' })).toBeVisible()
  await page.goBack(); await expect(page.locator('.tree-list li.panel')).toHaveCount(60)
})

test.describe('on a wide screen', () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false })

  test('the whole graph is drawn without overlaps and can be moved and zoomed', async ({ page }) => {
    await openApp(page, 'tree', { sets: mastered })
    await expect(nodes(page)).toHaveCount(60); await noOverlap(page)
    const at = async () => (await page.locator('[data-node="push-up"]').boundingBox())!
    const inside = () => page.evaluate(() => {
      const p = document.querySelector('.port')!.getBoundingClientRect()
      return [...document.querySelectorAll('.node')].filter(n => { const r = n.getBoundingClientRect(); return r.left >= p.left - 1 && r.right <= p.right + 1 && r.top >= p.top - 1 && r.bottom <= p.bottom + 1 }).length
    })
    const start = await at()
    await page.mouse.move(start.x + 40, start.y + 40); await page.mouse.down(); await page.mouse.move(start.x - 160, start.y - 60, { steps: 8 }); await page.mouse.up()
    await expect.poll(async () => (await at()).x).toBeLessThan(start.x - 100)
    await expect(page.getByRole('dialog')).toHaveCount(0) // a drag that starts on a node does not open it
    await page.getByRole('button', { name: 'Fit' }).click()
    await expect.poll(inside).toBe(60); await noOverlap(page)
    const small = (await at()).width
    await page.getByRole('button', { name: 'Zoom in' }).click()
    await expect.poll(async () => (await at()).width).toBeGreaterThan(small * 1.2)
    await page.getByRole('button', { name: 'Zoom out' }).click()
    await expect.poll(async () => (await at()).width).toBeLessThan(small * 1.05)
    const p = await at(); await page.mouse.move(p.x, p.y); await page.mouse.wheel(0, -400)
    await expect.poll(async () => (await at()).width).toBeGreaterThan(small * 1.4)
    await page.getByRole('button', { name: 'Fit' }).click()
    await page.locator('[data-node="push-up"]').click()
    await expect(page.getByRole('dialog', { name: 'Full push-up' })).toBeVisible()
  })

  test('a node reached by keyboard is brought into view', async ({ page }) => {
    await openApp(page, 'tree')
    await expect(nodes(page)).toHaveCount(60)
    const last = nodes(page).last()
    await page.getByRole('button', { name: 'List', exact: true }).focus(); await page.keyboard.press('Tab')
    await last.evaluate((e: HTMLElement) => e.focus())
    await expect(last).toBeInViewport({ ratio: 1 })
  })

  for (const theme of ['dark', 'light'] as const) test(`is readable and reachable, ${theme}`, async ({ page }) => {
    await openApp(page, 'tree', { settings: { theme }, sets: mastered })
    await expect(nodes(page)).toHaveCount(60); await looksRight(page)
    await page.getByRole('button', { name: 'List', exact: true }).click(); await looksRight(page)
  })
})

test('the current rings pulse, and hold still when motion is reduced', async ({ page }) => {
  const pulse = () => page.locator('[data-node="wall-push-up"] .ring').evaluate(e => getComputedStyle(e, '::after').animationName)
  await openApp(page, 'tree')
  await expect(page.locator('[data-node="wall-push-up"]')).toHaveClass(/current/)
  expect(await pulse()).toBe('ember')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await pulse()).toBe('none')
})

for (const theme of ['dark', 'light'] as const) test(`the tree, its sheet and its list are readable and reachable, ${theme}`, async ({ page }) => {
  await openApp(page, 'tree', { settings: { theme }, sets: mastered })
  await expect(nodes(page)).toHaveCount(12); await looksRight(page)
  await page.locator('[data-node="push-up"]').click(); await expect(page.getByRole('dialog')).toBeVisible(); await looksRight(page)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'List', exact: true }).click(); await expect(page.locator('.tree-list li.panel')).toHaveCount(60); await looksRight(page)
})
