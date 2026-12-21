import { mkdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { entrarConId, marca, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { AUTODIDACTA } from '../lib/textos'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'

/**
 * CI2 · «Listo por hoy» y qué toca mañana (docs/tandas/tanda-ci-2026-12-20.md). Sin IA: nada se genera.
 *
 * Una materia de 2 temas (A y B) con el examen a 20 días, un diagnóstico de ayer y una práctica de hoy, sembrados por SQL:
 *   - la materia dice «Listo por hoy.», «Mañana: B» y «Practicar otra vez» (secundario); la tarjeta, «Hoy: listo · Mañana: B»;
 *   - sin la práctica de hoy (solo el diagnóstico), todo como siempre: «Práctica de hoy» y «Practicar hoy»;
 *   - el plan visible alterna A y B (CI1).
 *
 * Datos «stg-ci2-…» / @staging.invalid, 390 × 844, borrados al final. Hace falta `npm run dev:staging`.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/ci2-hoy-hecha.spec.ts --workers=1
 */
const VIEWPORT = { width: 390, height: 844 }
const DIR = carpetaDeCapturas('ci2-e2e')
const SUFIJO = Date.now().toString(36)
const ALUMNO_ID = `stg-ci2-alumno-${SUFIJO}`
const MATERIA = `E2E CI2 · Dos temas ${marca()}`
const UNIDADES = [{ name: 'Unidad 1', topics: [{ name: 'Tema A' }, { name: 'Tema B' }] }]

test.use({ viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let contexto: BrowserContext
let page: Page
let materiaId = 0

/** «yyyy-mm-dd» de hoy + `dias` en el calendario de Argentina. */
function argentina(dias = 0): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + dias * 86_400_000))
}

test.beforeAll(async ({ browser }) => {
  mkdirSync(DIR, { recursive: true })
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ALUMNO_ID}, ${`${ALUMNO_ID}@staging.invalid`}, 'Alumno Prueba CI2', 'ALUMNO', true, NOW(), NOW())
  `
  contexto = await browser.newContext({ baseURL: BASE, viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(contexto)
  page = await contexto.newPage()
  await entrarConId(page, ALUMNO_ID)

  const creada = await page.request.post('/api/autodidacta/materias', { data: { nombre: MATERIA, fechaExamen: argentina(20), unidades: UNIDADES, area: 'ciencias_naturales' } })
  expect(creada.ok(), await creada.text()).toBe(true)
  materiaId = ((await creada.json()) as { id: number }).id

  const por = (a: [string, number, number][]) => JSON.stringify(a.map(([tema, correctas, total]) => ({ tema, correctas, total })))
  // Diagnóstico de ayer (no cuenta) y práctica de hoy (cuenta).
  await sql`
    INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES
      (${ALUMNO_ID}, ${materiaId}, 'diagnostico', ${por([['Tema A', 0, 1], ['Tema B', 0, 1]])}::jsonb, NOW() - INTERVAL '1 day')
  `
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await contexto?.close().catch(() => {})
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ${ALUMNO_ID}`.catch(() => {})
})

test('sin la práctica de hoy (solo el diagnóstico de ayer): como siempre', async () => {
  test.setTimeout(120_000)
  await page.goto(`/autodidacta/${materiaId}`)
  await expect(page.getByRole('heading', { name: MATERIA, level: 1 })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: AUTODIDACTA.practicaDeHoy })).toBeVisible()
  await expect(page.getByText(AUTODIDACTA.paraHoyListo)).toHaveCount(0)
  await expect(page.getByRole('button', { name: AUTODIDACTA.paraHoyOtraVez })).toHaveCount(0)

  await page.goto('/autodidacta')
  const tarjeta = page.locator(`[data-materia="${materiaId}"]`)
  await expect(tarjeta).toBeVisible({ timeout: 60_000 })
  await expect(tarjeta.getByRole('link', { name: AUTODIDACTA.lista.practicarHoy })).toBeVisible()
})

test('con la práctica de hoy: «Listo por hoy», «Mañana: Tema B» y «Practicar otra vez»; la tarjeta, «Hoy: listo»', async () => {
  test.setTimeout(120_000)
  const sql = await sqlPromesa
  const por = JSON.stringify([{ tema: 'Tema A', correctas: 1, total: 3 }])
  await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${ALUMNO_ID}, ${materiaId}, 'practica', ${por}::jsonb, NOW())`

  await page.goto(`/autodidacta/${materiaId}`)
  await expect(page.getByRole('heading', { name: MATERIA, level: 1 })).toBeVisible({ timeout: 60_000 })
  const bloque = page.locator('[data-practica-de-hoy]')
  await expect(bloque.getByText(AUTODIDACTA.paraHoyListo)).toBeVisible()
  await expect(bloque.getByText('Mañana: Tema B')).toBeVisible()
  await expect(bloque.getByRole('button', { name: AUTODIDACTA.paraHoyOtraVez })).toBeEnabled()
  await expect(page.getByRole('button', { name: AUTODIDACTA.practicaDeHoy })).toHaveCount(0)
  // No es región viva al cargar.
  await expect(bloque.locator('[role="status"], [role="alert"], [aria-live]')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: AUTODIDACTA.plan })).toBeVisible()
  await page.screenshot({ path: `${DIR}/01-materia-listo-por-hoy-390.png`, fullPage: true })

  await page.goto('/autodidacta')
  const tarjeta = page.locator(`[data-materia="${materiaId}"]`)
  await expect(tarjeta).toBeVisible({ timeout: 60_000 })
  await expect(tarjeta.getByText('Hoy: listo · Mañana: Tema B')).toBeVisible()
  await expect(tarjeta.getByRole('link', { name: AUTODIDACTA.lista.practicarHoy })).toHaveCount(0)
  await page.screenshot({ path: `${DIR}/02-tarjeta-hoy-listo-390.png`, fullPage: true })
})

test('el plan visible alterna A y B (CI1)', async () => {
  test.setTimeout(120_000)
  await page.goto(`/autodidacta/${materiaId}`)
  await expect(page.getByRole('heading', { name: AUTODIDACTA.plan })).toBeVisible({ timeout: 60_000 })
  // La sección que tiene el título del plan (con sus filas), no el título solo.
  const plan = page.locator('section').filter({ has: page.getByRole('heading', { name: AUTODIDACTA.plan }) }).last()
  const texto = (await plan.innerText()).replace(/\s+/g, ' ')
  expect(texto).toContain('Tema A')
  expect(texto).toContain('Tema B')
})
