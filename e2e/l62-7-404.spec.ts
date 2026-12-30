import { expect, test } from '@playwright/test'
import { BASE } from './base'

/**
 * L62-7 · Sin sesión, una dirección mal escrita da 404 (antes mandaba al ingreso) y las protegidas siguen yendo al ingreso.
 * No escribe nada ni usa IA.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l62-7-404.spec.ts --workers=1
 */
test('una dirección que no existe da 404', async ({ request }) => {
  for (const ruta of ['/profe', '/alumno']) {
    const r = await request.get(`${BASE}${ruta}`, { maxRedirects: 0 })
    expect(r.status(), ruta).toBe(404)
  }
})

test('las protegidas siguen mandando al ingreso', async ({ request }) => {
  for (const ruta of ['/teacher', '/cuenta', '/admin', '/practicar', '/tips']) {
    const r = await request.get(`${BASE}${ruta}`, { maxRedirects: 0 })
    expect(r.status(), ruta).toBe(307)
    expect(r.headers()['location'], ruta).toContain(`/sign-in?callbackUrl=${encodeURIComponent(ruta)}`)
  }
})

test('la 404 se ve, con la salida a la portada', async ({ page }) => {
  const respuesta = await page.goto(`${BASE}/profe`)
  expect(respuesta?.status()).toBe(404)
  await expect(page.getByRole('link', { name: 'Ir al inicio' })).toBeVisible()
  expect(new URL(page.url()).pathname).toBe('/profe')
})
