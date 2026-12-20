import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { ENTRADA, MIS_TAREAS_ALUMNO, ONBOARDING_ALUMNO, PRIMERA_VEZ, AUTODIDACTA } from '../lib/textos'

/**
 * CD1 · El alumno sin profe llega a «Me preparo solo» desde la entrada (docs/tandas/tanda-cd-2026-12-20.md). Sin IA: nada se genera.
 *
 *   - Una cuenta nueva (sin rol ni grupo) llega a /autodidacta en 3 clics: «Soy alumno», «Seguir», «No tengo profe: me preparo solo».
 *   - En el camino no aparece «Pedile el código a tu profe» ni el diálogo «Primeros pasos» (un solo recorrido).
 *   - El estado vacío de /aulas ofrece «Prepararme para un examen» y no manda a pedirle el código a nadie.
 *   - CD2: «Preparar un examen» está arriba de /practicar, dentro del primer viewport (390 × 844), y mide ≥ 44 px.
 *
 * Datos «stg-cd1-…» / @staging.invalid, borrados al final. Hace falta `npm run dev:staging`.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cd1-sin-profe.spec.ts --workers=1
 */
const VIEWPORT = { width: 390, height: 844 }
const SUFIJO = Date.now().toString(36)
const ALUMNO_ID = `stg-cd1-alumno-${SUFIJO}`

test.use({ viewport: VIEWPORT, locale: 'es-AR' })
test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let contexto: BrowserContext
let page: Page

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  // Una cuenta recién creada: sin rol, sin onboarding, sin grupos ni materias.
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ALUMNO_ID}, ${`${ALUMNO_ID}@staging.invalid`}, 'Alumno Prueba CD1', NULL, false, NOW(), NOW())
  `
  contexto = await browser.newContext({ baseURL: process.env.E2E_BASE ?? 'http://localhost:3000', viewport: VIEWPORT, locale: 'es-AR' })
  page = await contexto.newPage()
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await contexto?.close().catch((e) => console.warn('[cd1] no se pudo cerrar el contexto:', e))
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ALUMNO_ID}`.catch((e) => console.warn('[cd1] limpieza de materias:', e))
  await sql`DELETE FROM users WHERE id = ${ALUMNO_ID}`.catch((e) => console.warn('[cd1] limpieza del usuario:', e))
})

test('CD1 · cuenta nueva sin profe: 3 clics hasta /autodidacta, sin «Pedile el código» ni «Primeros pasos»', async () => {
  test.setTimeout(120_000)
  await page.goto('/')
  await entrarConId(page, ALUMNO_ID)
  await page.goto('/')

  await page.getByRole('button', { name: new RegExp(ENTRADA.alumno.titulo) }).click() // 1
  await page.getByRole('button', { name: ONBOARDING_ALUMNO.seguir }).click() // 2
  await expect(page.getByText(/Pedile el código a tu profe/)).toHaveCount(0)
  await page.getByRole('button', { name: ONBOARDING_ALUMNO.grupo.sinCodigo }).click() // 3

  await expect(page).toHaveURL(/\/autodidacta/, { timeout: 60_000 })
  await expect(page.getByRole('heading', { name: AUTODIDACTA.titulo, level: 1 })).toBeVisible()
  await expect(page.getByRole('dialog', { name: PRIMERA_VEZ.titulo })).toHaveCount(0)
  await expect(page.getByText(/Pedile el código a tu profe/)).toHaveCount(0)
})

test('CD1 · «Mis tareas» sin grupo: «Prepararme para un examen» y ningún «Primeros pasos»', async () => {
  await page.goto('/aulas')
  // Sin grupo y sin materias, /aulas se queda en «Mis tareas».
  await expect(page.getByRole('heading', { name: MIS_TAREAS_ALUMNO.sinGrupo.titulo })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText(MIS_TAREAS_ALUMNO.sinGrupo.detalle)).toBeVisible()
  await expect(page.getByText(/Pedile el código a tu profe/)).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: PRIMERA_VEZ.titulo })).toHaveCount(0)
  const preparar = page.getByRole('link', { name: MIS_TAREAS_ALUMNO.sinGrupo.prepararme })
  await expect(preparar).toHaveAttribute('href', '/autodidacta')
  // El código sigue estando: como secundario, lleva al campo.
  // En dev el botón llega en el HTML antes de hidratarse: se reintenta el clic hasta que el foco llegue al campo.
  await expect(async () => {
    await page.getByRole('button', { name: MIS_TAREAS_ALUMNO.sinGrupo.accion }).click()
    await expect(page.locator('#join-code')).toBeFocused({ timeout: 1_000 })
  }).toPass({ timeout: 20_000 })
})

test('CD2 · /practicar: «Preparar un examen» dentro del primer viewport, enlace a /autodidacta de ≥ 44 px', async () => {
  await page.goto('/practicar')
  const tarjeta = page.locator('[data-entrada-autodidacta]')
  await expect(tarjeta).toBeVisible({ timeout: 30_000 })
  await expect(tarjeta).toHaveAttribute('href', '/autodidacta')
  const caja = await tarjeta.boundingBox()
  expect(caja?.height ?? 0).toBeGreaterThanOrEqual(44)
  expect((caja?.y ?? 9999) + (caja?.height ?? 0)).toBeLessThanOrEqual(VIEWPORT.height)
})
