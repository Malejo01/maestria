import { defineConfig, devices } from '@playwright/test'

/** BW6 · Config mínima: sin `webServer` (el servidor de staging ya está levantado por el lead; en :3300 con `E2E_BASE`). */
export default defineConfig({
  testDir: '.',
  workers: 1,
  fullyParallel: false,
  timeout: 300_000,
  expect: { timeout: 20_000 },
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE, // sin valor por defecto: el spec se saltea sin E2E_BASE (guardia CJ1 de loop6)
    locale: 'es-AR',
    timezoneId: 'America/Argentina/Buenos_Aires',
    actionTimeout: 20_000,
    navigationTimeout: 60_000,
    ...devices['Desktop Chrome'],
  },
})
