import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { entrarConId, marca, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'

/**
 * CK1 · La lista de «Me preparo solo» empieza por el examen que viene (docs/tandas/tanda-ck-2026-12-20.md). Sin IA.
 *
 * Cuatro materias sembradas por SQL: examen ayer, en 3 días, en 20 días y sin fecha.
 * Orden esperado en el DOM: 3 días, 20 días, sin fecha, ayer. Datos «stg-ck1-…», 390 × 844, borrados al final.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/ck1-orden.spec.ts --workers=1
 */
import { BASE } from './base'

const VIEWPORT = { width: 390, height: 844 }
const SUFIJO = Date.now().toString(36)
const ALUMNO_ID = `stg-ck1-alumno-${SUFIJO}`
const M = marca()
const NOMBRES = { ayer: `E2E CK1 · Ayer ${M}`, tres: `E2E CK1 · En 3 días ${M}`, veinte: `E2E CK1 · En 20 días ${M}`, sin: `E2E CK1 · Sin fecha ${M}` }
const ESPERADO = [NOMBRES.tres, NOMBRES.veinte, NOMBRES.sin, NOMBRES.ayer]
const UNIDADES = [{ name: 'Unidad 1', topics: [{ name: 'Tema A' }, { name: 'Tema B' }] }]

test.use({ viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let contexto: BrowserContext
let page: Page

function argentina(dias = 0): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + dias * 86_400_000))
}

async function crear(nombre: string, dias: number): Promise<number> {
  const creada = await page.request.post('/api/autodidacta/materias', { data: { nombre, fechaExamen: argentina(dias), unidades: UNIDADES, area: 'ciencias_naturales' } })
  expect(creada.ok(), await creada.text()).toBe(true)
  return ((await creada.json()) as { id: number }).id
}

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ALUMNO_ID}, ${`${ALUMNO_ID}@staging.invalid`}, 'Alumno Prueba CK1', 'ALUMNO', true, NOW(), NOW())
  `
  contexto = await browser.newContext({ baseURL: BASE, viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(contexto)
  page = await contexto.newPage()
  await entrarConId(page, ALUMNO_ID)
  // Se crean en un orden que no coincide con el esperado; la API no deja una fecha pasada ni vacía: se ajustan por SQL.
  const ayer = await crear(NOMBRES.ayer, 20)
  const sin = await crear(NOMBRES.sin, 20)
  await crear(NOMBRES.veinte, 20)
  await crear(NOMBRES.tres, 3)
  await sql`UPDATE teacher_programs SET fecha_examen = ${argentina(-1)}::date WHERE id = ${ayer} AND user_id = ${ALUMNO_ID}`
  await sql`UPDATE teacher_programs SET fecha_examen = NULL WHERE id = ${sin} AND user_id = ${ALUMNO_ID}`
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await contexto?.close().catch(() => {})
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ${ALUMNO_ID}`.catch(() => {})
})

async function nombresEnElDom(): Promise<string[]> {
  const tarjetas = page.locator('[data-materia]')
  await expect(tarjetas).toHaveCount(4, { timeout: 60_000 })
  const textos = await tarjetas.allInnerTexts()
  return ESPERADO.map((n) => ({ n, i: textos.findIndex((t) => t.includes(n)) })).sort((a, b) => a.i - b.i).map((x) => x.n)
}

test('la lista empieza por el examen que viene y deja el pasado al final', async () => {
  test.setTimeout(120_000)
  await page.goto('/autodidacta')
  expect(await nombresEnElDom()).toEqual(ESPERADO)
})

test('al recargar sigue igual (lo dibujado en el servidor y lo de /api/autodidacta tienen el mismo orden)', async () => {
  await page.reload()
  expect(await nombresEnElDom()).toEqual(ESPERADO)
  const r = await page.request.get('/api/autodidacta')
  expect(r.ok()).toBe(true)
  const cuerpo = (await r.json()) as { materias?: { nombre: string }[]; estado?: { materias: { nombre: string }[] } }
  const lista = (cuerpo.materias ?? cuerpo.estado?.materias ?? []).map((x) => x.nombre)
  expect(lista).toEqual(ESPERADO)
})
