import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, preguntasSimuladas, responderUna, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { llegarA } from './portal-ayudas'
import { AUTODIDACTA, AUTODIDACTA_PROGRESO as P, CUENTA, PORTAL } from '../lib/textos'

/**
 * L9-3 · P3-18: «Qué cambió» viene en el HTML del servidor, y la cookie `maestria_foto_<id>` se borra con «¿No sos vos? Empezar de
 * nuevo» (el «No soy…» de la portada) y al cerrar sesión. SIN IA (USD 0).
 *
 * Antes, en staging: la 080, `seed-staging-instituto-demo.ts` y `seed-staging-banco-demo.ts`. Servidor con
 * MAESTRIA_PORTAL_INSTITUCION=1 y MAESTRIA_BANCO_DEL_PROGRAMA=1, sin claves de IA.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l9-3-que-cambio.spec.ts --workers=1
 *
 * La práctica de «Qué cambió» sale del BANCO (ruta real, con el stock comprobado antes). En los casos de la cookie,
 * `/api/generate-quiz` va simulado: la cookie la deja el navegador al empezar, no hace falta pedir nada de verdad.
 * Datos: `stg-l9-…`, borrados en `afterAll`.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const SLUG = 'instituto-demo'
const SUFIJO = Date.now().toString(36)
const INVITADA = `stg-l9-inv-${SUFIJO}`
const CUENTA_ID = `stg-l9-cuenta-${SUFIJO}`
const MATERIA = 'Probabilidad y Estadística'
const TEMAS_DE_LA_UNIDAD = ['Medidas de tendencia central', 'Medidas de dispersión']
const PREFIJO_DE_COOKIE = 'maestria_foto_'
/** El bloque vacío es `<div … data-que-cambio=""></div>`: con esto solo coincide si el servidor lo dibujó con su título. */
// L18-c: según cómo salgan las respuestas, el bloque trae el título o la línea «Con tu práctica, para reforzar: …».
const PARA_REFORZAR = P.cambioParaReforzar('').replace(/\.$/, '').trim()
const BLOQUE_EN_EL_HTML = new RegExp(`data-que-cambio=""><p[^>]*>(${P.queCambioTitulo}</p>|${PARA_REFORZAR})`)

let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let usoAntes = -1
const contextos: BrowserContext[] = []
const personas: string[] = []

async function usoDeIA(): Promise<number> {
  const [f] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log`) as { n: number }[]
  return Number(f.n)
}

test.beforeAll(async () => {
  sql = await sqlDeStaging()
  usoAntes = await usoDeIA()
})

test.afterAll(async () => {
  for (const c of contextos) await c.close().catch(() => {})
  if (!sql) return
  const invitadas = (await sql`SELECT id FROM users WHERE name = ${INVITADA} AND is_guest = TRUE`) as { id: string }[]
  const ids = [...new Set([...personas, ...invitadas.map((f) => f.id), CUENTA_ID])]
  try {
    // Contado ANTES de borrar a las personas (`ai_usage_log` se va en cascada).
    if (usoAntes >= 0) expect(await usoDeIA(), 'IA en 0: `ai_usage_log` cambió durante el spec').toBe(usoAntes)
  } finally {
    await sql`DELETE FROM quiz_answers WHERE quiz_attempt_id IN (SELECT id FROM quiz_attempts WHERE user_id = ANY(${ids}))`
    await sql`DELETE FROM quiz_attempts WHERE user_id = ANY(${ids})`
    await sql`DELETE FROM autodidacta_resultados WHERE user_id = ANY(${ids})`
    await sql`DELETE FROM autodidacta_usos WHERE user_id = ANY(${ids})`
    await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${ids}) AND personal = TRUE`
    await sql`DELETE FROM users WHERE id = ANY(${ids})`
  }
})

async function pestana(browser: import('@playwright/test').Browser) {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', reducedMotion: 'reduce' })
  contextos.push(ctx)
  await sinPrimeraVez(ctx)
  const page = await ctx.newPage()
  // Salir de la pantalla con un cuestionario abierto no puede quedar frenado por un diálogo del navegador.
  page.on('dialog', (d) => void d.accept().catch(() => {}))
  for (const patron of ['**/api/autodidacta/*/trabajo-practico', '**/api/curriculum/parse-program', '**/api/quiz/grade-short-answer']) {
    await page.route(patron, (ruta) => ruta.abort('blockedbyclient'))
  }
  return { ctx, page }
}

