import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { aparece, contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { INSTITUCION } from '../lib/textos'
import { BASE } from './base'

/**
 * CW1 · El admin invita a las docentes del instituto del portal (docs/tandas/tanda-cw-2026-12-21.md, «CW1»). Sin IA.
 *
 *   1. El admin (stg-admin-qa), en la ficha del instituto: «Generar link», el link visible y «Vence el…».
 *   2. La docente sembrada abre el link, «Sumarme», y queda en `miembros_institucion` con rol `docente`.
 *   3. De vuelta en la ficha: la docente está en la lista y la invitación ya no figura como sin usar.
 *   4. Una segunda invitación se revoca con la confirmación y su link no suma a nadie (L46, C582: quien ya es docente lee «ya sos docente»).
 *   5. La docente (no admin) pidiendo la ruta del admin recibe 404.
 *   6. A 390 y 1280 px: sin desborde y axe sin serious ni critical. Pedidos a rutas de IA: 0.
 *
 * Exige :3100 con MAESTRIA_INSTITUCIONES=1 y ADMIN_EMAILS=stg-admin-qa@staging.invalid.
 * Datos «stg-cw1-…» (@staging.invalid); todo se borra en el `afterAll`.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cw1-docentes-del-instituto.spec.ts --workers=1
 */
const ADMIN_ID = 'stg-admin-qa'
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-cw1-docente-${SUFIJO}`
const DOCENTE_NOMBRE = `Docente Prueba CW1 ${SUFIJO}`
const SLUG = `stg-cw1-${SUFIJO}`
const NOMBRE_INSTITUTO = `Instituto Prueba CW1 ${SUFIJO}`
const T = INSTITUCION
const GRAVES = new Set(['serious', 'critical'])

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let ctxAdmin: BrowserContext
let ctxDocente: BrowserContext
let admin: Page
let docente: Page
let institutoId = 0
let link = ''
const aIA: string[] = []

const contexto = (browser: import('@playwright/test').Browser, ancho: number) =>
  browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 900 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })

function vigilarIA(p: Page) {
  p.on('request', (r) => {
    if (/\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/.test(new URL(r.url()).pathname)) aIA.push(r.url())
  })
}

async function sinDesborde(p: Page, donde: string) {
  const { ancho, visible } = await p.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect(ancho, `${donde}: scrollWidth ${ancho} > clientWidth ${visible}`).toBeLessThanOrEqual(visible)
}

async function sinGraves(p: Page, donde: string) {
  const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  expect(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), `${donde}: axe`).toEqual([])
}

const ficha = () => contenido(admin).locator('[data-docentes-del-instituto]')

/** Abre la ficha y espera la sección (con `goto`, nunca `reload`). */
async function abrirFicha() {
  await admin.goto(`/admin/instituciones/${institutoId}`)
  await expect(ficha()).toBeVisible({ timeout: 60_000 })
}

/** Genera un link y lo devuelve (lo lee del campo de solo lectura). */
async function generarLink(): Promise<string> {
  await ficha().getByRole('button', { name: new RegExp(`^${T.invitar.boton}$`) }).click()
  const campo = ficha().getByLabel(T.invitar.copiar, { exact: true })
  await expect(campo).toBeVisible({ timeout: 30_000 })
  return campo.inputValue()
}

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, ${DOCENTE_NOMBRE}, 'DOCENTE', true, 'curso', NOW(), NOW())`
  const [inst] = (await sql`INSERT INTO instituciones (nombre, slug, creada_por) VALUES (${NOMBRE_INSTITUTO}, ${SLUG}, ${ADMIN_ID}) RETURNING id`) as { id: number }[]
  institutoId = Number(inst.id)
  ctxAdmin = await contexto(browser, 1280)
  ctxDocente = await contexto(browser, 390)
  await sinPrimeraVez(ctxAdmin)
  await sinPrimeraVez(ctxDocente)
  admin = await ctxAdmin.newPage()
  docente = await ctxDocente.newPage()
  vigilarIA(admin)
  vigilarIA(docente)
  await entrarConId(admin, ADMIN_ID)
  await entrarConId(docente, DOCENTE_ID)
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  for (const c of [ctxAdmin, ctxDocente]) await c?.close().catch(() => {})
  const log = (que: string) => (e: unknown) => console.log(`[cw1] limpieza de ${que}:`, String(e).slice(0, 160))
  await sql`DELETE FROM invitaciones_institucion WHERE institucion_id = ${institutoId}`.catch(log('invitaciones'))
  await sql`DELETE FROM miembros_institucion WHERE institucion_id = ${institutoId} OR user_id = ${DOCENTE_ID}`.catch(log('membresías'))
  await sql`DELETE FROM instituciones WHERE id = ${institutoId} OR slug LIKE 'stg-cw1-%'`.catch(log('instituto'))
  await sql`DELETE FROM users WHERE id LIKE 'stg-cw1-%'`.catch(log('usuarios'))
  const restos = (await sql`SELECT (SELECT COUNT(*)::int FROM users WHERE id LIKE 'stg-cw1-%') + (SELECT COUNT(*)::int FROM instituciones WHERE slug LIKE 'stg-cw1-%') AS n`) as { n: number }[]
  expect(restos[0].n, 'filas stg-cw1- después de limpiar').toBe(0)
})

