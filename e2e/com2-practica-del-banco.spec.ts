import AxeBuilder from '@axe-core/playwright'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, responderUna, sqlDeStaging } from './ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { llegarA } from './portal-ayudas'
import { crearLectorDeEventos, type EventoDeGeneracion } from '../lib/stream-generacion'

/**
 * COM2d · La práctica gratis sale del banco del programa, con un invitado del portal y SIN IA (USD 0).
 *
 * Antes de correr, en staging:
 *   npx tsx scripts/run-migration-080.ts --env=staging
 *   npx tsx scripts/seed-staging-instituto-demo.ts --env=staging
 *   npx tsx scripts/seed-staging-banco-demo.ts --env=staging      (24 preguntas ficticias de la unidad 1 de «Probabilidad y Estadística»)
 * y el servidor de staging con MAESTRIA_PORTAL_INSTITUCION=1 y MAESTRIA_BANCO_DEL_PROGRAMA=1 (puestas al levantarlo, nunca en .env.local).
 *
 *   1. El invitado `stg-com2-<sufijo>` entra a «Probabilidad y Estadística» del Instituto Demo.
 *   2. Practica la unidad 1 con 10 preguntas: todos los enunciados están en la fixture.
 *   3. Una segunda práctica de la unidad 1 trae 10 enunciados distintos de los primeros.
 *   4. `ai_usage_log` no tiene ninguna fila de ese invitado con `endpoint = 'autodidacta'`.
 *   5. El progreso de la materia (`[data-progreso-unidades]`, en la pantalla de la materia) muestra los dos temas con datos.
 *   6. 390 y 1280, en claro y oscuro: axe sin serious ni critical y sin desborde.
 *   7. Limpieza: el invitado y todo lo suyo se borran.
 *
 * La tercera práctica, la que agotaría el tema, NO se corre acá (generaría con IA): la cubre app/api/generate-quiz/route.banco.test.ts.
 *
 *   E2E_BASE=http://localhost:3000 npx playwright test e2e/com2-practica-del-banco.spec.ts --workers=1 --retries=0
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const SLUG = 'instituto-demo'
const SUFIJO = Date.now().toString(36)
const NOMBRE = `stg-com2-${SUFIJO}`
const MATERIA_DEL_PORTAL = 'Probabilidad y Estadística'
const TEMAS_DE_LA_UNIDAD = ['Medidas de tendencia central', 'Medidas de dispersión']
const GRAVES = new Set(['serious', 'critical'])
/** 10 preguntas repartidas entre los dos temas de la unidad 1. */
const PREGUNTAS_POR_TEMA = 5

type Fixture = { temas: { tema: string; preguntas: { question: string }[] }[] }
const ENUNCIADOS_DE_LA_FIXTURE = new Set(
  (JSON.parse(readFileSync(join(process.cwd(), 'qa-fixtures', 'banco-demo', 'probabilidad.json'), 'utf8')) as Fixture).temas.flatMap((t) => t.preguntas.map((p) => p.question)),
)

let sql: Awaited<ReturnType<typeof sqlDeStaging>> | undefined
let contexto: BrowserContext
let page: Page
let materiaId = 0
let invitadoId = ''
const primera: string[] = []
const segunda: string[] = []
const pedidosDeIAFueraDelBanco: string[] = []
/** Los cuerpos de `/api/generate-quiz` tal como los recibió la página (Playwright no puede leer un stream con `response.text()`). */
const cuerposDelBanco: string[] = []
/** Los temas que pidió la página en cada pedido (para afirmar que se tildó solo la unidad 1). */
const temasPedidos: string[][] = []

