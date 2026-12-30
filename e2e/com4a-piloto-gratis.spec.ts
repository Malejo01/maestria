import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { crearLectorDeEventos, type EventoDeGeneracion } from '../lib/stream-generacion'

/**
 * COM4a · El piloto es gratis también para las cuentas (C276), a 390 px y SIN IA.
 *
 * Antes de correr, en staging:
 *   npx tsx scripts/run-migration-080.ts --env=staging
 *   npx tsx scripts/seed-staging-instituto-demo.ts --env=staging
 *   npx tsx scripts/seed-staging-banco-demo.ts --env=staging      (24 preguntas ficticias de la unidad 1 de «Probabilidad y Estadística»)
 * y el servidor de staging con MAESTRIA_PORTAL_INSTITUCION=1 y MAESTRIA_BANCO_DEL_PROGRAMA=1 (puestas al levantarlo, nunca en .env.local)
 * y SIN `MAESTRIA_PILOTO_GRATIS_HASTA` (o con una fecha futura).
 *
 *   1. La cuenta `stg-com4a-1` (de /sign-in/dev) tiene la materia del Instituto Demo (la crea el servidor, `POST /api/i/<slug>/materias`)
 *      y 2 usos de práctica cargados a mano en `autodidacta_usos`: sin el piloto, el próximo pedido da 402.
 *   2. La materia no muestra la caja del pase.
 *   3. `POST /api/generate-quiz` con `autodidactaTipo: 'practica'` no da 402 y los enunciados salen del banco (de la fixture).
 *   4. La IA quedó en 0: `ai_usage_log` no tiene filas de la cuenta (se cuentan ANTES de borrarla: la FK cae en cascada).
 *   5. Limpieza: la cuenta y todo lo suyo se borran.
 *
 * Antes de pedir se comprueba que el stock del banco alcanza: si no, frena con un error claro (si no, generaría con IA real).
 *
 *   E2E_BASE=http://localhost:3000 npx playwright test e2e/com4a-piloto-gratis.spec.ts --workers=1 --retries=0
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const SLUG_INSTITUTO = 'instituto-demo'
const SLUG_PROGRAMA = 'demoprobab'
const ID = 'stg-com4a-1'
const PIDE = 10
const TEMAS_DE_LA_UNIDAD = ['Medidas de tendencia central', 'Medidas de dispersión']

type Fixture = { temas: { tema: string; preguntas: { question: string }[] }[] }
const ENUNCIADOS_DE_LA_FIXTURE = new Set(
  (JSON.parse(readFileSync(join(process.cwd(), 'qa-fixtures', 'banco-demo', 'probabilidad.json'), 'utf8')) as Fixture).temas.flatMap((t) => t.preguntas.map((p) => p.question)),
)

let sql: Awaited<ReturnType<typeof sqlDeStaging>> | undefined
let contexto: BrowserContext
let page: Page
let materiaId = 0
let filasDeIA: number | null = null

test.beforeAll(async ({ browser }) => {
  sql = await sqlDeStaging().catch(() => undefined)
  contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', reducedMotion: 'reduce' })
  page = await contexto.newPage()
})

async function limpiar() {
  if (!sql) return
  await sql`DELETE FROM ai_usage_log WHERE user_id = ${ID}`.catch(() => undefined)
  await sql`DELETE FROM quiz_answers WHERE quiz_attempt_id IN (SELECT id FROM quiz_attempts WHERE user_id = ${ID})`.catch(() => undefined)
  await sql`DELETE FROM quiz_attempts WHERE user_id = ${ID}`.catch(() => undefined)
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${ID}`.catch(() => undefined)
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ${ID}`.catch(() => undefined)
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ID} AND personal = TRUE`.catch(() => undefined)
  // `banco_programa_servidas` se va sola: ON DELETE CASCADE sobre users.
  await sql`DELETE FROM users WHERE id = ${ID}`.catch(() => undefined)
}

test.afterAll(async () => {
  try {
    await limpiar()
  } finally {
    await contexto?.close()
  }
})

/** Frena si el banco no alcanza para una práctica de 10 de la unidad 1: con menos, el servidor generaría con IA real. */
async function exigirStockDelBanco() {
  const [banco] = (await sql!`
    SELECT COUNT(*)::int AS n FROM banco_programa_preguntas b
    JOIN programas_compartidos p ON p.id = b.programa_id
    WHERE p.slug = ${SLUG_PROGRAMA} AND b.estado = 'activa'
  `.catch(() => [{ n: -1 }])) as { n: number }[]
  if (banco.n < 0) throw new Error('Falta la migración 080 en staging: npx tsx scripts/run-migration-080.ts --env=staging')
  if (banco.n < 24) throw new Error(`El banco de «${SLUG_PROGRAMA}» tiene ${banco.n} preguntas activas y hacen falta 24: npx tsx scripts/seed-staging-banco-demo.ts --env=staging. Sin eso la práctica se generaría con IA real.`)
}

