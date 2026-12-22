import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { llegarA, tarjeta } from './portal-ayudas'
import { PASES_DEL_INSTITUTO, PAGAR } from '../lib/textos'

/**
 * COM4d · Los pases del instituto en la pantalla de la materia (docs/tandas/tanda-com-2026-12-22-plan-com3-8.md, «COM4d»). SIN IA.
 *
 * El servidor lo levanta el lead, con ESTAS variables (montos inventados: nunca los de Mauro) y nada más del pago:
 *
 *   MAESTRIA_PORTAL_INSTITUCION=1
 *   MAESTRIA_PILOTO_GRATIS_HASTA=2020-01-01        (una fecha pasada: el piloto ya terminó)
 *   MAESTRIA_PRECIO_PASE_MESA_MATERIA=4000
 *   MAESTRIA_PRECIO_PASE_MESA_TODAS=8000
 *   MAESTRIA_PRECIO_PASE_CUATRIMESTRAL=12000
 *   MAESTRIA_DESCUENTO_INSTITUTO_PCT=25
 *   (sin MERCADOPAGO_ACCESS_TOKEN; con DEV_LOGIN=1 y `next dev` contra staging, como siempre)
 *
 * En staging: la 081 corrida y el instituto demo sembrado (`scripts/seed-staging-instituto-demo.ts --env=staging`). El spec le carga
 * al Instituto Demo un calendario ficticio (mesa y cuatrimestre lejanos) y en el `afterAll` le devuelve el que tenía.
 *
 *   1. La cuenta `stg-com4d-1` abre «Probabilidad y Estadística» (Instituto Demo): tres pases con su fecha y el beneficio del 25 %; ni
 *      rastro del pase de siempre; la línea del efectivo. A 390 y a 1280, en claro y en oscuro: sin desborde y axe sin serious ni critical.
 *   2. «Todas mis materias de esta mesa» lleva al resumen: el nombre, la fecha, el total con el 25 % (6.000), la casilla de BO2 y, sin token,
 *      «Por ahora el pago es con el link de Mercado Pago». Nunca se abre Mercado Pago.
 *   3. Un invitado del portal (nombre «Invitada Prueba COM4d …») ve las ofertas y el botón de entrar, y ningún enlace a /precios/pagar.
 *   4. La IA en 0: ningún pedido a una ruta de IA y ninguna fila de `ai_usage_log` de las cuentas (se cuentan por user_id ANTES de borrar).
 *   5. Limpieza por id: las cuentas, sus materias y los usos; el calendario vuelve a como estaba.
 *
 * Además corren, sin cambios: bo2-menores-solos, br2-entrar-por-el-link y bv-portal.
 *
 *   E2E_BASE=http://localhost:3000 npx playwright test e2e/com4d-pases-del-instituto.spec.ts --workers=1 --retries=0
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const SLUG_INSTITUTO = 'instituto-demo'
const SLUG_PROGRAMA = 'demoprobab'
const MATERIA = 'Probabilidad y Estadística'
const ID_CUENTA = 'stg-com4d-1'
const SUFIJO = Date.now().toString(36)
const NOMBRE_INVITADA = `Invitada Prueba COM4d ${SUFIJO}`
const GRAVES = new Set(['serious', 'critical'])
const C = PASES_DEL_INSTITUTO.caja
const CALENDARIO_FICTICIO = [
  { tipo: 'mesa', nombre: 'Mesa de prueba COM4d', desde: '2031-02-08', hasta: '2031-03-12' },
  { tipo: 'cuatrimestre', nombre: 'Cuatrimestre de prueba COM4d', desde: '2031-03-15', hasta: '2031-07-02' },
]

let sql: Awaited<ReturnType<typeof sqlDeStaging>> | undefined
let contexto: BrowserContext
let page: Page
let materiaId = 0
let institutoId = 0
let calendarioOriginal: unknown = null
const idsDeInvitadas: string[] = []
const aIA: string[] = []
const aMercadoPago: string[] = []
let filasDeIA: number | null = null

const caja = (p: Page) => contenido(p).locator('[data-pases-del-instituto]')

async function sinDesborde(donde: string) {
  const { ancho, visible } = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect(ancho, `${donde}: scrollWidth ${ancho} > clientWidth ${visible}`).toBeLessThanOrEqual(visible)
}

async function sinGraves(donde: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  expect(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), `${donde}: axe`).toEqual([])
}

/** El modo oscuro es `data-theme="oscuro"` en <html> (lib/tema.ts). */
async function tema(modo: 'claro' | 'oscuro') {
  await page.evaluate((m) => (m === 'oscuro' ? document.documentElement.setAttribute('data-theme', 'oscuro') : document.documentElement.removeAttribute('data-theme')), modo)
}

