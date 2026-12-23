import { mkdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { entrarConId, marca, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { AUTODIDACTA } from '../lib/textos'

/**
 * CJ2 · La semana del examen sabe lo que ya hiciste hoy (docs/tandas/tanda-cj-2026-12-20.md). Sin IA: nada se genera.
 *
 * Tres materias de 2 temas, sembradas por SQL (cada una con un diagnóstico de ayer, que no cuenta):
 *   - A: examen a 5 días, con pase y un simulacro de hoy → «listo por hoy», «Mañana: simulacro», botón secundario, sin «Para hoy»;
 *   - B: examen a 5 días, sin pase y una práctica de hoy → «listo por hoy» una sola vez, «Practicar otra vez» y la línea de lo gratis;
 *   - C: examen de ayer → la tarjeta de la lista ofrece «Contar cómo me fue», que lleva al bloque «¿Cómo te fue?» a la vista.
 *
 * Datos «stg-cj2-…» / @staging.invalid, 390 × 844, borrados al final. Hace falta `npm run dev:staging`.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cj2-semana-del-examen.spec.ts --workers=1
 */
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'

const VIEWPORT = { width: 390, height: 844 }
const DIR = carpetaDeCapturas('cj2-e2e')
const SUFIJO = Date.now().toString(36)
const ALUMNO_ID = `stg-cj2-alumno-${SUFIJO}`
const NOMBRES = { a: `E2E CJ2 · Con pase ${marca()}`, b: `E2E CJ2 · Sin pase ${marca()}`, c: `E2E CJ2 · Ya rendida ${marca()}` }
const UNIDADES = [{ name: 'Unidad 1', topics: [{ name: 'Tema A' }, { name: 'Tema B' }] }]

test.use({ viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let contexto: BrowserContext
let page: Page
const ids = { a: 0, b: 0, c: 0 }

/** «yyyy-mm-dd» de hoy + `dias` en el calendario de Argentina. */
function argentina(dias = 0): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + dias * 86_400_000))
}

async function crear(nombre: string, dias: number): Promise<number> {
  const creada = await page.request.post('/api/autodidacta/materias', { data: { nombre, fechaExamen: argentina(dias), unidades: UNIDADES, area: 'ciencias_naturales' } })
  expect(creada.ok(), await creada.text()).toBe(true)
  return ((await creada.json()) as { id: number }).id
}

test.beforeAll(async ({ browser }) => {
  mkdirSync(DIR, { recursive: true })
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ALUMNO_ID}, ${`${ALUMNO_ID}@staging.invalid`}, 'Alumno Prueba CJ2', 'ALUMNO', true, NOW(), NOW())
  `
  contexto = await browser.newContext({ baseURL: BASE, viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(contexto)
  page = await contexto.newPage()
  await entrarConId(page, ALUMNO_ID)

  ids.a = await crear(NOMBRES.a, 5)
  ids.b = await crear(NOMBRES.b, 5)
  ids.c = await crear(NOMBRES.c, 20) // la fecha de C se baja a ayer por SQL: la API no deja crear una fecha pasada

  const por = (a: [string, number, number][]) => JSON.stringify(a.map(([tema, correctas, total]) => ({ tema, correctas, total })))
  const flojos = por([['Tema A', 0, 3], ['Tema B', 0, 3]])
  for (const id of [ids.a, ids.b, ids.c]) {
    await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${ALUMNO_ID}, ${id}, 'diagnostico', ${flojos}::jsonb, NOW() - INTERVAL '1 day')`
  }
  await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${ALUMNO_ID}, ${ids.a}, 'simulacro', ${flojos}::jsonb, NOW())`
  await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${ALUMNO_ID}, ${ids.b}, 'practica', ${flojos}::jsonb, NOW())`
  await sql`UPDATE teacher_programs SET pase_hasta = ${argentina(40)}::date WHERE id = ${ids.a} AND user_id = ${ALUMNO_ID}`
  await sql`UPDATE teacher_programs SET fecha_examen = ${argentina(-1)}::date WHERE id = ${ids.c} AND user_id = ${ALUMNO_ID}`
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await contexto?.close().catch(() => {})
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ${ALUMNO_ID}`.catch(() => {})
})

test('A · a 5 días con pase y un simulacro de hoy: «listo por hoy», «Mañana: simulacro» y botón secundario', async () => {
  test.setTimeout(120_000)
  await page.goto(`/autodidacta/${ids.a}`)
  await expect(page.getByRole('heading', { name: NOMBRES.a, level: 1 })).toBeVisible({ timeout: 60_000 })
  const aviso = page.locator('[data-semana-del-final]')
  await expect(aviso.getByText(/Te faltan 5 días: listo por hoy\./)).toBeVisible()
  await expect(aviso.getByText(AUTODIDACTA.paraHoyMananaSimulacro)).toBeVisible()
  await expect(aviso.getByRole('button', { name: 'Hacer otro simulacro de 20 minutos' })).toBeEnabled()
  await expect(page.getByText(/hoy, simulacro/)).toHaveCount(0)
  await expect(page.locator('[data-para-hoy]')).toHaveCount(0)
  await expect(aviso.locator('[role="status"], [role="alert"], [aria-live]')).toHaveCount(0)
  await page.screenshot({ path: `${DIR}/01-con-pase-listo-por-hoy-390.png`, fullPage: true })
})

test('B · a 5 días sin pase con práctica de hoy: «listo por hoy» una sola vez y sin «Para hoy» vacío', async () => {
  test.setTimeout(120_000)
  await page.goto(`/autodidacta/${ids.b}`)
  await expect(page.getByRole('heading', { name: NOMBRES.b, level: 1 })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText(/listo por hoy/i)).toHaveCount(1)
  // En la semana del final el día del plan es un simulacro corto: no hay «Practicar otra vez». La acción es «Repasar lo flojo»
  // del aviso, ya secundaria, y «Para hoy» no se dibuja (quedaría una caja vacía).
  await expect(page.getByRole('button', { name: AUTODIDACTA.semanaDelFinal.repasarLoFlojo })).toBeVisible()
  await expect(page.locator('[data-para-hoy]')).toHaveCount(0)
  // CJ7b: sin pase no se promete un simulacro para mañana, y «Repasar lo flojo» avisa que cuenta como una práctica gratis.
  const avisoB = page.locator('[data-semana-del-final]')
  await expect(avisoB.getByText(AUTODIDACTA.paraHoyMananaSimulacro)).toHaveCount(0)
  await expect(avisoB.getByText(AUTODIDACTA.cuentaComoGratis)).toBeVisible()
  await page.screenshot({ path: `${DIR}/02-sin-pase-una-sola-vez-390.png`, fullPage: true })
})

test('C · examen de ayer: «Contar cómo me fue» en la tarjeta lleva a «¿Cómo te fue?» a la vista', async () => {
  test.setTimeout(120_000)
  await page.goto('/autodidacta')
  const tarjeta = page.locator(`[data-materia="${ids.c}"]`)
  await expect(tarjeta).toBeVisible({ timeout: 60_000 })
  const enlace = tarjeta.getByRole('link', { name: `${AUTODIDACTA.comoTeFue.contar}: ${NOMBRES.c}` })
  await expect(enlace).toBeVisible()
  const caja = await enlace.boundingBox()
  expect(caja!.height).toBeGreaterThanOrEqual(44)
  expect(caja!.width).toBeGreaterThan(VIEWPORT.width - 80)
  // Las que no tienen el examen pasado no lo ofrecen.
  await expect(page.locator(`[data-materia="${ids.a}"]`).getByRole('link', { name: /Contar cómo me fue/ })).toHaveCount(0)
  await page.screenshot({ path: `${DIR}/03-tarjeta-contar-390.png`, fullPage: true })

  await enlace.click()
  await expect(page).toHaveURL(new RegExp(`/autodidacta/${ids.c}#como-te-fue$`))
  const bloque = page.locator('#como-te-fue')
  await expect(bloque).toBeVisible({ timeout: 60_000 })
  await expect.poll(async () => (await bloque.boundingBox())!.y, { timeout: 10_000 }).toBeLessThan(200)
  await expect(bloque.getByRole('heading', { name: AUTODIDACTA.comoTeFue.titulo })).toBeVisible()
  await page.screenshot({ path: `${DIR}/04-como-te-fue-a-la-vista-390.png` })
})
