import { randomBytes } from 'node:crypto'
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { BASE } from './base'
import { MIS_MATERIAS, PAGAR, PLAN, WIZARD_TEMARIO } from '../lib/textos'

/**
 * L52 (la docente que paga): C621, C624 y C628, a 390 y 1280. Sin IA y sin Mercado Pago: el plan vencido y el pago cancelado se
 * siembran por SQL, y el «hay checkout» se simula sobre GET /api/teacher/plan. Nunca se toca un botón de pago y /api/pagos/*
 * queda cortado. Datos ficticios `eqa-l52-`, uno por test, borrados al final.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l52.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PREFIJO = 'eqa-l52-'
const SUFIJO = Date.now().toString(36)
const ANCHOS = [390, 1280] as const
const CORTADO = /\/api\/(generate-quiz|explain-error|curriculum\/parse-program|quiz\/grade|quiz\/pista|teacher\/programs\/extract|pagos\/)/
const UNIDADES = [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema uno' }] }]

const sqlPromesa = sqlDeStaging()
type Sql = Awaited<typeof sqlPromesa>

async function limpiar(sql: Sql) {
  const ids = `${PREFIJO}%`
  await sql`DELETE FROM pagos WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM classrooms WHERE teacher_id LIKE ${ids}`
  await sql`DELETE FROM teacher_programs WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM users WHERE id LIKE ${ids}`
}

async function persona(sql: Sql, id: string, nombre: string, rol: 'DOCENTE' | 'ALUMNO') {
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${id}, ${`stg-${id}@staging.invalid`}, ${nombre}, ${rol}, true, ${rol === 'DOCENTE' ? 'particular' : null}, NOW(), NOW())`
}

/**
 * Una docente con un plan de 5 vencido ayer y alumnos en dos grupos: con dos cursos ya no cabe en el gratis, así que queda
 * `vencido` (lib/planes.ts, cabeEnElGratis).
 */
async function docenteVencida(sql: Sql, caso: string) {
  const p = `${PREFIJO}${SUFIJO}-${caso}`
  const docente = `${p}-doc`
  await persona(sql, docente, 'Docente Ficticia L52', 'DOCENTE')
  await sql`UPDATE users SET plan_nivel = 1, plan_vence_el = NOW() - INTERVAL '1 day' WHERE id = ${docente}`
  const [tp] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status)
    VALUES (${docente}, ${`Materia Ficticia ${caso}`}, 'book-open', 'teal', '{}'::jsonb, ${JSON.stringify(UNIDADES)}::jsonb, 'Superior', 'manual', 'active')
    RETURNING id`) as { id: number }[]
  for (const n of [1, 2]) {
    const alumno = `${p}-a${n}`
    await persona(sql, alumno, `Alumna Ficticia ${n}`, 'ALUMNO')
    const [g] = (await sql`INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
      VALUES (${docente}, ${tp.id}, ${`Grupo Ficticio ${n}`}, ${randomBytes(4).toString('hex').slice(0, 6).toUpperCase()}, 'open') RETURNING id`) as { id: number }[]
    await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status) VALUES (${g.id}, ${alumno}, ${`Alumna Ficticia ${n}`}, true, 'active')`
  }
  return docente
}

const contextos: BrowserContext[] = []

async function entrar(browser: Browser, ancho: number, userId: string) {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: ancho === 390 ? 844 : 800 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(ctx)
  await ctx.route(CORTADO, (r) => r.abort())
  await ctx.route(/mercadopago|mercadolibre/i, (r) => r.abort())
  await sinPrimeraVez(ctx)
  const page = await ctx.newPage()
  page.setDefaultTimeout(60_000)
  await entrarConId(page, userId)
  return page
}

async function ir(page: Page, ruta: string) {
  await page.goto(ruta, { timeout: 120_000 })
  await esperarHidratacion(page)
}

test.beforeAll(async () => limpiar(await sqlPromesa))
test.afterEach(async () => {
  for (const ctx of contextos.splice(0)) await ctx.close()
})
test.afterAll(async () => {
  const sql = await sqlPromesa
  await limpiar(sql)
  const [q] = (await sql`SELECT COUNT(*)::int AS n FROM users WHERE id LIKE ${`${PREFIJO}%`}`) as { n: number }[]
  expect(q.n).toBe(0)
})