async function limpiar() {
  if (!sql) return
  const ids = [ID_CUENTA, ...idsDeInvitadas]
  for (const id of ids) {
    await sql`DELETE FROM ai_usage_log WHERE user_id = ${id}`.catch(() => undefined)
    await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${id}`.catch(() => undefined)
    await sql`DELETE FROM autodidacta_usos WHERE user_id = ${id}`.catch(() => undefined)
    await sql`DELETE FROM pases_del_instituto WHERE user_id = ${id}`.catch(() => undefined)
    await sql`DELETE FROM teacher_programs WHERE user_id = ${id} AND personal = TRUE`.catch(() => undefined)
    await sql`DELETE FROM users WHERE id = ${id}`.catch(() => undefined)
  }
}

test.beforeAll(async ({ browser }) => {
  sql = await sqlDeStaging().catch(() => undefined)
  contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', reducedMotion: 'reduce' })
  page = await contexto.newPage()
  // Nada de IA ni de Mercado Pago: si algo llega, se anota y no sale.
  await page.route(/\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/, async (route) => {
    aIA.push(new URL(route.request().url()).pathname)
    await route.abort()
  })
  await page.route(/mercadopago\.com|mercadolibre\.com/, async (route) => {
    aMercadoPago.push(route.request().url())
    await route.abort()
  })
})

test.afterAll(async () => {
  try {
    if (sql) {
      // La IA se cuenta por user_id ANTES de borrar (la FK cae en cascada).
      if (filasDeIA === null) {
        const ids = [ID_CUENTA, ...idsDeInvitadas]
        const [r] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id = ANY(${ids})`.catch(() => [{ n: 0 }])) as { n: number }[]
        filasDeIA = r.n
      }
      if (institutoId) await sql`UPDATE instituciones SET calendario = ${JSON.stringify(calendarioOriginal ?? [])}::jsonb WHERE id = ${institutoId}`.catch((e: unknown) => console.log('[com4d] calendario:', String(e).slice(0, 120)))
      await limpiar()
    }
  } finally {
    await contexto?.close()
  }
})

