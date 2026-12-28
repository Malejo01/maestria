import { expect, test, type Browser } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'

/**
 * AN2 · «Ver la demo» desde el menú de la cuenta (1280 px): arma el ejemplo y el
 * primer globo del recorrido aparece sobre la tarjeta de la materia. No recorre
 * los 7 pasos. La IA no se llama (la demo usa preguntas fijas; si algo dispara
 * generación, la ruta está simulada y se cuenta).
 *
 * Docente propio y fijo de staging (`stg-an2-docente`, @staging.invalid); al
 * empezar y al terminar se borra el ejemplo y el docente (idempotente).
 *
 * [BLOQUEADO EN EL CI DE GITHUB] Necesita `npm run dev:staging`:
 *   npx playwright test e2e/an2-demo.spec.ts
 */
const DOCENTE_ID = 'stg-an2-docente'

test.use({ viewport: { width: 1280, height: 800 } })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>
let sql: Sql

/**
 * Borra el ejemplo como lo borraría el docente (DELETE /api/teacher/ejemplo: intentos, respuestas y
 * alumnos ficticios incluidos; borrar sólo el grupo dejaría intentos huérfanos) y después al docente.
 */
async function limpiar(browser: Browser) {
  const [existe] = (await sql`SELECT 1 AS uno FROM users WHERE id = ${DOCENTE_ID}`) as { uno: number }[]
  if (existe) {
    const contexto = await browser.newContext()
    const pagina = await contexto.newPage()
    await entrarConId(pagina, DOCENTE_ID)
    await pagina.request.delete('/api/teacher/ejemplo')
    await contexto.close()
  }
  await sql`DELETE FROM users WHERE id = ${DOCENTE_ID}`
}

test.beforeAll(async ({ browser }) => {
  sql = await sqlDeStaging()
  await limpiar(browser)
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba AN2', 'DOCENTE', true, 'curso', NOW(), NOW())
  `
})
test.afterAll(async ({ browser }) => {
  await limpiar(browser)
})

test('AN2 · «Ver la demo» del menú arma el ejemplo y el primer globo cae sobre la materia', async ({ page }) => {
  let generaciones = 0
  await page.route('**/api/generate-quiz', async (ruta) => {
    generaciones++
    await ruta.fulfill({ json: { questions: [] } })
  })
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (boton) => boton.click())
  await page.goto('/')
  await entrarConId(page, DOCENTE_ID)
  await page.goto('/teacher')
  // C495 · Todavía sin materia: un solo camino, sin los accesos.
  await expect(page.locator('[data-sin-materia]')).toBeVisible({ timeout: 60_000 })

  await page.getByRole('button', { name: /Abrir el menú/i }).click()
  await page.getByRole('menuitem', { name: /Ver la demo/ }).click()

  // El primer paso: la materia de ejemplo, con el globo y la marca sobre su tarjeta.
  const globo = page.getByRole('dialog').filter({ hasText: 'Esta es una materia' })
  await expect(globo).toBeVisible({ timeout: 90_000 })
  await expect(page).toHaveURL(/seccion=materias/)
  const tarjeta = page.locator('[data-recorrido="materia"]').first()
  await expect(tarjeta).toBeVisible()
  await expect(globo).toHaveAttribute('data-recorrido-globo', 'hallado')
  await expect(page.locator('[data-recorrido-marca]')).toBeVisible()

  // El globo está pegado a la tarjeta (debajo o encima) y la marca la rodea.
  const t = (await tarjeta.boundingBox())!
  const g = (await globo.boundingBox())!
  const m = (await page.locator('[data-recorrido-marca]').boundingBox())!
  expect(m.x).toBeLessThanOrEqual(t.x)
  expect(m.y).toBeLessThanOrEqual(t.y)
  expect(m.x + m.width).toBeGreaterThanOrEqual(t.x + t.width)
  const distancia = g.y >= t.y + t.height ? g.y - (t.y + t.height) : t.y - (g.y + g.height)
  expect(distancia, 'el globo queda junto a la tarjeta').toBeLessThan(60)
  expect(generaciones, 'la demo no llama a la IA').toBe(0)

  // AT4: con la demo a medias, el inicio no ofrece «Ahora con tu materia» ni «Borrar el ejemplo»: eso va al final.
  await page.goto('/teacher')
  await expect(page.locator('[data-materia-de-ejemplo]')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('button', { name: 'Borrar el ejemplo' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Ahora con tu materia' })).toHaveCount(0)
})