test('el admin genera el link: queda visible, con su vencimiento', async () => {
  await abrirFicha()
  link = await generarLink()
  expect(link).toMatch(/\/teacher\/institucion\/unirse\/[A-Za-z0-9_-]+$/)
  await expect(ficha().getByText(/^Vence el /)).toBeVisible()
  await sinDesborde(admin, 'ficha 1280')
  await sinGraves(admin, 'ficha 1280')
})

test('la docente abre el link, se suma y queda como docente', async () => {
  await docente.goto(new URL(link).pathname)
  await expect(contenido(docente).getByRole('heading', { level: 1, name: T.unirse.titulo(NOMBRE_INSTITUTO) })).toBeVisible({ timeout: 60_000 })
  await sinDesborde(docente, 'unirse 390')
  await sinGraves(docente, 'unirse 390')
  await contenido(docente).getByRole('button', { name: new RegExp(`^${T.unirse.boton}$`) }).click()
  await expect(contenido(docente).getByText(T.unirse.listo(NOMBRE_INSTITUTO))).toBeVisible({ timeout: 30_000 })
  const sql = await sqlPromesa
  const filas = (await sql`SELECT rol FROM miembros_institucion WHERE institucion_id = ${institutoId} AND user_id = ${DOCENTE_ID}`) as { rol: string }[]
  expect(filas.map((f) => f.rol)).toEqual(['docente'])
})

test('la ficha, recargada con goto: la docente figura y la invitación ya no está sin usar', async () => {
  await abrirFicha()
  await expect(ficha().getByText(DOCENTE_NOMBRE)).toBeVisible()
  await expect(ficha().locator('[data-invitacion]')).toHaveCount(0)
  await expect(ficha().getByText(T.gestion.pendientes.vacio)).toBeVisible()
  // Sin «Quitar» desde el admin (supuesto 12).
  await expect(ficha().getByRole('button', { name: /^Quitar/ })).toHaveCount(0)
})

test('una segunda invitación se revoca con la confirmación, y su link no suma', async () => {
  const segundo = await generarLink()
  expect(segundo).not.toBe(link)
  await abrirFicha()
  const fila = ficha().locator('[data-invitacion]')
  await expect(fila).toHaveCount(1)
  await fila.getByRole('button', { name: new RegExp(`^${T.gestion.pendientes.revocar}$`) }).click()
  const dialogo = admin.getByRole('alertdialog')
  await expect(dialogo).toBeVisible()
  await dialogo.getByRole('button', { name: new RegExp(`^${T.gestion.pendientes.revocarDialogo.si}$`) }).click()
  await expect(ficha().locator('[data-invitacion]')).toHaveCount(0, { timeout: 30_000 })
  await expect(ficha().getByText(T.gestion.pendientes.vacio)).toBeVisible()
  // La docente ya integra el instituto: el link revocado no suma a nadie y, como ya es docente, se lo dice (L46, C582).
  await docente.goto(new URL(segundo).pathname)
  await expect(contenido(docente).getByRole('heading', { name: T.unirse.listo(NOMBRE_INSTITUTO) })).toBeVisible({ timeout: 60_000 })
  expect(await aparece(contenido(docente).getByRole('button', { name: new RegExp(`^${T.unirse.boton}$`) }), 1500)).toBe(false)
})

test('quien no es admin recibe 404 en la ruta del admin', async () => {
  // Señal positiva primero: la docente está con sesión (la página de unirse la leyó).
  await expect(contenido(docente).getByRole('heading', { name: T.unirse.listo(NOMBRE_INSTITUTO) })).toBeVisible()
  const r = await docente.request.post(`/api/admin/instituciones/portal/${institutoId}/invitaciones`)
  expect(r.status()).toBe(404)
  const d = await docente.request.delete(`/api/admin/instituciones/portal/${institutoId}/invitaciones/1`)
  expect(d.status()).toBe(404)
})

test('a 390 px la ficha no desborda y axe no marca nada grave', async () => {
  await admin.setViewportSize({ width: 390, height: 900 })
  await abrirFicha()
  await sinDesborde(admin, 'ficha 390')
  await sinGraves(admin, 'ficha 390')
  await admin.setViewportSize({ width: 1280, height: 900 })
  await abrirFicha()
  await sinDesborde(admin, 'ficha 1280 final')
})

test('no se pidió ninguna ruta de IA', () => {
  expect(aIA).toEqual([])
})
