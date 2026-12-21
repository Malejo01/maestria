import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'
import { hashDelToken, nuevoTokenDeInvitacion } from '../lib/instituciones'
import { CUENTA, INSTITUCION } from '../lib/textos'

/**
 * CX2 · La cuenta de alumno que abre una invitación de docente ve qué pasa y cómo seguir (docs/tandas/tanda-cx-2026-12-21.md). Sin IA.
 *
 *   La alumna abre el link: ve el título con el nombre del instituto y la línea de «Cambiar mi cuenta a docente», sin «Sumarme».
 *   La invitación sigue sin usar y el rol sigue en ALUMNO. Un POST a la API de aceptar da 403.
 *   390 y 1280, claro y oscuro: sin desborde y axe sin serious ni critical. Ninguna ruta de IA se pide.
 *
 * Datos «stg-cx2-…» / @staging.invalid; se borran en el `afterAll` y se comprueba que no queda ninguna fila.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cx2-invitacion-con-cuenta-de-alumno.spec.ts --workers=1
 */
const SUFIJO = Date.now().toString(36)
const PREFIJO = 'stg-cx2-'
const NOMBRE_INSTITUTO = `Instituto Prueba CX2 ${SUFIJO}`
const ALUMNO_ID = `${PREFIJO}alumno-${SUFIJO}`
const TOKEN = nuevoTokenDeInvitacion()
const GRAVES = new Set(['serious', 'critical'])
const RUTAS_DE_IA = /\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
const pedidosDeIA: string[] = []
let institucionId = 0
let ctx: BrowserContext
let alumna: Page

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
    INSERT INTO instituciones (nombre, slug, descripcion, portal_activo) VALUES (${NOMBRE_INSTITUTO}, ${`${PREFIJO}${SUFIJO}`}, '', FALSE) RETURNING id
  `) as { id: number }[]
  institucionId = Number(inst.id)
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ALUMNO_ID}, ${`${ALUMNO_ID}@staging.invalid`}, ${`Alumna Prueba CX2 ${SUFIJO}`}, 'ALUMNO', true, NOW(), NOW())
  `
  await sql`INSERT INTO invitaciones_institucion (institucion_id, token_hash, vence_el) VALUES (${institucionId}, ${hashDelToken(TOKEN)}, NOW() + INTERVAL '7 days')`
  ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 800 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(ctx)
  alumna = await ctx.newPage()
  alumna.on('request', (r) => {
    if (RUTAS_DE_IA.test(new URL(r.url()).pathname)) pedidosDeIA.push(r.url())
  })
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await ctx?.close().catch(() => {})
  const log = (que: string) => (e: unknown) => console.log(`[cx2] limpieza de ${que}:`, String(e).slice(0, 160))
  await sql`DELETE FROM invitaciones_institucion WHERE institucion_id = ${institucionId}`.catch(log('invitaciones'))
  await sql`DELETE FROM miembros_institucion WHERE institucion_id = ${institucionId} OR user_id LIKE ${`${PREFIJO}%`}`.catch(log('membresías'))
  await sql`DELETE FROM instituciones WHERE id = ${institucionId}`.catch(log('instituto'))
  await sql`DELETE FROM users WHERE id LIKE ${`${PREFIJO}%`}`.catch(log('cuentas'))
  const [u] = (await sql`SELECT COUNT(*)::int AS n FROM users WHERE id LIKE ${`${PREFIJO}%`}`) as { n: number }[]
  const [i] = (await sql`SELECT COUNT(*)::int AS n FROM instituciones WHERE slug LIKE ${`${PREFIJO}%`}`) as { n: number }[]
  expect(u.n + i.n, 'no queda ninguna fila stg-cx2-').toBe(0)
})

test('1 · la alumna ve qué pasa y cómo seguir, sin gastar la invitación ni cambiar su rol', async () => {
  test.setTimeout(180_000)
  const sql = await sqlPromesa
  await entrarConId(alumna, ALUMNO_ID)
  const link = `/teacher/institucion/unirse/${TOKEN}`

  for (const modo of ['claro', 'oscuro'] as const) {
    for (const ancho of [390, 1280]) {
      await alumna.setViewportSize({ width: ancho, height: 800 })
      await alumna.goto(link) // goto y no reload
      await alumna.evaluate((m) => {
        if (m === 'oscuro') document.documentElement.dataset.theme = 'oscuro'
        else delete document.documentElement.dataset.theme
      }, modo)
      const pantalla = `invitación a ${ancho} en ${modo}`
      await expect(contenido(alumna).getByRole('heading', { name: INSTITUCION.unirse.titulo(NOMBRE_INSTITUTO), level: 1, exact: true })).toBeVisible({ timeout: 60_000 })
      await expect(contenido(alumna).getByText(INSTITUCION.unirse.comoAlumno(CUENTA.cambiar.aDocente.item), { exact: true })).toBeVisible()
      await expect(contenido(alumna).getByRole('button', { name: INSTITUCION.unirse.boton, exact: true })).toHaveCount(0)
      expect(new URL(alumna.url()).pathname, 'se queda en la invitación').toBe(link)
      await sinDesborde(alumna, pantalla)
      await sinGraves(alumna, pantalla)
    }
  }

  // La API de aceptar sigue en 403 con cuenta de alumno.
  const status = await alumna.evaluate(async (token) => {
    const r = await fetch('/api/teacher/institucion/unirse', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) })
    return r.status
  }, TOKEN)
  expect(status).toBe(403)

  const [inv] = (await sql`SELECT usada_el, usada_por FROM invitaciones_institucion WHERE token_hash = ${hashDelToken(TOKEN)}`) as { usada_el: string | null; usada_por: string | null }[]
  expect(inv.usada_el, 'la invitación sigue sin usar').toBeNull()
  expect(inv.usada_por).toBeNull()
  const [u] = (await sql`SELECT role FROM users WHERE id = ${ALUMNO_ID}`) as { role: string | null }[]
  expect(u.role).toBe('ALUMNO')
})

test('2 · ninguna ruta de IA se pidió', () => {
  expect(pedidosDeIA).toEqual([])
})
