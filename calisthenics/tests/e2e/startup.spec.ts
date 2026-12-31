import { expect } from '@playwright/test'
import { test } from './helpers.ts'

test.use({ serviceWorkers: 'block' })

test('refused storage is named, and a backup that cannot be made says so', async ({ page }) => {
  await page.addInitScript(() => { IDBFactory.prototype.open = () => { throw new DOMException('refused', 'SecurityError') } })
  await page.goto('')
  await expect(page.getByText('will not let the app open its saved data')).toBeVisible()
  await expect(page.getByText('Check your connection')).toHaveCount(0)
  await page.getByRole('button', { name: 'Save my backup' }).click()
  await expect(page.getByRole('alert')).toContainText('No backup was saved')
})

test('an engine that does not arrive is a connection problem, and the backup still works', async ({ page }) => {
  await page.route('**/engine.wasm', r => r.abort())
  await page.goto('')
  await expect(page.getByText('Check your connection')).toBeVisible()
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save my backup' }).click()])
  expect(file.suggestedFilename()).toBe('calisthenics-backup.json')
})
