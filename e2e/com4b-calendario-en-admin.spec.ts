import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { ADMIN_INSTITUCIONES } from '../lib/textos'
import { BASE } from './base'

/**
 * COM4b · El calendario del instituto en el admin (docs/tandas/tanda-com-2026-12-22-plan-com3-8.md, «COM4b»). Sin IA.
 *
 *   1. El admin ficticio (stg-admin-qa) abre un instituto de prueba SIN calendario: ve el aviso «Sin calendario…».
 *   2. Carga una mesa y un cuatrimestre ficticios, guarda, recarga con `goto` y los ve; la base los tiene en `instituciones.calendario`.
 *   3. Una fecha vacía (el campo de fecha no deja escribir 2027-02-30) muestra el error al lado del campo y no escribe.
 *   4. Quita los turnos, guarda, y el aviso de calendario vacío vuelve.
 *   5. A 1280 y a 390 px: sin desborde y axe sin serious ni critical. Pedidos a rutas de IA: 0.
 *
 * Necesita la 081 corrida en staging y :3000 con `npm run dev:staging` (ADMIN_EMAILS=stg-admin-qa@staging.invalid).
 * Usa un instituto propio `stg-com4b-…` (no toca el Instituto Demo, así no hay que «devolver» su calendario) y lo borra en el `afterAll`.
 *
 *   E2E_BASE=http://localhost:3000 npx playwright test e2e/com4b-calendario-en-admin.spec.ts --workers=1
 */
const ADMIN_ID = 'stg-admin-qa'
const SUFIJO = Date.now().toString(36)
const SLUG = `stg-com4b-${SUFIJO}`
const NOMBRE_INSTITUTO = `Instituto Prueba COM4b ${SUFIJO}`
const C = ADMIN_INSTITUCIONES.calendario
const GRAVES = new Set(['serious', 'critical'])

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let ctx: BrowserContext
let admin: Page
let institutoId = 0
const aIA: string[] = []

const seccion = () => contenido(admin).locator('[data-calendario-del-instituto]')

async function sinDesborde(donde: string) {
  const { ancho, visible } = await admin.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect(ancho, `${donde}: scrollWidth ${ancho} > clientWidth ${visible}`).toBeLessThanOrEqual(visible)
}

async function sinGraves(donde: string) {
  const { violations } = await new AxeBuilder({ page: admin }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  expect(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), `${donde}: axe`).toEqual([])
}

async function abrir() {
  await admin.goto(`/admin/instituciones/${institutoId}`)
  await expect(seccion()).toBeVisible({ timeout: 60_000 })
}

async function cargar(fila: number, v: { tipo?: string; nombre: string; desde: string; hasta: string }) {
  const li = seccion().locator('li[data-turno]').nth(fila)
  if (v.tipo) await li.getByLabel(C.tipo, { exact: true }).selectOption(v.tipo)
  await li.getByLabel(C.nombre, { exact: true }).fill(v.nombre)
  await li.getByLabel(C.desde, { exact: true }).fill(v.desde)
  await li.getByLabel(C.hasta, { exact: true }).fill(v.hasta)
}

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  const [inst] = (await sql`INSERT INTO instituciones (nombre, slug, creada_por) VALUES (${NOMBRE_INSTITUTO}, ${SLUG}, ${ADMIN_ID}) RETURNING id`) as { id: number }[]
  institutoId = Number(inst.id)
  ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 900 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(ctx)
  admin = await ctx.newPage()
  admin.on('request', (r) => {
    if (/\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/.test(new URL(r.url()).pathname)) aIA.push(r.url())
  })
  await entrarConId(admin, ADMIN_ID)
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await ctx?.close().catch(() => {})
  await sql`DELETE FROM instituciones WHERE id = ${institutoId}`.catch((e: unknown) => console.log('[com4b] limpieza:', String(e).slice(0, 160)))
  const restos = (await sql`SELECT COUNT(*)::int AS n FROM instituciones WHERE id = ${institutoId}`) as { n: number }[]
  expect(restos[0].n, 'el instituto de prueba después de limpiar').toBe(0)
  expect(aIA, 'pedidos a rutas de IA').toEqual([])
})