test.beforeAll(async ({ browser }) => {
  sql = await sqlDeStaging().catch(() => undefined)
  contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', reducedMotion: 'reduce' })
  page = await contexto.newPage()
  // El pedido sigue su camino real: `route.fetch()` espera la respuesta entera y se le entrega a la página igual, con el cuerpo anotado.
  await page.route('**/api/generate-quiz', async (ruta) => {
    const pedido = ruta.request().postDataJSON() as { topics?: { name: string }[] } | null
    temasPedidos.push((pedido?.topics ?? []).map((t) => t.name))
    const real = await ruta.fetch()
    cuerposDelBanco.push(await real.text())
    await ruta.fulfill({ response: real })
  })
  // Defensa: toda ruta de IA que no es la del banco se ataja y se anota. `/api/generate-quiz` pasa: es la ruta que sirve del banco.
  await page.route(/\/api\/(autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/, (ruta) => {
    pedidosDeIAFueraDelBanco.push(`${ruta.request().method()} ${new URL(ruta.request().url()).pathname}`)
    return ruta.abort('blockedbyclient')
  })
})

async function limpiar() {
  if (!sql) return
  const filas = (await sql`SELECT id FROM users WHERE name = ${NOMBRE} AND is_guest = TRUE`) as { id: string }[]
  for (const { id } of filas) {
    await sql`DELETE FROM ai_usage_log WHERE user_id = ${id}`.catch(() => undefined)
    await sql`DELETE FROM quiz_answers WHERE quiz_attempt_id IN (SELECT id FROM quiz_attempts WHERE user_id = ${id})`.catch(() => undefined)
    await sql`DELETE FROM quiz_attempts WHERE user_id = ${id}`.catch(() => undefined)
    await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${id}`.catch(() => undefined)
    await sql`DELETE FROM autodidacta_usos WHERE user_id = ${id}`.catch(() => undefined)
    await sql`DELETE FROM teacher_programs WHERE user_id = ${id} AND personal = TRUE`.catch(() => undefined)
    // `banco_programa_servidas` se va sola: ON DELETE CASCADE sobre users.
    await sql`DELETE FROM users WHERE id = ${id} AND is_guest = TRUE`.catch(() => undefined)
  }
}

test.afterAll(async () => {
  try {
    await limpiar()
  } finally {
    await contexto?.close()
  }
})

async function sinGravesDeAxe(p: Page, pantalla: string) {
  const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  expect(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), `${pantalla}: axe`).toEqual([])
}

async function modo(p: Page, m: 'claro' | 'oscuro') {
  await p.evaluate((x) => {
    try { localStorage.setItem('maestria-tema', x) } catch {}
    document.documentElement.setAttribute('data-theme', x)
  }, m)
  await p.waitForTimeout(300)
}

/**
 * Frena con un error claro ANTES de pedir la práctica si el banco no alcanza para los dos temas (5 por tema, sin contar lo que ya le salió
 * al invitado): si faltara, la ruta generaría con IA real.
 */
async function exigirStockDelBanco() {
  const filas = (await sql!`
    SELECT p.tema_nombre, COUNT(*)::int AS n
    FROM banco_programa_preguntas p
    JOIN programas_compartidos pc ON pc.id = p.programa_id AND pc.slug = 'demoprobab'
    WHERE p.estado = 'activa' AND p.tema_nombre = ANY(${TEMAS_DE_LA_UNIDAD})
      AND NOT EXISTS (SELECT 1 FROM banco_programa_servidas s WHERE s.pregunta_id = p.id AND s.user_id = ${invitadoId})
    GROUP BY p.tema_nombre
  `) as { tema_nombre: string; n: number }[]
  const por = Object.fromEntries(filas.map((f) => [f.tema_nombre, Number(f.n)]))
  const faltan = TEMAS_DE_LA_UNIDAD.filter((t) => (por[t] ?? 0) < PREGUNTAS_POR_TEMA)
  if (faltan.length > 0) {
    throw new Error(`El banco no alcanza para pedir la práctica sin IA: faltan preguntas activas (hacen falta ${PREGUNTAS_POR_TEMA} por tema) en ${faltan.map((t) => `«${t}» (${por[t] ?? 0})`).join(', ')}. Corré scripts/seed-staging-banco-demo.ts --env=staging.`)
  }
}

/** La IA en 0, medida ANTES de borrar al invitado (`ai_usage_log` se va en cascada con el usuario): ninguna fila suya, de ningún uso. */
async function iaEnCeroDelInvitado(cuando: string) {
  const [r] = (await sql!`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id = ${invitadoId}`) as { n: number }[]
  expect(r.n, `${cuando}: el invitado tiene filas en ai_usage_log (se generó con IA)`).toBe(0)
}

/** Practica la unidad 1 con 10 preguntas y devuelve los enunciados que llegaron por el stream. */
async function practicarLaUnidadUno(): Promise<string[]> {
  await exigirStockDelBanco()
  await page.goto(`/autodidacta/${materiaId}`)
  await esperarHidratacion(page)
  await expect(page.getByRole('heading', { name: 'Elegí qué practicar' })).toBeVisible()
  const practicar = contenido(page).locator('[data-practicar-a-medida]')
  // P3-16 (C298): en el portal «Todo el programa» arranca tildado como estado propio (las unidades se ven destildadas) y tocar una unidad lo destilda solo.
  // El `uncheck()` de abajo ya no hace falta para elegir solo la unidad 1: se deja porque deja la misma selección de partida.
  await practicar.getByRole('checkbox', { name: 'Todo el programa' }).uncheck()
  await practicar.getByRole('checkbox').nth(1).check() // la primera unidad (el 0 es «Todo el programa»)
  const campo = practicar.getByLabel(/^Otra cantidad/)
  await campo.fill('10')
  const antes = cuerposDelBanco.length
  await practicar.getByRole('button', { name: 'Empezar con 10 preguntas' }).click()
  await expect.poll(() => cuerposDelBanco.length, { timeout: 60_000, message: 'no llegó la respuesta de /api/generate-quiz' }).toBeGreaterThan(antes)
  const cuerpo = cuerposDelBanco[cuerposDelBanco.length - 1]
  expect([...(temasPedidos.at(-1) ?? [])].sort(), 'el pedido tiene que ser solo de la unidad 1').toEqual([...TEMAS_DE_LA_UNIDAD].sort())
  const lector = crearLectorDeEventos()
  const eventos: EventoDeGeneracion[] = [...lector.empujar(cuerpo), ...lector.cerrar()]
  const enunciados = eventos.flatMap((e) => (e.tipo === 'pregunta' ? [String((e.pregunta as { question?: string }).question)] : []))
  expect(eventos[0]?.tipo, 'el stream empieza con `inicio`').toBe('inicio')
  expect(eventos.at(-1)?.tipo, 'el stream termina con `fin`').toBe('fin')
  // La práctica se contesta entera, para que «Mi progreso» tenga con qué.
  await page.getByRole('radio').first().waitFor({ state: 'visible', timeout: 30_000 })
  for (let i = 0; i < enunciados.length; i++) await responderUna(page)
  await esperarHidratacion(page)
  return enunciados
}

test('1 · el invitado entra al portal y abre «Probabilidad y Estadística»', async () => {
  test.skip(!sql, 'sin base de staging')
  const [banco] = (await sql!`SELECT COUNT(*)::int AS n FROM banco_programa_preguntas WHERE modelo = 'stg-com2-fixture'`.catch(() => [{ n: 0 }])) as { n: number }[]
  test.skip(banco.n < 24, 'falta la siembra: npx tsx scripts/seed-staging-banco-demo.ts --env=staging (y la 080)')
  const respuesta = await page.goto(`/i/${SLUG}`)
  expect(respuesta?.status(), 'la portada devolvió 404: falta MAESTRIA_PORTAL_INSTITUCION=1 o el seed del instituto').toBe(200)
  await esperarHidratacion(page)
  await llegarA(page, MATERIA_DEL_PORTAL)
  await page.getByRole('button', { name: new RegExp(`^${MATERIA_DEL_PORTAL}`) }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Tu nombre', { exact: true }).fill(NOMBRE)
  await dialogo.getByRole('button', { name: `Entrar a ${MATERIA_DEL_PORTAL}` }).click()
  await page.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
  materiaId = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
  expect(materiaId).toBeGreaterThan(0)
  const [m] = (await sql!`SELECT user_id FROM teacher_programs WHERE id = ${materiaId}`) as { user_id: string }[]
  invitadoId = m.user_id
  expect(invitadoId).toBeTruthy()
})

test('2 · la primera práctica de la unidad 1 trae 10 enunciados, todos de la fixture', async () => {
  test.skip(!invitadoId, 'depende del caso 1')
  test.setTimeout(180_000)
  primera.push(...(await practicarLaUnidadUno()))
  await iaEnCeroDelInvitado('después de la primera práctica')
  expect(primera).toHaveLength(10)
  for (const e of primera) expect(ENUNCIADOS_DE_LA_FIXTURE.has(e), `«${e}» no es de la fixture (¿generó con IA?)`).toBe(true)
})

test('3 · la segunda práctica trae 10 enunciados distintos de los primeros', async () => {
  test.skip(!invitadoId, 'depende del caso 1')
  test.setTimeout(180_000)
  segunda.push(...(await practicarLaUnidadUno()))
  await iaEnCeroDelInvitado('después de la segunda práctica')
  expect(segunda).toHaveLength(10)
  for (const e of segunda) expect(ENUNCIADOS_DE_LA_FIXTURE.has(e), `«${e}» no es de la fixture`).toBe(true)
  expect(segunda.filter((e) => primera.includes(e)), 'enunciados repetidos entre las dos prácticas').toEqual([])
})

test('4 · ai_usage_log no tiene ninguna fila del invitado y `autodidacta` tampoco (la IA quedó en 0)', async () => {
  test.skip(!sql || !invitadoId, 'depende del caso 1')
  await iaEnCeroDelInvitado('al final de las dos prácticas')
  const [r] = (await sql!`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id = ${invitadoId} AND endpoint = 'autodidacta'`) as { n: number }[]
  expect(r.n).toBe(0)
  expect(pedidosDeIAFueraDelBanco, 'rutas de IA pedidas').toEqual([])
})

test('5 · el progreso de la materia muestra los dos temas con datos (lo que dejó la práctica del banco)', async () => {
  test.skip(!invitadoId, 'depende del caso 1')
  // En el portal el progreso por tema vive en la pantalla de la materia (`ProgresoPorUnidad`), no en `/history`, que es de las tareas de un aula.
  await page.goto(`/autodidacta/${materiaId}`)
  await esperarHidratacion(page)
  const progreso = contenido(page).locator('[data-progreso-unidades]')
  await expect(progreso).toBeVisible({ timeout: 30_000 })
  await progreso.locator('summary').first().click() // la unidad 1
  for (const tema of TEMAS_DE_LA_UNIDAD) {
    const fila = progreso.locator('li[data-tema]').filter({ hasText: tema })
    await expect(fila, `«${tema}» en el progreso de la materia`).toBeVisible({ timeout: 30_000 })
    // Con respuestas guardadas el tema deja de estar «Sin datos»: prueba que lo servido del banco llegó anclado al tema de la copia.
    expect(await fila.getAttribute('data-nivel'), `«${tema}» sigue sin datos: el resultado no quedó anclado al tema`).not.toBe('sin_datos')
  }
})

for (const [ancho, alto] of [[390, 844], [1280, 800]] as const) {
  for (const tema of ['claro', 'oscuro'] as const) {
    test(`6 · ${ancho} px en ${tema}: la materia sin desborde y axe sin serious ni critical`, async () => {
      test.skip(!invitadoId, 'depende del caso 1')
      await page.setViewportSize({ width: ancho, height: alto })
      await page.goto(`/autodidacta/${materiaId}`)
      await esperarHidratacion(page)
      await modo(page, tema)
      await expect(page.getByRole('heading', { name: 'Elegí qué practicar' })).toBeVisible()
      const { scroll, visible } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
      expect(scroll, `desborde horizontal a ${ancho} en ${tema}`).toBeLessThanOrEqual(visible)
      await sinGravesDeAxe(page, `materia del portal a ${ancho} en ${tema}`)
    })
  }
}

test('7 · limpieza: el invitado y lo suyo se borran, 0 filas después', async () => {
  test.skip(!sql, 'sin base de staging')
  await limpiar()
  const [u] = (await sql!`SELECT COUNT(*)::int AS n FROM users WHERE name = ${NOMBRE}`) as { n: number }[]
  expect(u.n).toBe(0)
  if (invitadoId) {
    const [s] = (await sql!`SELECT COUNT(*)::int AS n FROM banco_programa_servidas WHERE user_id = ${invitadoId}`) as { n: number }[]
    const [p] = (await sql!`SELECT COUNT(*)::int AS n FROM teacher_programs WHERE user_id = ${invitadoId}`) as { n: number }[]
    expect([s.n, p.n]).toEqual([0, 0])
  }
})
