import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { aparece, contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'
import { hashDelToken, nuevoTokenDeInvitacion } from '../lib/instituciones'
import { CURSOS_INSTITUTO, INSTITUCION } from '../lib/textos'

/**
 * CW2 · La invitación sirve a una docente que todavía no eligió rol (docs/tandas/tanda-cw-2026-12-21.md). Sin IA.
 *
 *   1. Una cuenta con role = NULL abre el link: ve «Te invitaron a…» y «Sumarme»; al sumarse llega a «Cursos del instituto».
 *      En la base: role = 'DOCENTE', is_onboarded = TRUE, la fila de miembros_institucion y la invitación usada.
 *   2. Una cuenta ALUMNO con el link: el proxy la manda a «/», y su invitación sigue sin usar.
 *   +  390 y 1280, axe sin serious ni critical. Ninguna ruta de IA se pide.
 *
 * Datos «stg-cw2-…» / @staging.invalid; todo se borra en el `afterAll` y se comprueba que no queda ninguna fila.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cw2-invitacion-docente-nueva.spec.ts --workers=1
 */
const SUFIJO = Date.now().toString(36)
const PREFIJO = `stg-cw2-`
const SLUG = `${PREFIJO}${SUFIJO}`
const NOMBRE_INSTITUTO = `Instituto Prueba CW2 ${SUFIJO}`
const NUEVA_ID = `${PREFIJO}nueva-${SUFIJO}`
const ALUMNO_ID = `${PREFIJO}alumno-${SUFIJO}`
const TOKEN_NUEVA = nuevoTokenDeInvitacion()
const TOKEN_ALUMNO = nuevoTokenDeInvitacion()
const GRAVES = new Set(['serious', 'critical'])
const RUTAS_DE_IA = /\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
const pedidosDeIA: string[] = []
let institucionId = 0
let ctxNueva: BrowserContext
let ctxAlumno: BrowserContext
let nueva: Page
let alumno: Page

async function contexto(browser: import('@playwright/test').Browser): Promise<BrowserContext> {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 800 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(ctx)
  return ctx
}

function vigilarIA(page: Page) {
  page.on('request', (r) => {
    if (RUTAS_DE_IA.test(new URL(r.url()).pathname)) pedidosDeIA.push(r.url())
  })
}

async function sinGraves(page: Page, pantalla: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  expect(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), `${pantalla}: axe`).toEqual([])
}

