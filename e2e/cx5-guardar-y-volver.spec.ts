import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { aparece, contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { PORTAL, PORTAL_MATERIA as PM } from '../lib/textos'

/**
 * CX5 · «Guardá tu progreso con Google» vuelve a la portada del instituto. Sin IA (USD 0), sin ir a Google.
 * docs/tandas/tanda-cx-2026-12-21.md, «CX5».
 *
 *   A. El invitado con una práctica sembrada ve «Guardá tu progreso»; al apretar el botón, el pedido a `/api/auth/signin/google`
 *      (interceptado: no sale a Google) lleva `callbackUrl` = `/i/instituto-demo`.
 *   B. Después, en el MISMO contexto, entra con su cuenta y abre `/i/instituto-demo`: «Seguí con…» muestra la materia (CX1).
 *   C. 390 y 1280: sin desborde y axe sin serious ni critical. Rutas de IA: 0. Limpieza: 0 filas `stg-cx5-`.
 *
 *   E2E_BASE=http://localhost:3100 node scripts/qa/regresion-sin-ia.mjs --solo=cx5-guardar-y-volver
 *   (o E2E_BASE=http://localhost:3100 npx playwright test e2e/cx5-guardar-y-volver.spec.ts --workers=1)
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const SLUG = 'instituto-demo'
const SUFIJO = Date.now().toString(36)
const ALUMNA_ID = `stg-cx5-alumna-${SUFIJO}`
const INVITADA_NOMBRE = `stg-cx5-inv-${SUFIJO}`
const MATERIA_DEL_PORTAL = 'Didáctica de la Matemática'
const GRAVES = new Set(['serious', 'critical'])
const IA = /\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/

const pedidosDeIA: string[] = []
const sqlPromesa = sqlDeStaging().catch(() => undefined)
const contextos: BrowserContext[] = []
let sembrado = false
let materiaId = 0
let invitadaId = ''
let nombreDeLaMateria = ''
let contextoDeLaInvitada: { ctx: BrowserContext; page: Page } | undefined

async function contextoNuevo(browser: Browser, ancho = 390, alto = 844): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: alto }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(ctx)
  await sinPrimeraVez(ctx)
  const page = await ctx.newPage()
  page.on('request', (r) => {
    const ruta = new URL(r.url()).pathname
    if (IA.test(ruta)) pedidosDeIA.push(`${r.method()} ${ruta}`)
  })
  await page.route(IA, (ruta) => ruta.abort('blockedbyclient'))
  return { ctx, page }
}

async function sinDesborde(p: Page, donde: string) {
  const { ancho, visible } = await p.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect(ancho, `${donde}: scrollWidth ${ancho} > clientWidth ${visible}`).toBeLessThanOrEqual(visible)
}

async function sinGravesDeAxe(p: Page, donde: string) {
  const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  expect(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), `${donde}: axe`).toEqual([])
}

async function limpiar() {
  const sql = await sqlPromesa
  if (!sql) return
  const log = (que: string) => (e: unknown) => console.log(`[cx5] limpieza de ${que}:`, String(e).slice(0, 160))
  const invitados = ((await sql`SELECT id FROM users WHERE name LIKE ${'stg-cx5-inv%'} AND is_guest = TRUE`.catch(() => [])) as { id: string }[]).map((f) => f.id)
  const personas = [ALUMNA_ID, ...invitados]
  await sql`DELETE FROM quiz_answers WHERE quiz_attempt_id IN (SELECT id FROM quiz_attempts WHERE user_id = ANY(${personas}))`.catch(log('respuestas'))
  await sql`DELETE FROM quiz_attempts WHERE user_id = ANY(${personas})`.catch(log('intentos'))
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ANY(${personas})`.catch(log('resultados'))
  await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${personas})`.catch(log('materias'))
  await sql`DELETE FROM users WHERE id = ANY(${personas})`.catch(log('usuarios'))
}

test.beforeAll(async () => {
  const sql = await sqlPromesa
  if (!sql) return
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${ALUMNA_ID}, ${`${ALUMNA_ID}@staging.invalid`}, ${`stg-cx5 Alumna ${SUFIJO}`}, NULL, true, NULL, NOW(), NOW())
  `
  sembrado = true
})

test.afterAll(async () => {
  try {
    await limpiar()
  } finally {
    for (const c of contextos) await c.close().catch(() => {})
  }
})

test('1 · A · el invitado con una práctica pide volver a la portada del instituto', async ({ browser }) => {
  test.setTimeout(180_000)
  const sesion = await contextoNuevo(browser)
  contextoDeLaInvitada = sesion
  const { page } = sesion
  const respuesta = await page.goto(`/i/${SLUG}`)
  expect(respuesta?.status(), 'la portada devolvió 404: falta MAESTRIA_PORTAL_INSTITUCION=1 o el seed del instituto').toBe(200)
  await esperarHidratacion(page)
  for (const boton of await page.getByRole('button', { name: /^Profesorado/ }).all()) {
    if ((await boton.getAttribute('aria-expanded')) !== 'true') await boton.click()
  }
  await page.getByRole('button', { name: new RegExp(`^${MATERIA_DEL_PORTAL}`) }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Tu nombre', { exact: true }).fill(INVITADA_NOMBRE)
  await dialogo.getByRole('button', { name: `Entrar a ${MATERIA_DEL_PORTAL}` }).click()
  await page.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
  materiaId = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
  expect(materiaId).toBeGreaterThan(0)

  const sql = (await sqlPromesa)!
  const [m] = (await sql`SELECT user_id, subject_name FROM teacher_programs WHERE id = ${materiaId}`) as { user_id: string; subject_name: string }[]
  invitadaId = m.user_id
  nombreDeLaMateria = m.subject_name
  const por = JSON.stringify([{ tema: 'Tema stg-cx5', correctas: 2, total: 3 }])
  await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${invitadaId}, ${materiaId}, 'practica', ${por}::jsonb, NOW() - interval '1 hour')`

  // Sin ir a Google: se intercepta el POST de next-auth y se anota el callbackUrl que pide.
  let callbackUrl: string | null = null
  await page.route('**/api/auth/signin/google*', async (ruta) => {
    if (ruta.request().method() === 'POST') callbackUrl = new URLSearchParams(ruta.request().postData() ?? '').get('callbackUrl')
    await ruta.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url: page.url() }) })
  })
  await page.goto(`/autodidacta/${materiaId}`)
  const aviso = contenido(page).locator('[data-guardar-progreso]')
  expect(await aparece(aviso, 60_000), '«Guardá tu progreso» se ve con una práctica').toBe(true)
  await expect(aviso.getByRole('heading', { name: PM.guardarTitulo })).toBeVisible()
  await esperarHidratacion(page)
  await sinDesborde(page, 'la materia del invitado a 390')
  await aviso.getByRole('button', { name: PM.guardarBoton }).click()
  await expect.poll(() => callbackUrl, { timeout: 30_000, message: 'el pedido a /api/auth/signin/google' }).not.toBeNull()
  expect(callbackUrl, 'vuelve a la portada, no a /aulas').toBe(`/i/${SLUG}`)
})