const cookiesDeFoto = async (ctx: BrowserContext) => (await ctx.cookies()).filter((c) => c.name.startsWith(PREFIJO_DE_COOKIE)).map((c) => c.name)

/** Entra a la materia por la portada: la invitada pone su nombre; la cuenta entra directo. Devuelve la materia. */
async function abrirLaMateria(page: Page, nombreDeInvitada?: string): Promise<number> {
  const respuesta = await page.goto(`/i/${SLUG}`)
  expect(respuesta?.status(), 'falta MAESTRIA_PORTAL_INSTITUCION=1 o el seed del instituto').toBe(200)
  await esperarHidratacion(page)
  await llegarA(page, MATERIA)
  await contenido(page).getByRole('button', { name: new RegExp(`^${MATERIA}`) }).click()
  if (nombreDeInvitada) {
    const dialogo = page.getByRole('dialog')
    await dialogo.getByLabel(PORTAL.entrar.campo, { exact: true }).fill(nombreDeInvitada)
    await dialogo.getByRole('button', { name: PORTAL.entrar.boton(MATERIA), exact: true }).click()
  }
  await page.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
  const id = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
  expect(id).toBeGreaterThan(0)
  const [m] = (await sql`SELECT user_id FROM teacher_programs WHERE id = ${id}`) as { user_id: string }[]
  personas.push(m.user_id)
  await esperarHidratacion(page)
  // Con cuenta y sin diagnóstico, «Practicá» llega plegado en «Prefiero practicar sin diagnóstico» (BX2); la invitada del portal lo ve directo.
  if (!nombreDeInvitada) await contenido(page).locator('[data-practicar-plegado] > summary').click({ timeout: 60_000 })
  await expect(contenido(page).locator('[data-practicar-a-medida]')).toBeVisible({ timeout: 60_000 })
  return id
}

/** Empieza una práctica con preguntas simuladas: deja la cookie de la foto sin pedir nada al servidor. */
async function empezarSimulada(ctx: BrowserContext, page: Page, materiaId: number) {
  let pedidos = 0
  await page.route('**/api/generate-quiz', async (ruta) => {
    pedidos += 1
    await ruta.fulfill({ json: { questions: preguntasSimuladas(5) } })
  })
  expect(await cookiesDeFoto(ctx), 'antes de practicar no hay foto').toEqual([])
  const form = contenido(page).locator('[data-practicar-a-medida]')
  // En el portal «Todo el programa» ya viene tildado; en la cuenta arranca destildado (P3-16) y «Generar» queda deshabilitado.
  await form.getByRole('checkbox', { name: AUTODIDACTA.practicar.todoElPrograma, exact: true }).check()
  await form.getByRole('button', { name: /^Generar/ }).click()
  await expect.poll(() => cookiesDeFoto(ctx), { message: 'la práctica no dejó la cookie de la foto' }).toEqual([`${PREFIJO_DE_COOKIE}${materiaId}`])
  expect(pedidos).toBe(1)
}

