import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, responderUna, sqlDeStaging } from './ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { llegarA } from './portal-ayudas'
import { crearLectorDeEventos, type EventoDeGeneracion } from '../lib/stream-generacion'
import { fechaLargaDeDiaAR, diaIsoAR } from '../lib/fecha-ar'
import { PASES_DEL_INSTITUTO, AUTODIDACTA } from '../lib/textos'

/**
 * COM5 · El tope mensual del básico gratis, con un invitado del portal y SIN IA (USD 0). A 390 px. (Escrito, sin correr todavía.)
 *
 * Antes de correr, en staging:
 *   npx tsx scripts/run-migration-080.ts --env=staging
 *   npx tsx scripts/seed-staging-instituto-demo.ts --env=staging
 *   npx tsx scripts/seed-staging-banco-demo.ts --env=staging      (24 preguntas ficticias: 12 por tema en la unidad 1 de «Probabilidad y Estadística»)
 *
 * Variables del servidor de staging (puestas al levantarlo, nunca en .env.local):
 *   MAESTRIA_PORTAL_INSTITUCION=1
 *   MAESTRIA_BANCO_DEL_PROGRAMA=1
 *   MAESTRIA_BASICO_TOPE=1
 *   MAESTRIA_PILOTO_GRATIS_HASTA=2020-01-01      (una fecha pasada: el piloto ya terminó)
 *   y SIN MAESTRIA_BASICO_PRACTICAS_POR_MES ni MAESTRIA_BASICO_DIAGNOSTICOS_POR_MES: el caso cuenta con los cupos de Mauro (1 y 4).
 *
 * El stock. Cuatro prácticas de 10 preguntas de dos temas son 20 por tema y la fixture tiene 12. Por eso cada práctica es de 5 preguntas
 * («Otra cantidad» = 5): el servidor reparte 3 y 2, así que cuatro prácticas piden como mucho 12 de un mismo tema, justo lo que hay.
 * `exigirStockDelBanco` corta con un error claro antes de pedir si a algún tema le quedan menos de 3 sin servir al invitado (la ruta
 * generaría con IA) y, en el caso 1, si no hay 12 de cada uno.
 *
 *   1. El invitado `stg-com5-<sufijo>` entra a «Probabilidad y Estadística» del Instituto Demo.
 *   2. Cuatro prácticas del banco de la unidad 1 (destildado «Todo el programa»: cada pedido lleva SOLO esos dos temas), 5 preguntas cada una.
 *   3. La quinta: la pantalla muestra el texto del tope, con el día en que se renueva, y «Entrar con Google»; las prácticas quedan apagadas.
 *      El servidor lo confirma: el mismo pedido da 402 con `motivo: 'tope_basico'` y `renuevaEl` el 1.º del mes que viene.
 *   4. `ai_usage_log` no tiene ninguna fila del invitado (medido ANTES de borrarlo: se va en cascada con el usuario).
 *   5. axe sin serious ni critical y sin desborde, a 390 en claro y oscuro.
 *   6. Limpieza: el invitado y todo lo suyo se borran.
 *
 * Además corren `com2-practica-del-banco` y `bv-portal` SIN la variable del tope, para ver que todo sigue igual.
 *
 *   E2E_BASE=http://localhost:3000 npx playwright test e2e/com5-tope-del-basico.spec.ts --workers=1 --retries=0
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const SLUG = 'instituto-demo'
const SUFIJO = Date.now().toString(36)
const NOMBRE = `stg-com5-${SUFIJO}`
const MATERIA_DEL_PORTAL = 'Probabilidad y Estadística'
const TEMAS_DE_LA_UNIDAD = ['Medidas de tendencia central', 'Medidas de dispersión']
const GRAVES = new Set(['serious', 'critical'])
const PRACTICAS_DEL_MES = 4
const PREGUNTAS_POR_PRACTICA = 5
/** Con 5 preguntas y 2 temas, un tema puede tocar 3 por práctica. */
const MAXIMO_POR_TEMA_Y_PRACTICA = Math.ceil(PREGUNTAS_POR_PRACTICA / TEMAS_DE_LA_UNIDAD.length)
const STOCK_POR_TEMA_PEOR_CASO = MAXIMO_POR_TEMA_Y_PRACTICA * PRACTICAS_DEL_MES

