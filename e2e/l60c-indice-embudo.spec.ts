import { expect, test } from '@playwright/test'
import { BASE } from './base'
import { contenido, entrarConId } from './ayudas'

/**
 * ux65-c (L60) · A 390 px, tocar un link del índice de /admin/embudo deja el título del cuadro a la vista, debajo de la barra fija
 * de admin. Solo lee. Necesita :3100 con ADMIN_EMAILS=stg-admin-qa@staging.invalid.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l60c-indice-embudo.spec.ts --workers=1
 */
test('cada link del índice deja el título del cuadro debajo de la barra', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await entrarConId(page, 'stg-admin-qa')
  await page.goto(`${BASE}/admin/embudo`)

  const links = contenido(page).locator('[data-indice] a')
  await expect(links.first()).toBeVisible({ timeout: 120_000 })
  const destinos = await links.evaluateAll((as) => as.map((a) => ({ id: a.getAttribute('href')!.slice(1), texto: a.textContent! })))
  // El primer cuadro es la lista de pasos, sin título propio.
  const conTitulo = destinos.filter((d) => d.id !== 'embudo-pasos')
  expect(conTitulo.length).toBeGreaterThan(3)

  const barra = page.getByRole('banner')
  for (const { id, texto } of conTitulo) {
    await contenido(page).getByRole('link', { name: texto, exact: true }).click()
    const titulo = contenido(page).getByRole('heading', { name: texto, exact: true })
    await expect(titulo, id).toBeInViewport({ ratio: 1 })
    const [t, b] = await Promise.all([titulo.boundingBox(), barra.boundingBox()])
    expect(b!.y, `la barra sigue arriba (${id})`).toBe(0)
    expect(t!.y, `el título de ${id} queda debajo de la barra (${b!.height} px)`).toBeGreaterThanOrEqual(b!.height)
  }
})