test('P3-18: después de una práctica del banco, «Qué cambió» viene en el HTML del servidor', async ({ browser }) => {
  test.setTimeout(240_000)
  const { ctx, page } = await pestana(browser)
  const materiaId = await abrirLaMateria(page, INVITADA)
  const invitadaId = personas.at(-1)!

  // Control: sin práctica, el HTML trae el bloque vacío.
  const sinPractica = await page.goto(`/autodidacta/${materiaId}`)
  expect(await sinPractica!.text()).not.toMatch(BLOQUE_EN_EL_HTML)
  await esperarHidratacion(page)

  // Que el banco alcance: si faltara una pregunta, la ruta generaría con IA.
  const stock = (await sql`
    SELECT p.tema_nombre, COUNT(*)::int AS n FROM banco_programa_preguntas p
    JOIN programas_compartidos pc ON pc.id = p.programa_id AND pc.slug = 'demoprobab'
    WHERE p.estado = 'activa' AND p.tema_nombre = ANY(${TEMAS_DE_LA_UNIDAD})
    GROUP BY p.tema_nombre
  `) as { tema_nombre: string; n: number }[]
  expect(stock.filter((s) => s.n >= 5).length, 'falta la siembra del banco (seed-staging-banco-demo.ts)').toBe(2)

  const form = contenido(page).locator('[data-practicar-a-medida]')
  await form.getByRole('checkbox', { name: AUTODIDACTA.practicar.todoElPrograma, exact: true }).uncheck()
  await form.getByRole('checkbox').nth(1).check() // la unidad 1 (el 0 es «Todo el programa»)
  await form.getByLabel(`${AUTODIDACTA.practicar.cantidadCampo} (${AUTODIDACTA.practicar.cantidadAyuda})`, { exact: true }).fill('10')
  await form.getByRole('button', { name: 'Generar 10 preguntas', exact: true }).click()
  await page.getByRole('radio').first().waitFor({ state: 'visible', timeout: 60_000 })
  for (let i = 0; i < 10; i++) await responderUna(page)
  await expect
    .poll(async () => ((await sql`SELECT COUNT(*)::int AS n FROM autodidacta_resultados WHERE user_id = ${invitadaId} AND program_id = ${materiaId}`) as { n: number }[])[0].n, {
      message: 'la práctica no quedó guardada',
      timeout: 30_000,
    })
    .toBeGreaterThan(0)
  expect(await cookiesDeFoto(ctx)).toEqual([`${PREFIJO_DE_COOKIE}${materiaId}`])

  // La vuelta a la materia es una carga completa: se mira el cuerpo de la respuesta, antes de que hidrate nada.
  const vuelta = await page.goto(`/autodidacta/${materiaId}`)
  expect(await vuelta!.text(), '«Qué cambió» no vino en el HTML del servidor').toMatch(BLOQUE_EN_EL_HTML)
  await esperarHidratacion(page)
  await expect(contenido(page).locator('[data-que-cambio] > p').first(), 'y no se va al hidratar').toHaveText(new RegExp(`^(${P.queCambioTitulo}$|${PARA_REFORZAR})`))
  await expect.poll(() => cookiesDeFoto(ctx), { message: 'la pantalla consume la cookie' }).toEqual([])
})

test('P3-18: «¿No sos vos? Empezar de nuevo» no deja ninguna cookie de la foto', async ({ browser }) => {
  test.setTimeout(180_000)
  const { ctx, page } = await pestana(browser)
  const materiaId = await abrirLaMateria(page, INVITADA)
  await empezarSimulada(ctx, page, materiaId)

  await page.goto(`/i/${SLUG}`)
  await esperarHidratacion(page)
  expect(await cookiesDeFoto(ctx), 'la portada no la toca').toHaveLength(1)
  await contenido(page).getByRole('button', { name: PORTAL.portada.noSoy, exact: true }).click()
  await expect(contenido(page).getByRole('button', { name: PORTAL.portada.noSoy, exact: true })).toHaveCount(0, { timeout: 30_000 })
  expect(await cookiesDeFoto(ctx)).toEqual([])
})

test('P3-18: cerrar sesión no deja ninguna cookie de la foto', async ({ browser }) => {
  test.setTimeout(180_000)
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at) VALUES (${CUENTA_ID}, ${`${CUENTA_ID}@example.com`}, 'Alumna Prueba L9', 'ALUMNO', true, NOW(), NOW())`
  personas.push(CUENTA_ID)
  const { ctx, page } = await pestana(browser)
  await entrarConId(page, CUENTA_ID)
  const materiaId = await abrirLaMateria(page)
  await empezarSimulada(ctx, page, materiaId)

  // /aulas (que acá lleva a «Mis materias») no consume la cookie de ninguna materia: la borra (o no) solo el cierre de sesión.
  await page.goto('/aulas')
  await esperarHidratacion(page)
  expect(await cookiesDeFoto(ctx)).toHaveLength(1)
  await page.getByRole('button', { name: CUENTA.abrirMenu, exact: true }).click()
  await page.getByRole('menuitem', { name: CUENTA.cerrarSesion, exact: true }).click()
  await page.waitForURL((u) => u.pathname === '/', { timeout: 60_000 })
  expect(await cookiesDeFoto(ctx)).toEqual([])
})