/** El 1.º del mes que viene, en hora de Argentina (lo que dice el servidor en `renuevaEl`). */
function renuevaElEsperado(): string {
  const [anio, mes] = diaIsoAR(new Date()).split('-').map(Number)
  return mes === 12 ? `${anio + 1}-01-01` : `${anio}-${String(mes + 1).padStart(2, '0')}-01`
}

let sql: Awaited<ReturnType<typeof sqlDeStaging>> | undefined
let contexto: BrowserContext
let page: Page
let materiaId = 0
let invitadoId = ''
const enunciadosPorPractica: string[][] = []
const cuerposDelBanco: string[] = []
const temasPedidos: string[][] = []
const pedidosDeIAFueraDelBanco: string[] = []
let ultimoPedido = ''

test.beforeAll(async ({ browser }) => {
  sql = await sqlDeStaging().catch(() => undefined)
  contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', reducedMotion: 'reduce' })
  page = await contexto.newPage()
  // El pedido sigue su camino real: `route.fetch()` espera la respuesta entera y se le entrega a la página igual, con el cuerpo anotado.
  await page.route('**/api/generate-quiz', async (ruta) => {
    const pedido = ruta.request().postDataJSON() as { topics?: { name: string }[] } | null
    temasPedidos.push((pedido?.topics ?? []).map((t) => t.name))
    ultimoPedido = ruta.request().postData() ?? ''
    const real = await ruta.fetch()
    cuerposDelBanco.push(await real.text())
    await ruta.fulfill({ response: real })
  })
  // Defensa: toda ruta de IA que no es la del banco se ataja y se anota.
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
 * Frena con un error claro ANTES de pedir si el banco no alcanza para la próxima práctica sin IA: a cada tema le tienen que quedar al menos
 * `minimoPorTema` preguntas activas sin servir a este invitado (si faltara, la ruta generaría con IA real).
 */
async function exigirStockDelBanco(minimoPorTema: number) {
  const filas = (await sql!`
    SELECT p.tema_nombre, COUNT(*)::int AS n
    FROM banco_programa_preguntas p
    JOIN programas_compartidos pc ON pc.id = p.programa_id AND pc.slug = 'demoprobab'
    WHERE p.estado = 'activa' AND p.tema_nombre = ANY(${TEMAS_DE_LA_UNIDAD})
      AND NOT EXISTS (SELECT 1 FROM banco_programa_servidas s WHERE s.pregunta_id = p.id AND s.user_id = ${invitadoId || '-'})
    GROUP BY p.tema_nombre
  `) as { tema_nombre: string; n: number }[]
  const por = Object.fromEntries(filas.map((f) => [f.tema_nombre, Number(f.n)]))
  const faltan = TEMAS_DE_LA_UNIDAD.filter((t) => (por[t] ?? 0) < minimoPorTema)
  if (faltan.length > 0) {
    throw new Error(`El banco no alcanza para pedir la práctica sin IA: hacen falta ${minimoPorTema} por tema y faltan en ${faltan.map((t) => `«${t}» (${por[t] ?? 0})`).join(', ')}. Corré scripts/seed-staging-banco-demo.ts --env=staging.`)
  }
}

async function servidasDelInvitado(): Promise<number> {
  const [r] = (await sql!`SELECT COUNT(*)::int AS n FROM banco_programa_servidas WHERE user_id = ${invitadoId}`) as { n: number }[]
  return r.n
}

/** La IA en 0, medida ANTES de borrar al invitado: ninguna fila suya, de ningún uso. */
async function iaEnCeroDelInvitado(cuando: string) {
  const [r] = (await sql!`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id = ${invitadoId}`) as { n: number }[]
  expect(r.n, `${cuando}: el invitado tiene filas en ai_usage_log (se generó con IA)`).toBe(0)
}

/** Una práctica de 5 preguntas de la unidad 1, contestada entera. Devuelve los enunciados que llegaron por el stream. */
async function practicarLaUnidadUno(): Promise<string[]> {
  await exigirStockDelBanco(MAXIMO_POR_TEMA_Y_PRACTICA)
  await page.goto(`/autodidacta/${materiaId}`)
  await esperarHidratacion(page)
  await expect(page.getByRole('heading', { name: 'Elegí qué practicar' })).toBeVisible()
  const practicar = contenido(page).locator('[data-practicar-a-medida]')
  // P3-16 (C298): en el portal «Todo el programa» arranca tildado como estado propio (las unidades se ven destildadas) y tocar una unidad lo destilda solo.
  // El `uncheck()` de abajo ya no hace falta para elegir solo la unidad 1: se deja porque deja la misma selección de partida.
  await practicar.getByRole('checkbox', { name: 'Todo el programa' }).uncheck()
  await practicar.getByRole('checkbox').nth(1).check() // la primera unidad (el 0 es «Todo el programa»)
  await practicar.getByLabel(/^Otra cantidad/).fill(String(PREGUNTAS_POR_PRACTICA))
  const antes = cuerposDelBanco.length
  await practicar.getByRole('button', { name: `Empezar con ${PREGUNTAS_POR_PRACTICA} preguntas` }).click()
  await expect.poll(() => cuerposDelBanco.length, { timeout: 60_000, message: 'no llegó la respuesta de /api/generate-quiz' }).toBeGreaterThan(antes)
  expect([...(temasPedidos.at(-1) ?? [])].sort(), 'el pedido tiene que ser solo de la unidad 1').toEqual([...TEMAS_DE_LA_UNIDAD].sort())
  const lector = crearLectorDeEventos()
  const eventos: EventoDeGeneracion[] = [...lector.empujar(cuerposDelBanco[cuerposDelBanco.length - 1]), ...lector.cerrar()]
  expect(eventos[0]?.tipo, 'el stream empieza con `inicio` (si fuera un 402 vendría como JSON)').toBe('inicio')
  const enunciados = eventos.flatMap((e) => (e.tipo === 'pregunta' ? [String((e.pregunta as { question?: string }).question)] : []))
  expect(enunciados).toHaveLength(PREGUNTAS_POR_PRACTICA)
  await page.getByRole('radio').first().waitFor({ state: 'visible', timeout: 30_000 })
  for (let i = 0; i < enunciados.length; i++) await responderUna(page)
  await esperarHidratacion(page)
  return enunciados
}

test('1 · el invitado entra al portal y abre «Probabilidad y Estadística»', async () => {
  test.skip(!sql, 'sin base de staging')
  const [banco] = (await sql!`SELECT COUNT(*)::int AS n FROM banco_programa_preguntas WHERE modelo = 'stg-com2-fixture'`.catch(() => [{ n: 0 }])) as { n: number }[]
  test.skip(banco.n < 24, 'falta la siembra: npx tsx scripts/seed-staging-banco-demo.ts --env=staging (y la 080)')
  // La fixture alcanza solo si hay 12 por tema (4 prácticas de 5 preguntas, hasta 3 de un tema cada una).
  await exigirStockDelBanco(STOCK_POR_TEMA_PEOR_CASO)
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

for (let n = 1; n <= PRACTICAS_DEL_MES; n++) {
  test(`2 · la práctica ${n} de ${PRACTICAS_DEL_MES} sale del banco (solo la unidad 1) y no llama a la IA`, async () => {
    test.skip(!invitadoId, 'depende del caso 1')
    test.setTimeout(180_000)
    const enunciados = await practicarLaUnidadUno()
    enunciadosPorPractica.push(enunciados)
    await iaEnCeroDelInvitado(`después de la práctica ${n}`)
    // Ni un enunciado repetido entre las prácticas del mes.
    const todos = enunciadosPorPractica.flat()
    expect(new Set(todos).size, 'enunciados repetidos entre prácticas').toBe(todos.length)
  })
}

test('3 · la quinta práctica: la pantalla muestra el texto del tope y «Entrar con Google», y el servidor da 402', async () => {
  test.skip(enunciadosPorPractica.length < PRACTICAS_DEL_MES, 'dependen las cuatro prácticas')
  await page.goto(`/autodidacta/${materiaId}`)
  await esperarHidratacion(page)
  const renuevaEl = renuevaElEsperado()
  const texto = AUTODIDACTA.topeDelBasico.practica(PRACTICAS_DEL_MES, fechaLargaDeDiaAR(renuevaEl))
  const tope = page.getByRole('region', { name: AUTODIDACTA.topeDelBasico.regionDelTope })
  await expect(tope.getByText(texto, { exact: true })).toBeVisible({ timeout: 30_000 })
  await expect(tope.getByText(PASES_DEL_INSTITUTO.caja.invitado, { exact: true })).toBeVisible()
  await expect(tope.getByRole('button', { name: AUTODIDACTA.topeDelBasico.entrar, exact: true })).toBeVisible()
  // El servidor lo confirma con el mismo pedido de la última práctica (la cookie del invitado viaja con `page.request`).
  // No se afirma que «Generar» esté deshabilitado: lo que importa es el aviso y el 402.
  expect(ultimoPedido, 'falta el pedido de la última práctica').not.toBe('')
  const servidasAntes = await servidasDelInvitado()
  const respuesta = await page.request.post('/api/generate-quiz', { data: ultimoPedido, headers: { 'content-type': 'application/json' } })
  expect(respuesta.status()).toBe(402)
  expect(await respuesta.json()).toMatchObject({ pase: true, motivo: 'tope_basico', renuevaEl, error: texto })
  expect(await servidasDelInvitado(), 'el 402 no sirvió ninguna pregunta del banco').toBe(servidasAntes)
})

test('4 · ai_usage_log no tiene ninguna fila del invitado y `autodidacta` tampoco (la IA quedó en 0)', async () => {
  test.skip(!sql || !invitadoId, 'depende del caso 1')
  await iaEnCeroDelInvitado('al final de las cuatro prácticas y del tope')
  const [r] = (await sql!`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id = ${invitadoId} AND endpoint = 'autodidacta'`) as { n: number }[]
  expect(r.n).toBe(0)
  const [usos] = (await sql!`SELECT COUNT(*)::int AS n FROM autodidacta_usos WHERE user_id = ${invitadoId} AND program_id = ${materiaId} AND tipo = 'practica'`) as { n: number }[]
  expect(usos.n, 'las cuatro prácticas quedaron en autodidacta_usos y la quinta no').toBe(PRACTICAS_DEL_MES)
  expect(pedidosDeIAFueraDelBanco, 'rutas de IA pedidas').toEqual([])
})

for (const tema of ['claro', 'oscuro'] as const) {
  test(`5 · 390 px en ${tema}: la materia con el tope, sin desborde y con axe sin serious ni critical`, async () => {
    test.skip(!invitadoId, 'depende del caso 1')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`/autodidacta/${materiaId}`)
    await esperarHidratacion(page)
    await modo(page, tema)
    await expect(page.getByRole('region', { name: AUTODIDACTA.topeDelBasico.regionDelTope })).toBeVisible()
    const { scroll, visible } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
    expect(scroll, `desborde horizontal a 390 en ${tema}`).toBeLessThanOrEqual(visible)
    await sinGravesDeAxe(page, `materia con el tope a 390 en ${tema}`)
  })
}

test('6 · limpieza: el invitado y lo suyo se borran, 0 filas después', async () => {
  test.skip(!sql, 'sin base de staging')
  await limpiar()
  const [u] = (await sql!`SELECT COUNT(*)::int AS n FROM users WHERE name = ${NOMBRE}`) as { n: number }[]
  expect(u.n).toBe(0)
  if (invitadoId) {
    const [s] = (await sql!`SELECT COUNT(*)::int AS n FROM banco_programa_servidas WHERE user_id = ${invitadoId}`) as { n: number }[]
    const [p] = (await sql!`SELECT COUNT(*)::int AS n FROM teacher_programs WHERE user_id = ${invitadoId}`) as { n: number }[]
    const [a] = (await sql!`SELECT COUNT(*)::int AS n FROM autodidacta_usos WHERE user_id = ${invitadoId}`) as { n: number }[]
    expect([s.n, p.n, a.n]).toEqual([0, 0, 0])
  }
})
