import { expect, test, type Page } from '@playwright/test'
import { ALUMNA, entrarComo } from './ayudas'

/**
 * LS140 · El selector de temario (`components/curriculum-selector.tsx`, en `/practicar`) descarta las lecturas viejas:
 * si se toca otra cosa mientras una respuesta tarda, manda la última elección y la respuesta tardía no pisa nada ni
 * deja «Cargando» trabado (LS131b).
 *
 * Con `page.route` se demora ~1,5 s la PRIMERA respuesta y la segunda pasa al instante. Los cuerpos son ficticios
 * (nada de la base ni de la IA): lo que se prueba es qué lista queda en pantalla.
 *
 *   npx playwright test e2e/ls140-selector-de-temario.spec.ts --workers=1      (con `npm run dev:staging`)
 */
const DEMORA = 1_500

async function abrirElSelector(page: Page) {
  await entrarComo(page, ALUMNA)
  await page.goto('/practicar')
  const saltear = page.getByRole('button', { name: 'Saltear', exact: true })
  await saltear.waitFor({ state: 'visible', timeout: 6_000 }).catch(() => {})
  if (await saltear.isVisible().catch(() => false)) await saltear.click()
  await expect(page.getByRole('heading', { name: '¿Qué nivel querés trabajar?' })).toBeVisible({ timeout: 30_000 })
}

/** Responde con `cuerpo`; si `lenta`, después de DEMORA ms (la respuesta «tardía»). */
async function responder(page: Page, patron: string, cuerpo: (url: URL) => unknown, lenta: (url: URL) => boolean) {
  await page.route(patron, async (ruta) => {
    const url = new URL(ruta.request().url())
    if (lenta(url)) await new Promise((ok) => setTimeout(ok, DEMORA))
    await ruta.fulfill({ json: cuerpo(url) }).catch(() => {})
  })
}

test('dos años seguidos: manda el último y la lista tardía del primero no lo pisa', async ({ page }) => {
  await abrirElSelector(page)
  await responder(page, '**/api/curriculum/grades**', () => ({ grades: ['1.º Año', '2.º Año'] }), () => false)
  await responder(
    page,
    '**/api/curriculum/subjects**',
    (url) => ({ subjects: [url.searchParams.get('grado')?.startsWith('1') ? 'Materia lenta del primero' : 'Materia rápida del segundo'] }),
    (url) => Boolean(url.searchParams.get('grado')?.startsWith('1')),
  )
  await page.getByRole('button', { name: /Secundario/ }).click()
  await page.getByRole('button', { name: '1.º Año' }).click()
  // El pedido del primero está en vuelo: se vuelve y se elige el segundo.
  await page.getByRole('button', { name: 'Volver' }).click()
  await page.getByRole('button', { name: '2.º Año' }).click()
  await expect(page.getByRole('button', { name: 'Materia rápida del segundo' })).toBeVisible({ timeout: 10_000 })
  // Pasa de sobra el plazo de la respuesta lenta: no la puede pisar.
  await page.waitForTimeout(DEMORA + 1_000)
  await expect(page.getByRole('button', { name: 'Materia rápida del segundo' })).toBeVisible()
  await expect(page.getByText('Materia lenta del primero')).toHaveCount(0)
  await expect(page.locator('main svg.animate-spin, [role="status"]').filter({ hasText: /Cargando/ })).toHaveCount(0)
})

test('dos niveles seguidos: la lista tardía de un nivel no pisa la del último', async ({ page }) => {
  await abrirElSelector(page)
  await responder(
    page,
    '**/api/curriculum/grades**',
    (url) => ({ grades: [url.searchParams.get('nivel') === 'Secundario' ? 'Año lento del secundario' : 'Grado rápido del primario'] }),
    (url) => url.searchParams.get('nivel') === 'Secundario',
  )
  await page.getByRole('button', { name: /Secundario/ }).click()
  await page.getByRole('button', { name: 'Volver' }).click()
  await page.getByRole('button', { name: /Primario/ }).click()
  await expect(page.getByRole('button', { name: 'Grado rápido del primario' })).toBeVisible({ timeout: 10_000 })
  await page.waitForTimeout(DEMORA + 1_000)
  await expect(page.getByRole('button', { name: 'Grado rápido del primario' })).toBeVisible()
  await expect(page.getByText('Año lento del secundario')).toHaveCount(0)
})

test('Superior y enseguida otro nivel: la lista tardía de carreras no te lleva de vuelta', async ({ page }) => {
  await abrirElSelector(page)
  await responder(page, '**/api/curriculum/careers**', () => ({ careers: ['Carrera tardía'] }), () => true)
  await responder(page, '**/api/curriculum/grades**', () => ({ grades: ['1.º Año'] }), () => false)
  await page.getByRole('button', { name: /Superior/ }).click()
  // Superior espera su lista de carreras antes de cambiar de paso: se sigue en el nivel y se elige otro.
  await page.getByRole('button', { name: /Secundario/ }).click()
  await expect(page.getByRole('heading', { name: '¿Qué año?' })).toBeVisible({ timeout: 10_000 })
  await page.waitForTimeout(DEMORA + 1_000)
  await expect(page.getByRole('heading', { name: '¿Qué año?' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '¿Qué carrera cursás?' })).toHaveCount(0)
  await expect(page.getByText('Carrera tardía')).toHaveCount(0)
})