test('1 · la cuenta tiene la materia del instituto y 2 usos de práctica ya gastados', async () => {
  test.skip(!sql, 'sin base de staging')
  await exigirStockDelBanco()
  await limpiar()
  await sinPrimeraVez(contexto)
  await sql!`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ID}, ${`${ID}@staging.invalid`}, 'Alumna Prueba COM4a', 'ALUMNO', true, NOW(), NOW())
  `
  await entrarConId(page, ID)
  const respuesta = await page.request.post(`/api/i/${SLUG_INSTITUTO}/materias`, { data: { programa: SLUG_PROGRAMA } })
  expect(respuesta.status(), 'el portal devolvió 404: falta MAESTRIA_PORTAL_INSTITUCION=1 o el seed del instituto').toBe(200)
  materiaId = ((await respuesta.json()) as { id: number }).id
  expect(materiaId).toBeGreaterThan(0)
  await sql!`INSERT INTO autodidacta_usos (user_id, program_id, tipo) VALUES (${ID}, ${materiaId}, 'practica'), (${ID}, ${materiaId}, 'practica')`
  const [u] = (await sql!`SELECT COUNT(*)::int AS n FROM autodidacta_usos WHERE user_id = ${ID} AND tipo = 'practica'`) as { n: number }[]
  expect(u.n).toBe(2)
})

test('2 · la materia no muestra la caja del pase', async () => {
  test.skip(!materiaId, 'depende del caso 1')
  await page.goto(`/autodidacta/${materiaId}`)
  await esperarHidratacion(page)
  // La cuenta no es el invitado del portal: la práctica a medida está dentro de «Prefiero practicar sin diagnóstico» (cerrado). Se espera lo que sí se ve.
  await expect(contenido(page).getByRole('heading', { name: 'Simulacro de examen' })).toBeVisible()
  await expect(contenido(page).locator('[data-pase]')).toHaveCount(0)
  await expect(contenido(page).locator('[data-practicas-usadas]')).toHaveCount(0)
})

test('3 · generate-quiz con autodidactaTipo practica no da 402 y sale del banco', async () => {
  test.skip(!materiaId, 'depende del caso 1')
  test.setTimeout(120_000)
  await exigirStockDelBanco()
  await contenido(page).locator('summary').getByText('Prefiero practicar sin diagnóstico', { exact: true }).click()
  const practicar = contenido(page).locator('[data-practicar-a-medida]')
  await expect(practicar).toBeVisible()
  // L20 (C408): también en la cuenta arranca elegido «Todo el programa»; tocar la unidad 1 (casilla 1) deja solo esa.
  await expect(practicar.getByRole('checkbox').nth(0)).toBeChecked()
  await practicar.getByRole('checkbox').nth(1).check()
  await expect(practicar.getByRole('checkbox').nth(0)).not.toBeChecked()
  await practicar.getByLabel(/^Otra cantidad/).fill(String(PIDE))
  // El cuerpo es un stream: Playwright no puede leerlo de la respuesta del navegador. Se atrapa la ruta, se pide con `route.fetch()`,
  // se lee el texto entero y se devuelve igual al navegador.
  let estado = 0
  let cuerpo = ''
  let postData = ''
  await page.route(/\/api\/generate-quiz(\?|$)/, async (ruta) => {
    if (ruta.request().method() !== 'POST') return ruta.continue()
    const r = await ruta.fetch()
    estado = r.status()
    cuerpo = await r.text()
    postData = ruta.request().postData() ?? ''
    await ruta.fulfill({ response: r, body: cuerpo })
  })
  await practicar.getByRole('button', { name: `Empezar con ${PIDE} preguntas` }).click()
  await expect.poll(() => estado, { timeout: 60_000, message: 'no llegó la respuesta de /api/generate-quiz' }).not.toBe(0)
  await page.unroute(/\/api\/generate-quiz(\?|$)/)
  expect(estado, 'la cuenta no debería recibir el 402 del pase durante el piloto').not.toBe(402)
  expect(estado).toBe(200)
  const pedido = JSON.parse(postData || '{}') as { autodidactaTipo?: string; topics?: unknown[] }
  expect(pedido.autodidactaTipo).toBe('practica')
  // Exactamente los dos temas de la unidad 1: con los cuatro, la ruta generaría con IA real.
  const temasPedidos = (pedido.topics ?? []).map((t) => (typeof t === 'string' ? t : String((t as { name?: string }).name))).sort()
  expect(temasPedidos).toEqual([...TEMAS_DE_LA_UNIDAD].sort())
  const lector = crearLectorDeEventos()
  const eventos: EventoDeGeneracion[] = [...lector.empujar(cuerpo), ...lector.cerrar()]
  const enunciados = eventos.flatMap((e) => (e.tipo === 'pregunta' ? [String((e.pregunta as { question?: string }).question)] : []))
  expect(enunciados).toHaveLength(PIDE)
  for (const e of enunciados) expect(ENUNCIADOS_DE_LA_FIXTURE.has(e), `«${e}» no es de la fixture (¿generó con IA?)`).toBe(true)
})

test('4 · la IA quedó en 0: ai_usage_log sin filas de la cuenta (contadas antes de borrarla)', async () => {
  test.skip(!sql || !materiaId, 'depende del caso 1')
  const [r] = (await sql!`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id = ${ID}`) as { n: number }[]
  filasDeIA = r.n
  expect(filasDeIA).toBe(0)
})

test('5 · limpieza: la cuenta y lo suyo se borran, 0 filas después', async () => {
  test.skip(!sql, 'sin base de staging')
  await limpiar()
  const [u] = (await sql!`SELECT COUNT(*)::int AS n FROM users WHERE id = ${ID}`) as { n: number }[]
  const [p] = (await sql!`SELECT COUNT(*)::int AS n FROM teacher_programs WHERE user_id = ${ID}`) as { n: number }[]
  const [s] = (await sql!`SELECT COUNT(*)::int AS n FROM autodidacta_usos WHERE user_id = ${ID}`) as { n: number }[]
  expect([u.n, p.n, s.n]).toEqual([0, 0, 0])
})
