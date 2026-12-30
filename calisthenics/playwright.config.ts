import { defineConfig, devices } from '@playwright/test'

const site = `http://localhost:${process.env.PORT ?? 4173}/calisthenics/`

export default defineConfig({
  testDir: 'tests/e2e', fullyParallel: true, workers: 3, timeout: 30_000, reporter: [['line']],
  use: { baseURL: site, trace: 'off' },
  projects: [{ name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 } }],
  webServer: { command: 'npm run build && npm run preview', url: site, reuseExistingServer: !process.env.CI, timeout: 60_000 },
})