async function sinDesborde(page: Page, pantalla: string) {
  const { ancho, visible } = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: window.innerWidth }))
  expect(ancho, `${pantalla}: scrollWidth ${ancho} > innerWidth ${visible}`).toBeLessThanOrEqual(visible)
}

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  const [inst] = (await sql`
    INSERT INTO instituciones (nombre, slug, descripcion, portal_activo) VALUES (${NOMBRE_INSTITUTO}, ${SLUG}, '', FALSE) RETURNING id
  `) as { id: number }[]
  institucionId = Number(inst.id)
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at) VALUES
      (${NUEVA_ID}, ${`${NUEVA_ID}@staging.invalid`}, ${`Docente Nueva CW2 ${SUFIJO}`}, NULL, false, NOW(), NOW()),
      (${ALUMNO_ID}, ${`${ALUMNO_ID}@staging.invalid`}, ${`Alumna Prueba CW2 ${SUFIJO}`}, 'ALUMNO', true, NOW(), NOW())
  `
  await sql`
    INSERT INTO invitaciones_institucion (institucion_id, token_hash, vence_el) VALUES
      (${institucionId}, ${hashDelToken(TOKEN_NUEVA)}, NOW() + INTERVAL '7 days'),
      (${institucionId}, ${hashDelToken(TOKEN_ALUMNO)}, NOW() + INTERVAL '7 days')
  `
  ctxNueva = await contexto(browser)
  ctxAlumno = await contexto(browser)
  nueva = await ctxNueva.newPage()
  alumno = await ctxAlumno.newPage()
  vigilarIA(nueva)
  vigilarIA(alumno)
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  for (const c of [ctxNueva, ctxAlumno]) await c?.close().catch(() => {})
  const log = (que: string) => (e: unknown) => console.log(`[cw2] limpieza de ${que}:`, String(e).slice(0, 160))
  await sql`DELETE FROM invitaciones_institucion WHERE institucion_id = ${institucionId}`.catch(log('invitaciones'))
  await sql`DELETE FROM miembros_institucion WHERE institucion_id = ${institucionId} OR user_id LIKE ${`${PREFIJO}%`}`.catch(log('membresías'))
  await sql`DELETE FROM instituciones WHERE id = ${institucionId}`.catch(log('instituto'))
  await sql`DELETE FROM users WHERE id LIKE ${`${PREFIJO}%`}`.catch(log('cuentas'))
  const [u] = (await sql`SELECT COUNT(*)::int AS n FROM users WHERE id LIKE ${`${PREFIJO}%`}`) as { n: number }[]
  const [i] = (await sql`SELECT COUNT(*)::int AS n FROM instituciones WHERE slug LIKE ${`${PREFIJO}%`}`) as { n: number }[]
  expect(u.n + i.n, 'no queda ninguna fila stg-cw2-').toBe(0)
})

test('1 · la cuenta sin rol abre el link, se suma y llega a «Cursos del instituto»', async () => {
  test.setTimeout(180_000)
  const sql = await sqlPromesa
  await entrarConId(nueva, NUEVA_ID)
  const link = `/teacher/institucion/unirse/${TOKEN_NUEVA}`

  // 390 y 1280, antes de sumarse.
  await nueva.setViewportSize({ width: 390, height: 844 })
  await nueva.goto(link)
  await expect(contenido(nueva).getByRole('heading', { name: INSTITUCION.unirse.titulo(NOMBRE_INSTITUTO), level: 1, exact: true })).toBeVisible({ timeout: 60_000 })
  await expect(contenido(nueva).getByRole('button', { name: INSTITUCION.unirse.boton, exact: true })).toBeVisible()
  await sinDesborde(nueva, 'invitación a 390')
  await sinGraves(nueva, 'invitación a 390')

  await nueva.setViewportSize({ width: 1280, height: 800 })
  await nueva.goto(link)
  await expect(contenido(nueva).getByRole('heading', { name: INSTITUCION.unirse.titulo(NOMBRE_INSTITUTO), level: 1, exact: true })).toBeVisible({ timeout: 60_000 })
  await sinGraves(nueva, 'invitación a 1280')

  // Mirarla no gasta el token ni cambia el rol.
  const [antes] = (await sql`SELECT role, is_onboarded FROM users WHERE id = ${NUEVA_ID}`) as { role: string | null; is_onboarded: boolean }[]
  expect(antes.role).toBeNull()

  await contenido(nueva).getByRole('button', { name: INSTITUCION.unirse.boton, exact: true }).click()
  const aviso = contenido(nueva).locator('[data-aviso-union]')
  await expect(aviso).toContainText(INSTITUCION.unirse.listo(NOMBRE_INSTITUTO), { timeout: 60_000 })
  const cursos = aviso.getByRole('link', { name: CURSOS_INSTITUTO.docente.enCuenta.titulo, exact: true })
  expect(await aparece(cursos, 10_000), 'con cursos disponibles, el enlace principal es «Cursos del instituto»').toBe(true)
  await expect(aviso.getByRole('link', { name: INSTITUCION.unirse.irAlPanel, exact: true })).toBeVisible()
  await sinGraves(nueva, 'invitación aceptada a 1280')

  // En la base, todo en la misma aceptación.
  const [despues] = (await sql`SELECT role, is_onboarded FROM users WHERE id = ${NUEVA_ID}`) as { role: string | null; is_onboarded: boolean }[]
  expect(despues.role).toBe('DOCENTE')
  expect(despues.is_onboarded).toBe(true)
  const miembros = (await sql`SELECT rol FROM miembros_institucion WHERE institucion_id = ${institucionId} AND user_id = ${NUEVA_ID}`) as { rol: string }[]
  expect(miembros.map((f) => f.rol)).toEqual(['docente'])
  const [inv] = (await sql`SELECT usada_por, usada_el FROM invitaciones_institucion WHERE token_hash = ${hashDelToken(TOKEN_NUEVA)}`) as { usada_por: string | null; usada_el: string | null }[]
  expect(inv.usada_por).toBe(NUEVA_ID)
  expect(inv.usada_el).not.toBeNull()

  await cursos.click()
  await nueva.waitForURL(/\/teacher\/institucion\/cursos/, { timeout: 60_000 })
  await expect(contenido(nueva).getByRole('heading', { name: CURSOS_INSTITUTO.docente.titulo, level: 1, exact: true })).toBeVisible({ timeout: 60_000 })
  await sinGraves(nueva, 'cursos del instituto a 1280')
  await nueva.setViewportSize({ width: 390, height: 844 })
  await nueva.goto('/teacher/institucion/cursos')
  await expect(contenido(nueva).getByRole('heading', { name: CURSOS_INSTITUTO.docente.titulo, level: 1, exact: true })).toBeVisible({ timeout: 60_000 })
  await sinDesborde(nueva, 'cursos del instituto a 390')
  await sinGraves(nueva, 'cursos del instituto a 390')
})

test('2 · la cuenta de alumno ve qué pasa en la invitación (CX2), sin sumarse, y la invitación sigue sin usar', async () => {
  test.setTimeout(120_000)
  const sql = await sqlPromesa
  await entrarConId(alumno, ALUMNO_ID)
  const link = `/teacher/institucion/unirse/${TOKEN_ALUMNO}`
  await alumno.goto(link)
  // CX2: el proxy deja pasar el GET de esta ruta; la alumna lee el título y cómo seguir, sin botón de sumarse y sin redirección.
  await expect(contenido(alumno).getByRole('heading', { name: INSTITUCION.unirse.titulo(NOMBRE_INSTITUTO), level: 1, exact: true })).toBeVisible({ timeout: 60_000 })
  await expect(contenido(alumno).getByText(INSTITUCION.unirse.comoAlumno('Cambiar mi cuenta a docente'), { exact: true })).toBeVisible()
  await expect(contenido(alumno).getByRole('button', { name: INSTITUCION.unirse.boton, exact: true })).toHaveCount(0)
  expect(new URL(alumno.url()).pathname, 'no hay redirección').toBe(link)

  // La API tampoco: 403 (el proxy la corta antes del handler), sin gastar el token ni cambiar el rol.
  const res = await alumno.request.post('/api/teacher/institucion/unirse', { data: { token: TOKEN_ALUMNO } })
  expect(res.status()).toBe(403)
  const [inv] = (await sql`SELECT usada_el, usada_por FROM invitaciones_institucion WHERE token_hash = ${hashDelToken(TOKEN_ALUMNO)}`) as { usada_el: string | null; usada_por: string | null }[]
  expect(inv.usada_el, 'la invitación sigue sin usar').toBeNull()
  expect(inv.usada_por).toBeNull()
  const [u] = (await sql`SELECT role FROM users WHERE id = ${ALUMNO_ID}`) as { role: string | null }[]
  expect(u.role).toBe('ALUMNO')
  const miembros = (await sql`SELECT 1 FROM miembros_institucion WHERE user_id = ${ALUMNO_ID}`) as unknown[]
  expect(miembros).toHaveLength(0)
})

test('3 · ninguna ruta de IA se pidió', () => {
  expect(pedidosDeIA).toEqual([])
})