for (const ancho of ANCHOS) {
  test(`C621 · ${ancho}: vencida y con checkout, «Ver planes y precios» lleva a /precios`, async ({ browser }) => {
    test.setTimeout(300_000)
    const docente = await docenteVencida(await sqlPromesa, `v${ancho}`)
    const page = await entrar(browser, ancho, docente)
    // Del servidor :3100 no se depende: hay precio, hay checkout y no hay link fijo.
    await page.route('**/api/teacher/plan', async (route) => {
      const respuesta = await route.fetch()
      const cuerpo = (await respuesta.json()) as Record<string, unknown>
      await route.fulfill({ response: respuesta, json: { ...cuerpo, renovar: { nivel: 1, cupo: 5, mensual: { monto: 1000, link: null }, pase: null, checkout: true } } })
    })
    await ir(page, '/teacher')
    await expect(contenido(page).getByRole('heading', { name: PLAN.vencimiento.tituloPlan })).toBeVisible()
    // La página trae el plan del servidor y no lo vuelve a pedir: volver a la pestaña lo relee (y ahí responde la simulación).
    const enlace = contenido(page).getByRole('link', { name: PLAN.opciones.verPlanesYPrecios })
    await expect(async () => {
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
      await expect(enlace).toBeVisible({ timeout: 2_000 })
    }).toPass({ timeout: 60_000 })
    await expect(enlace).toHaveAttribute('href', '/precios')
  })

  test(`C624 · ${ancho}: vencida, «Crear materia» abre el límite sin el asistente`, async ({ browser }) => {
    test.setTimeout(300_000)
    const sql = await sqlPromesa
    const docente = await docenteVencida(sql, `m${ancho}`)
    const page = await entrar(browser, ancho, docente)
    await ir(page, '/teacher?seccion=materias')
    await contenido(page).getByRole('button', { name: MIS_MATERIAS.crearMateria, exact: true }).click()
    const dialogo = page.getByRole('dialog')
    await expect(dialogo).toContainText(PLAN.vencimiento.tituloPlan)
    await expect(dialogo).toHaveCount(1)
    await expect(page.getByRole('button', { name: new RegExp(WIZARD_TEMARIO.pasos[2]) })).toHaveCount(0)
    await dialogo.getByRole('button', { name: PLAN.limite.volver, exact: true }).click()
    await expect(dialogo).toBeHidden()
    const [q] = (await sql`SELECT COUNT(*)::int AS n FROM teacher_programs WHERE user_id = ${docente}`) as { n: number }[]
    expect(q.n).toBe(1)
  })

  test(`C628 · ${ancho}: un pago cancelado dice que se canceló y ofrece intentar de nuevo`, async ({ browser }) => {
    test.setTimeout(300_000)
    const sql = await sqlPromesa
    const docente = `${PREFIJO}${SUFIJO}-p${ancho}-doc`
    await persona(sql, docente, 'Docente Ficticia L52', 'DOCENTE')
    const [pago] = (await sql`
      INSERT INTO pagos (user_id, plan, forma, cantidad, monto_lista, monto, estado, detalle)
      VALUES (${docente}, 'particular', 'mensual', 1, 1000, 1000, 'cancelado', ${JSON.stringify({ descripcion: 'Plan ficticio eqa-l52' })}::jsonb)
      RETURNING id`) as { id: number }[]
    const page = await entrar(browser, ancho, docente)
    await ir(page, `/precios/gracias?pago=${pago.id}`)
    await expect(page.getByRole('heading', { level: 1, name: PAGAR.gracias.cancelado })).toBeVisible()
    await expect(contenido(page).locator('[data-estado-del-pago="cancelado"]')).toContainText(PAGAR.gracias.canceladoDetalle)
    // Solo se mira a dónde lleva: no se toca, para no acercarse al checkout.
    await expect(page.getByRole('link', { name: PAGAR.gracias.intentarDeNuevo, exact: true })).toHaveAttribute('href', /^\/precios\/pagar\?plan=particular&forma=mensual&cantidad=1/)
  })
}
