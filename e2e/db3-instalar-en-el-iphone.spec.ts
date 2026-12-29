import { expect, test } from '@playwright/test'
import { contenido, preguntasSimuladas, responderUna, sqlDeStaging } from './ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { llegarA } from './portal-ayudas'

/**
 * Tanda DB · DB3 — En el iPhone, la invitada del portal no recibe «Agregala a tu pantalla de inicio». IA en 0.
 *
 *   1. Chromium con user agent de iPhone; una invitada `stg-db3-…` entra al portal y arma una materia.
 *   2. Practica 5 preguntas simuladas (`/api/generate-quiz` atajado, como `bw2`).
 *   3. Con el título del resultado a la vista, `[data-instalar]` cuenta 0.
 *   4. Ninguna ruta de IA real se llamó.
 *
 *   E2E_BASE=http://localhost:3000 npx playwright test e2e/db3-instalar-en-el-iphone.spec.ts --workers=1
 *
 * Datos: el instituto `instituto-demo` (ficticio) y una invitada `stg-db3-<sufijo>`, que se borra con sus materias y sus intentos en el `afterAll`.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const SLUG = 'instituto-demo'
const NOMBRE = `stg-db3-${Date.now().toString(36)}`
const MATERIA = 'Didáctica de la Matemática'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'

test.use({ baseURL: BASE, userAgent: IPHONE, viewport: { width: 390, height: 844 }, locale: 'es-AR' })

let sql: Awaited<ReturnType<typeof sqlDeStaging>> | undefined

test.beforeAll(async () => {
  sql = await sqlDeStaging().catch(() => undefined)
})

test.afterAll(async () => {
  if (!sql) return
  const filas = (await sql`SELECT id FROM users WHERE name = ${NOMBRE} AND is_guest = TRUE`) as { id: string }[]
  for (const { id } of filas) {
    await sql`DELETE FROM quiz_attempts WHERE user_id = ${id}`.catch((e) => console.log('[db3] limpieza de intentos:', String(e).slice(0, 120)))
    await sql`DELETE FROM teacher_programs WHERE user_id = ${id} AND personal = TRUE`.catch((e) => console.log('[db3] limpieza de materias:', String(e).slice(0, 120)))
    await sql`DELETE FROM users WHERE id = ${id} AND is_guest = TRUE`.catch((e) => console.log('[db3] limpieza de la invitada:', String(e).slice(0, 120)))
  }
})

test('DB3 · la invitada del portal practica 5 preguntas en el iPhone y los resultados no ofrecen instalar', async ({ page }) => {
  const llamadasDeIA: string[] = []
  await page.route(/\/api\/(autodidacta\/[^/]+\/trabajo-practico|quiz\/grade-short-answer|autodidacta\/[^/]+\/diagnostico)/, async (ruta) => {
    llamadasDeIA.push(ruta.request().url())
    await ruta.abort('blockedbyclient')
  })
  let pedidos = 0
  await page.route('**/api/generate-quiz', async (ruta) => {
    pedidos++
    await ruta.fulfill({ json: { questions: preguntasSimuladas(5) } })
  })

  const respuesta = await page.goto(`/i/${SLUG}`)
  expect(respuesta?.status(), 'la portada devolvió 404: falta MAESTRIA_PORTAL_INSTITUCION=1, la migración 074 o el seed del instituto').toBe(200)
  await esperarHidratacion(page)
  await llegarA(page, MATERIA)
  await page.getByRole('button', { name: new RegExp(`^${MATERIA}`) }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Tu nombre', { exact: true }).fill(NOMBRE)
  await dialogo.getByRole('button', { name: `Entrar a ${MATERIA}` }).click()
  await page.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
  await esperarHidratacion(page)

  const practicar = contenido(page).locator('[data-practicar-a-medida]')
  await expect(practicar).toBeVisible()
  await practicar.getByLabel('Todo el programa', { exact: true }).check()
  await practicar.getByLabel(/^Otra cantidad/).fill('5')
  await practicar.getByRole('button', { name: 'Empezar con 5 preguntas' }).click()
  await page.getByRole('radio').first().waitFor({ state: 'visible', timeout: 30_000 })
  for (let i = 0; i < 5; i++) await responderUna(page)

  // El título del resultado a la vista: ahí la oferta ya habría montado.
  await expect(contenido(page).getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('Agregala a tu pantalla de inicio')).toHaveCount(0)
  await expect(page.locator('[data-instalar]')).toHaveCount(0) // fuera de #contenido: a propósito, la oferta no tiene que aparecer en ningún lado de la página

  expect(pedidos).toBe(1)
  expect(llamadasDeIA).toEqual([])
})