test('1 · la cuenta abre la materia del instituto: tres pases con su fecha y el beneficio, sin el pase de siempre', async () => {
  test.skip(!sql, 'sin base de staging')
  test.setTimeout(120_000)
  const [inst] = (await sql!`SELECT id, calendario FROM instituciones WHERE slug = ${SLUG_INSTITUTO}`) as { id: number; calendario: unknown }[]
  expect(inst, 'falta el instituto demo: npx tsx scripts/seed-staging-instituto-demo.ts --env=staging').toBeTruthy()
  institutoId = Number(inst.id)
  calendarioOriginal = inst.calendario
  await sql!`UPDATE instituciones SET calendario = ${JSON.stringify(CALENDARIO_FICTICIO)}::jsonb WHERE id = ${institutoId}`

  await limpiar()
  await sinPrimeraVez(contexto)
  await sql!`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at) VALUES (${ID_CUENTA}, ${`${ID_CUENTA}@staging.invalid`}, 'Alumna Prueba COM4d', 'ALUMNO', true, NOW(), NOW())`
  await entrarConId(page, ID_CUENTA)
  const respuesta = await page.request.post(`/api/i/${SLUG_INSTITUTO}/materias`, { data: { programa: SLUG_PROGRAMA } })
  expect(respuesta.status(), 'el portal devolvió 404: falta MAESTRIA_PORTAL_INSTITUCION=1 o el seed del instituto').toBe(200)
  materiaId = ((await respuesta.json()) as { id: number }).id
  // Sin lo gratis (2 prácticas ya usadas) la caja se ve entera, como en el caso real de una alumna que quiere seguir.
  await sql!`INSERT INTO autodidacta_usos (user_id, program_id, tipo) VALUES (${ID_CUENTA}, ${materiaId}, 'practica'), (${ID_CUENTA}, ${materiaId}, 'practica')`

  for (const ancho of [390, 1280]) {
    await page.setViewportSize({ width: ancho, height: ancho === 390 ? 844 : 900 })
    await page.goto(`/autodidacta/${materiaId}`)
    await esperarHidratacion(page)
    await expect(caja(page)).toBeVisible({ timeout: 60_000 })
    for (const modo of ['claro', 'oscuro'] as const) {
      await tema(modo)
      const donde = `${ancho} · ${modo}`
      await expect(caja(page).getByText(PASES_DEL_INSTITUTO.nombres.mesa_materia, { exact: true })).toBeVisible()
      await expect(caja(page).getByText(PASES_DEL_INSTITUTO.nombres.mesa_todas, { exact: true })).toBeVisible()
      await expect(caja(page).getByText(PASES_DEL_INSTITUTO.nombres.cuatrimestral, { exact: true })).toBeVisible()
      await expect(caja(page).getByText(C.vale('12/3/2031'), { exact: true })).toHaveCount(2)
      await expect(caja(page).getByText(C.vale('2/7/2031'), { exact: true })).toHaveCount(1)
      await expect(caja(page).getByText(PAGAR.beneficioDelInstituto(25), { exact: true })).toHaveCount(3)
      await expect(caja(page).locator('s')).toHaveCount(3)
      await expect(caja(page).getByText(C.efectivo, { exact: true })).toBeVisible()
      // Ninguna caja del pase de siempre: ni su botón ni su texto.
      await expect(contenido(page).locator('[data-codigo-del-link]')).toHaveCount(0)
      await expect(contenido(page).getByRole('link', { name: /^Sacar el pase( \(|$)/ })).toHaveCount(0)
      await sinDesborde(donde)
      await sinGraves(donde)
    }
    await tema('claro')
  }
})

test('2 · «Todas mis materias de esta mesa» lleva al resumen con el 25 %, la casilla de BO2 y el camino sin token', async () => {
  test.skip(!materiaId, 'depende del caso 1')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/autodidacta/${materiaId}`)
  await esperarHidratacion(page)
  await caja(page).getByRole('link', { name: C.sacarAria(PASES_DEL_INSTITUTO.nombres.mesa_todas), exact: true }).click()
  await page.waitForURL(/\/precios\/pagar\?.*alcance=mesa_todas/, { timeout: 60_000 })
  const resumen = contenido(page).locator('[data-resumen-de-pago]')
  await expect(resumen).toBeVisible({ timeout: 60_000 })
  await expect(resumen.getByText(/Todas mis materias de esta mesa/)).toBeVisible()
  await expect(resumen.getByText(/hasta el 12\/3\/2031/)).toBeVisible()
  await expect(resumen.locator('[data-total]')).toHaveAttribute('data-total', '6000')
  await expect(resumen.locator('[data-beneficio-instituto]')).toContainText(PAGAR.beneficioDelInstituto(25))
  await expect(resumen.getByLabel(PAGAR.declaracionAdulto, { exact: true })).toBeVisible()
  await expect(resumen.getByText(PAGAR.sinCheckout, { exact: true })).toBeVisible()
  await sinDesborde('resumen 390')
  await sinGraves('resumen 390')
  expect(aMercadoPago, 'nunca se abre Mercado Pago').toEqual([])
})

test('3 · un invitado del portal ve las ofertas y el botón de entrar, sin enlace de pago', async ({ browser }) => {
  test.skip(!sql || !materiaId, 'depende del caso 1')
  test.setTimeout(120_000)
  const contextoInvitada = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', reducedMotion: 'reduce' })
  try {
    await sinPrimeraVez(contextoInvitada)
    const p = await contextoInvitada.newPage()
    await p.route(/\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/, async (route) => {
      aIA.push(new URL(route.request().url()).pathname)
      await route.abort()
    })
    await p.goto(`/i/${SLUG_INSTITUTO}`)
    await esperarHidratacion(p)
    await llegarA(p, MATERIA)
    await tarjeta(p, MATERIA).click()
    const dialogo = p.getByRole('dialog')
    await dialogo.getByLabel('Tu nombre', { exact: true }).fill(NOMBRE_INVITADA)
    await dialogo.getByRole('button', { name: `Entrar a ${MATERIA}` }).click()
    await p.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
    const guardada = (await sql!`SELECT id FROM users WHERE name = ${NOMBRE_INVITADA} AND is_guest = TRUE`) as { id: string }[]
    idsDeInvitadas.push(...guardada.map((g) => g.id))

    await expect(caja(p)).toBeVisible({ timeout: 60_000 })
    await expect(caja(p).getByText(PASES_DEL_INSTITUTO.nombres.mesa_todas, { exact: true })).toBeVisible()
    await expect(caja(p).getByText(C.invitado, { exact: true })).toBeVisible()
    await expect(caja(p).getByRole('button', { name: C.entrar, exact: true })).toBeVisible()
    await expect(contenido(p).locator('a[href*="/precios/pagar"]')).toHaveCount(0)
    const { ancho, visible } = await p.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
    expect(ancho, `invitada 390: scrollWidth ${ancho} > clientWidth ${visible}`).toBeLessThanOrEqual(visible)
    const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
    expect(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), 'invitada: axe').toEqual([])
  } finally {
    await contextoInvitada.close()
  }
})

test('4 · la IA quedó en 0: ningún pedido y ninguna fila de ai_usage_log (contadas por user_id antes de borrar)', async () => {
  test.skip(!sql || !materiaId, 'depende del caso 1')
  const ids = [ID_CUENTA, ...idsDeInvitadas]
  const [r] = (await sql!`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id = ANY(${ids})`) as { n: number }[]
  filasDeIA = r.n
  expect(filasDeIA).toBe(0)
  expect(aIA, 'pedidos a rutas de IA').toEqual([])
})

test('5 · limpieza por id: las cuentas y lo suyo se borran, y el calendario vuelve a como estaba', async () => {
  test.skip(!sql, 'sin base de staging')
  if (institutoId) await sql!`UPDATE instituciones SET calendario = ${JSON.stringify(calendarioOriginal ?? [])}::jsonb WHERE id = ${institutoId}`
  await limpiar()
  const ids = [ID_CUENTA, ...idsDeInvitadas]
  const [u] = (await sql!`SELECT COUNT(*)::int AS n FROM users WHERE id = ANY(${ids})`) as { n: number }[]
  const [p] = (await sql!`SELECT COUNT(*)::int AS n FROM teacher_programs WHERE user_id = ANY(${ids})`) as { n: number }[]
  const [s] = (await sql!`SELECT COUNT(*)::int AS n FROM autodidacta_usos WHERE user_id = ANY(${ids})`) as { n: number }[]
  expect([u.n, p.n, s.n]).toEqual([0, 0, 0])
  if (institutoId) {
    const [c] = (await sql!`SELECT calendario FROM instituciones WHERE id = ${institutoId}`) as { calendario: unknown }[]
    expect(c.calendario).toEqual(calendarioOriginal ?? [])
  }
})