test('sin calendario avisa que los pases no se ofrecen', async () => {
  await abrir()
  await expect(seccion().getByText(C.vacio)).toBeVisible()
  await sinDesborde('vacío 1280')
  await sinGraves('vacío 1280')
})

test('carga una mesa y un cuatrimestre, guarda, recarga con goto y los ve', async () => {
  await abrir()
  await seccion().getByRole('button', { name: C.agregar }).click()
  await cargar(0, { nombre: 'Mesa de prueba', desde: '2027-02-08', hasta: '2027-03-12' })
  await seccion().getByRole('button', { name: C.agregar }).click()
  await cargar(1, { tipo: 'cuatrimestre', nombre: 'Cuatrimestre de prueba', desde: '2027-03-15', hasta: '2027-07-02' })
  await seccion().getByRole('button', { name: C.guardar }).click()
  await expect(seccion().getByText(C.guardado)).toBeVisible({ timeout: 30_000 })

  const sql = await sqlPromesa
  const [f] = (await sql`SELECT calendario FROM instituciones WHERE id = ${institutoId}`) as { calendario: { tipo: string; nombre: string }[] }[]
  expect(f.calendario.map((t) => `${t.tipo}:${t.nombre}`)).toEqual(['mesa:Mesa de prueba', 'cuatrimestre:Cuatrimestre de prueba'])

  await abrir()
  await expect(seccion().getByLabel(C.nombre, { exact: true }).first()).toHaveValue('Mesa de prueba')
  await expect(seccion().getByLabel(C.nombre, { exact: true }).nth(1)).toHaveValue('Cuatrimestre de prueba')
  await expect(seccion().getByText(C.vacio)).toHaveCount(0)
  await sinDesborde('con turnos 1280')
  await sinGraves('con turnos 1280')
})

test('una fecha vacía muestra el error al lado del campo y no escribe', async () => {
  await abrir()
  const desde = seccion().locator('li[data-turno]').first().getByLabel(C.desde, { exact: true })
  // El campo es type="date": no admite un día que no existe, así que se prueba con la fecha vaciada.
  await desde.fill('')
  await seccion().getByRole('button', { name: C.guardar }).click()
  await expect(seccion().getByText(C.errores.fecha)).toBeVisible()
  await expect(desde).toHaveAttribute('aria-invalid', 'true')
  const sql = await sqlPromesa
  const [f] = (await sql`SELECT calendario FROM instituciones WHERE id = ${institutoId}`) as { calendario: { desde: string }[] }[]
  expect(f.calendario[0].desde).toBe('2027-02-08')
})

test('a 390 px se ve entero y sin problemas de accesibilidad', async () => {
  await admin.setViewportSize({ width: 390, height: 844 })
  await abrir()
  await expect(seccion().locator('li[data-turno]')).toHaveCount(2)
  await sinDesborde('con turnos 390')
  await sinGraves('con turnos 390')
  await seccion().locator('li[data-turno]').first().getByLabel(C.desde, { exact: true }).fill('')
  await seccion().getByRole('button', { name: C.guardar }).click()
  await expect(seccion().getByText(C.errores.fecha)).toBeVisible()
  await sinDesborde('con error 390')
  await sinGraves('con error 390')
})

test('quita los turnos, guarda y vuelve el aviso de calendario vacío', async () => {
  await admin.setViewportSize({ width: 1280, height: 900 })
  await abrir()
  while ((await seccion().locator('li[data-turno]').count()) > 0) {
    await seccion().locator('li[data-turno]').first().getByRole('button', { name: /^Quitar/ }).click()
  }
  await seccion().getByRole('button', { name: C.guardar }).click()
  await expect(seccion().getByText(C.guardado)).toBeVisible({ timeout: 30_000 })
  await abrir()
  await expect(seccion().getByText(C.vacio)).toBeVisible()
})