test('2 · B · con su cuenta, la portada muestra la materia en «Seguí con…»', async () => {
  test.skip(!contextoDeLaInvitada || !materiaId, 'depende del caso 1')
  test.setTimeout(180_000)
  const { page } = contextoDeLaInvitada!
  await page.unroute('**/api/auth/signin/google*')
  await entrarConId(page, ALUMNA_ID)
  const traspaso = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/student/guest/claim' && r.request().method() === 'POST', { timeout: 60_000 })
  await page.goto(`/i/${SLUG}`)
  expect((await traspaso).status(), 'el traspaso de la portada').toBe(200)
  const seguiCon = contenido(page).getByRole('heading', { name: PORTAL.portada.seguiCon })
  expect(await aparece(seguiCon, 30_000), '«Seguí con…» aparece después del refresco').toBe(true)
  await expect(contenido(page).getByRole('link', { name: new RegExp(nombreDeLaMateria.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).first()).toBeVisible()

  for (const [ancho, alto] of [[390, 844], [1280, 800]] as const) {
    await page.setViewportSize({ width: ancho, height: alto })
    await page.goto(`/i/${SLUG}`)
    await esperarHidratacion(page)
    await expect(contenido(page).getByRole('heading', { name: PORTAL.portada.seguiCon })).toBeVisible({ timeout: 30_000 })
    await sinDesborde(page, `la portada a ${ancho}`)
    await sinGravesDeAxe(page, `la portada a ${ancho}`)
  }
})

test('3 · ninguna ruta de IA se pidió', () => {
  expect(pedidosDeIA, 'rutas de IA pedidas').toEqual([])
})

test('4 · limpieza: 0 filas stg-cx5- después', async () => {
  test.skip(!sembrado, 'sin siembra')
  await limpiar()
  const sql = (await sqlPromesa)!
  const [u] = (await sql`SELECT COUNT(*)::int AS n FROM users WHERE id LIKE ${'stg-cx5-%'} OR name LIKE ${'stg-cx5%'}`) as { n: number }[]
  expect(u.n).toBe(0)
})
