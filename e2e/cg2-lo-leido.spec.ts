import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { AUTODIDACTA } from '../lib/textos'
import { BASE } from './base'

/**
 * CG2 · Revisar lo leído antes de crear la materia (docs/tandas/tanda-cg-2026-12-20.md). Sin IA: la lectura del programa se simula con `page.route`.
 *
 *   - Lectura por el método simple: aparece el aviso, la lista se abre sola y todo viene marcado.
 *   - Se desmarca el renglón «Instituto Ficticio de Prueba»: el contador baja y cada casilla mide al menos 44 px (390 × 844).
 *   - Se crea la materia y, por SQL de staging, no tiene ese tema.
 *
 * Datos «stg-cg2-…» / @staging.invalid, borrados al final. Hace falta `npm run dev:staging`.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cg2-lo-leido.spec.ts --workers=1
 */
const VIEWPORT = { width: 390, height: 844 }
const SUFIJO = Date.now().toString(36)
const ALUMNO_ID = `stg-cg2-alumno-${SUFIJO}`
const NOMBRE = `E2E CG2 · Materia ${SUFIJO}`
const RENGLON = 'Instituto Ficticio de Prueba'
const UNIDADES = [
  { name: 'Unidad 1: La perspectiva antropológica', topics: [{ name: RENGLON }, { name: 'El concepto de cultura' }] },
  { name: 'Unidad 2: Parentesco y rituales', topics: [{ name: 'Familia y parentesco' }] },
]

test.use({ viewport: VIEWPORT, locale: 'es-AR' })
test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let contexto: BrowserContext
let page: Page

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ALUMNO_ID}, ${`${ALUMNO_ID}@staging.invalid`}, 'Alumno Prueba CG2', 'ALUMNO', true, NOW(), NOW())
  `
  contexto = await browser.newContext({ baseURL: BASE, viewport: VIEWPORT, locale: 'es-AR' })
  await sinPrimeraVez(contexto)
  page = await contexto.newPage()
  await entrarConId(page, ALUMNO_ID)
  await page.route('**/api/curriculum/parse-program', (ruta) => ruta.fulfill({ json: { units: UNIDADES, extractionMethod: 'heuristic' } }))
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await contexto?.close().catch((e) => console.warn('[cg2] no se pudo cerrar el contexto:', e))
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ALUMNO_ID}`.catch((e) => console.warn('[cg2] limpieza de materias:', e))
  await sql`DELETE FROM users WHERE id = ${ALUMNO_ID}`.catch((e) => console.warn('[cg2] limpieza del usuario:', e))
})

test('CG2 · lectura simple: aviso, lista abierta, se desmarca un renglón y la materia se crea sin él', async () => {
  test.setTimeout(120_000)
  await page.goto('/autodidacta')
  await page.locator('input[type="file"]').setInputFiles({ name: 'programa.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 programa de prueba') })

  await expect(page.getByText(AUTODIDACTA.loLeido.avisoSimple)).toBeVisible({ timeout: 30_000 })
  const casilla = page.getByRole('checkbox', { name: RENGLON })
  await expect(casilla).toBeVisible()
  await expect(casilla).toBeChecked()
  await expect(page.getByText(AUTODIDACTA.loLeido.vasACrear(2, 3))).toBeVisible()

  // Cada casilla, con su fila, mide al menos 44 px.
  for (const c of await page.getByRole('checkbox').all()) {
    const caja = await c.locator('xpath=ancestor::label').boundingBox()
    expect(caja?.height ?? 0).toBeGreaterThanOrEqual(44)
  }

  // Teclado: el foco llega a la casilla y la barra espaciadora la desmarca.
  await casilla.focus()
  await page.keyboard.press('Space')
  await expect(casilla).not.toBeChecked()
  await expect(page.getByText(AUTODIDACTA.loLeido.vasACrear(2, 2))).toBeVisible()

  await page.getByLabel(AUTODIDACTA.nombre, { exact: true }).fill(NOMBRE)
  await page.getByLabel(AUTODIDACTA.fechaExamen, { exact: true }).fill(new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10))
  await page.getByRole('button', { name: AUTODIDACTA.crear }).click()
  await expect(page).toHaveURL(/\/autodidacta\/\d+/, { timeout: 30_000 })

  const sql = await sqlPromesa
  const filas = (await sql`SELECT units::text AS units FROM teacher_programs WHERE user_id = ${ALUMNO_ID} AND subject_name = ${NOMBRE}`) as { units: string }[]
  expect(filas).toHaveLength(1)
  expect(filas[0].units).not.toContain(RENGLON)
  expect(filas[0].units).toContain('El concepto de cultura')
})
