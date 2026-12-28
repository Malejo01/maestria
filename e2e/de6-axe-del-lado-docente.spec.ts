import AxeBuilder from '@axe-core/playwright'
import { mkdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page, type TestInfo } from '@playwright/test'
import { capturaCompleta, contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { hashDelToken, nuevoTokenDeInvitacion } from '../lib/instituciones'
import { CURSOS_INSTITUTO, INSTITUCION, SEGUIMIENTO_CURSO } from '../lib/textos'

/**
 * DE6 · axe del lado docente, en claro y oscuro, a 390 y a 1280 (docs/tandas/tanda-de-2026-12-22.md, C257). Mismo `medir` que db4.
 * Pantallas: la invitación de la docente (antes y después de «Sumarme»), «Cursos» con un link recién renovado, el seguimiento con
 * «Sugerir temas» abierto, la ficha de una alumna (sus temas) desde el seguimiento y la ficha del admin con una invitación generada
 * (y con el diálogo de revocar abierto).
 * Falla con `serious`/`critical` y con `page-has-heading-one`; los demás `moderate`/`minor` se anotan. A 390, sin desborde horizontal.
 * IA: USD 0. Toda ruta de IA se ataja con `page.route`: se afirma que ninguna llegó y que `ai_usage_log` queda igual.
 * Datos `stg-de6-…` / @staging.invalid, con un instituto propio; todo se borra en el `afterAll` y se comprueba que no queda nada.
 * Requiere la 077 y MAESTRIA_INSTITUCIONES=1, y ADMIN_EMAILS=stg-admin-qa@staging.invalid en el server.
 *
 *   E2E_BASE=http://localhost:3000 npx playwright test e2e/de6-axe-del-lado-docente.spec.ts --workers=1 --retries=0   (con `npm run dev:staging`)
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const ADMIN_ID = 'stg-admin-qa'
const SUFIJO = Date.now().toString(36)
const PREFIJO = 'stg-de6-'
const DOCENTE_ID = `${PREFIJO}docente-${SUFIJO}`
const NUEVA_ID = `${PREFIJO}nueva-${SUFIJO}`
const ALUMNA1_ID = `${PREFIJO}alumna1-${SUFIJO}`
const ALUMNA2_ID = `${PREFIJO}alumna2-${SUFIJO}`
const ALUMNA2_NOMBRE = `Alumna Prueba DE6 con un nombre larguísimo y un apellido sinseparaciones${'x'.repeat(24)} ${SUFIJO}`
const SLUG = `${PREFIJO}${SUFIJO}`
const NOMBRE_INSTITUTO = `Instituto Prueba DE6 ${SUFIJO}`
const CURSO = `E2E DE6 · Análisis I ${SUFIJO}`
const TOKEN = nuevoTokenDeInvitacion()
const DIR = carpetaDeCapturas('de6')
mkdirSync(DIR, { recursive: true })

const ANCHOS = [390, 1280]
const TEMAS = ['claro', 'oscuro'] as const
const ETIQUETAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']
const RUTAS_DE_IA = /\/api\/(generate-quiz|quiz\/grade|curriculum\/|autodidacta\/[^/]+\/(trabajo-practico)|i\/[^/]+\/pedir-materia)/
const C = CURSOS_INSTITUTO
const Q = SEGUIMIENTO_CURSO.sugerir
const T = INSTITUCION

const sqlPromesa = sqlDeStaging()
const sinSimular: string[] = []
let iaAntes = -1
let institucionId = 0
let cursoId = 0
let materia2 = 0
let ctxDocente: BrowserContext
let ctxNueva: BrowserContext
let ctxAdmin: BrowserContext
let ctxAlumna1: BrowserContext
let ctxAlumna2: BrowserContext
let docente: Page
let nueva: Page
let admin: Page

const vp = (ancho: number) => ({ width: ancho, height: ancho > 1000 ? 800 : 844 })
const filasDeIA = async () => Number((((await (await sqlPromesa)`SELECT COUNT(*)::int AS n FROM ai_usage_log`) as { n: number }[])[0].n))

async function contexto(browser: import('@playwright/test').Browser, ancho: number): Promise<BrowserContext> {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: vp(ancho), locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', reducedMotion: 'reduce' })
  await sinPrimeraVez(ctx)
  await ctx.route(RUTAS_DE_IA, (r) => {
    sinSimular.push(`${r.request().method()} ${new URL(r.request().url()).pathname}`)
    return r.abort('blockedbyclient')
  })
  return ctx
}

async function modo(page: Page, m: (typeof TEMAS)[number]) {
  await page.evaluate((x) => {
    try { localStorage.setItem('maestria-tema', x) } catch {}
    document.documentElement.setAttribute('data-theme', x)
  }, m)
  await page.waitForTimeout(300)
}

async function sinDesborde(p: Page, etiqueta: string) {
  const { ancho, visible } = await p.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect.soft(ancho, `${etiqueta}: scrollWidth ${ancho} > clientWidth ${visible} (desborde horizontal)`).toBeLessThanOrEqual(visible)
}

/** Mide la pantalla actual en claro y oscuro: serious, critical y la falta de h1 fallan; el resto se anota. A 390, también el desborde. */
async function medir(page: Page, pantalla: string, info: TestInfo) {
  const ancho = page.viewportSize()?.width ?? 0
  for (const tema of TEMAS) {
    await modo(page, tema)
    const etiqueta = `${pantalla} · ${tema} · ${ancho}`
    await capturaCompleta(page, `${DIR}/${pantalla.replace(/\W+/g, '-')}-${tema}-${ancho}.png`).catch(() => {})
    const { violations } = await new AxeBuilder({ page }).withTags(ETIQUETAS).exclude('nextjs-portal').analyze()
    const resumen = (v: (typeof violations)[number]) =>
      `${v.id} (${v.impact}) x${v.nodes.length}: ${v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} :: ${(n.any[0]?.message ?? n.failureSummary ?? '').slice(0, 110).replace(/\s+/g, ' ')}`).join(' | ')}`
    const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical' || v.id === 'page-has-heading-one')
    for (const v of violations) {
      console.log(`[axe ${v.impact}] ${etiqueta}: ${resumen(v)}`)
      if (!graves.includes(v)) info.annotations.push({ type: `axe-${v.impact}`, description: `${etiqueta}: ${resumen(v)}` })
    }
    info.annotations.push({ type: 'axe', description: `${etiqueta}: ${violations.length} violaciones, ${graves.length} graves` })
    expect.soft(graves.map(resumen), `${etiqueta}: serious/critical o sin h1`).toEqual([])
    if (ancho <= 400) await sinDesborde(page, etiqueta)
  }
}

/** Una alumna abre el link del curso y se suma; devuelve el id de su materia. */
async function sumarse(alumna: Page, ruta: string): Promise<number> {
  await alumna.goto(ruta)
  await alumna.getByRole('button', { name: C.sumarse.boton }).click()
  await alumna.waitForURL(/\/autodidacta\/\d+/, { timeout: 60_000 })
  const id = Number(new URL(alumna.url()).pathname.split('/').pop())
  const casilla = alumna.getByRole('checkbox', { name: C.consentimiento.casilla })
  await expect(casilla).toBeVisible({ timeout: 60_000 })
  await casilla.click()
  await expect(casilla).toBeChecked({ timeout: 30_000 })
  return id
}

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  iaAntes = await filasDeIA()
  const [inst] = (await sql`
    INSERT INTO instituciones (nombre, slug, descripcion, portal_activo, creada_por) VALUES (${NOMBRE_INSTITUTO}, ${SLUG}, '', TRUE, ${ADMIN_ID}) RETURNING id
  `) as { id: number }[]
  institucionId = Number(inst.id)
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at) VALUES
      (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, ${`Docente Prueba DE6 ${SUFIJO}`}, 'DOCENTE', true, 'curso', NOW(), NOW()),
      (${NUEVA_ID}, ${`${NUEVA_ID}@staging.invalid`}, ${`Docente Nueva DE6 ${SUFIJO}`}, NULL, false, NULL, NOW(), NOW()),
      (${ALUMNA1_ID}, ${`${ALUMNA1_ID}@staging.invalid`}, ${`Alumna Uno DE6 ${SUFIJO}`}, 'ALUMNO', true, NULL, NOW(), NOW()),
      (${ALUMNA2_ID}, ${`${ALUMNA2_ID}@staging.invalid`}, ${ALUMNA2_NOMBRE}, 'ALUMNO', true, NULL, NOW(), NOW())
  `
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${institucionId}, ${DOCENTE_ID}, 'docente')`
  const temario = [{ name: 'Unidad 1', topics: [{ name: 'Límites' }, { name: 'Derivadas' }] }, { name: 'Unidad 2', topics: [{ name: 'Integrales' }, { name: 'Series' }] }]
  await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, nivel, temario, estado, creado_por, institucion_id)
    VALUES (${`stgde6${SUFIJO}`.slice(0, 20)}, ${`Programa Prueba DE6 ${SUFIJO}`}, 'Carrera ficticia', 'Superior', ${JSON.stringify(temario)}::jsonb, 'publicado', ${DOCENTE_ID}, ${institucionId})
  `
  await sql`INSERT INTO invitaciones_institucion (institucion_id, token_hash, vence_el) VALUES (${institucionId}, ${hashDelToken(TOKEN)}, NOW() + INTERVAL '7 days')`

  ctxDocente = await contexto(browser, 1280)
  ctxNueva = await contexto(browser, 390)
  ctxAdmin = await contexto(browser, 1280)
  ctxAlumna1 = await contexto(browser, 390)
  ctxAlumna2 = await contexto(browser, 390)
  docente = await ctxDocente.newPage()
  nueva = await ctxNueva.newPage()
  admin = await ctxAdmin.newPage()
  await entrarConId(docente, DOCENTE_ID)
  await entrarConId(nueva, NUEVA_ID)
  await entrarConId(admin, ADMIN_ID)
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  for (const c of [ctxDocente, ctxNueva, ctxAdmin, ctxAlumna1, ctxAlumna2]) await c?.close().catch(() => {})
  const log = (que: string) => (e: unknown) => console.log(`[de6] limpieza de ${que}:`, String(e).slice(0, 160))
  const alumnas = [ALUMNA1_ID, ALUMNA2_ID]
  await sql`UPDATE teacher_programs SET curso_id = NULL WHERE curso_id IN (SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} OR institucion_id = ${institucionId})`.catch(log('materias del curso'))
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ANY(${alumnas})`.catch(log('resultados'))
  await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${alumnas})`.catch(log('materias'))
  await sql`DELETE FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} OR institucion_id = ${institucionId}`.catch(log('cursos'))
  await sql`DELETE FROM invitaciones_institucion WHERE institucion_id = ${institucionId}`.catch(log('invitaciones'))
  await sql`DELETE FROM miembros_institucion WHERE institucion_id = ${institucionId} OR user_id LIKE ${`${PREFIJO}%`}`.catch(log('membresías'))
  await sql`DELETE FROM programas_compartidos WHERE institucion_id = ${institucionId}`.catch(log('programa'))
  await sql`DELETE FROM instituciones WHERE id = ${institucionId} OR slug LIKE ${`${PREFIJO}%`}`.catch(log('instituto'))
  await sql`DELETE FROM users WHERE id LIKE ${`${PREFIJO}%`}`.catch(log('usuarios'))
  const [u] = (await sql`SELECT COUNT(*)::int AS n FROM users WHERE id LIKE ${`${PREFIJO}%`}`) as { n: number }[]
  const [i] = (await sql`SELECT COUNT(*)::int AS n FROM instituciones WHERE slug LIKE ${`${PREFIJO}%`}`) as { n: number }[]
  console.log(`[de6] filas stg-de6- que quedan: usuarios ${u.n}, institutos ${i.n}`)
  expect(u.n + i.n, 'no queda ninguna fila stg-de6-').toBe(0)
})

test('DE6 · la invitación de la docente, antes y después de «Sumarme», a 390 y a 1280', async ({}, info) => {
  test.setTimeout(240_000)
  const ruta = `/teacher/institucion/unirse/${TOKEN}`
  const titulo = contenido(nueva).getByRole('heading', { name: T.unirse.titulo(NOMBRE_INSTITUTO), level: 1, exact: true })
  for (const ancho of ANCHOS) {
    await nueva.setViewportSize(vp(ancho))
    await nueva.goto(ruta)
    await expect(titulo).toBeVisible({ timeout: 60_000 })
    await medir(nueva, 'invitacion-antes', info)
  }
  await contenido(nueva).getByRole('button', { name: T.unirse.boton, exact: true }).click()
  await expect(contenido(nueva).locator('[data-aviso-union]')).toContainText(T.unirse.listo(NOMBRE_INSTITUTO), { timeout: 60_000 })
  // Sin recargar: el token ya está usado y la pantalla cambiaría.
  for (const ancho of [...ANCHOS].reverse()) {
    await nueva.setViewportSize(vp(ancho))
    await medir(nueva, 'invitacion-despues', info)
  }
})

test('DE6 · armar el curso: la docente lo crea y dos alumnas se suman y comparten', async () => {
  test.setTimeout(240_000)
  await docente.goto('/teacher/institucion/cursos')
  await expect(docente.getByRole('heading', { name: C.docente.titulo, level: 1 })).toBeVisible({ timeout: 60_000 })
  await contenido(docente).getByLabel(C.docente.crear.nombre, { exact: true }).fill(CURSO)
  const [prog] = (await (await sqlPromesa)`SELECT id FROM programas_compartidos WHERE institucion_id = ${institucionId}`) as { id: number }[]
  await docente.getByLabel(C.docente.crear.programa, { exact: true }).selectOption(String(prog.id))
  await docente.getByRole('button', { name: C.docente.crear.boton }).click()
  const campo = docente.getByRole('textbox', { name: C.docente.link.etiqueta })
  await expect(campo).toBeVisible({ timeout: 60_000 })
  const link = new URL(await campo.inputValue())
  const [c] = (await (await sqlPromesa)`SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} AND nombre = ${CURSO}`) as { id: number }[]
  cursoId = Number(c.id)

  const a1 = await ctxAlumna1.newPage()
  const a2 = await ctxAlumna2.newPage()
  await entrarConId(a1, ALUMNA1_ID)
  await entrarConId(a2, ALUMNA2_ID)
  await sumarse(a1, link.pathname)
  materia2 = await sumarse(a2, link.pathname)
  // Una práctica con resultados por tema: sin ella la fila no ofrece «Ver temas».
  const por = JSON.stringify([{ tema: 'Límites', correctas: 3, total: 3 }, { tema: 'Derivadas', correctas: 0, total: 3 }])
  await (await sqlPromesa)`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${ALUMNA2_ID}, ${materia2}, 'practica', ${por}::jsonb, NOW() - INTERVAL '1 day')`
})

for (const ancho of ANCHOS) {
  test(`DE6 · cursos con un link recién renovado a ${ancho}`, async ({}, info) => {
    test.setTimeout(240_000)
    await docente.setViewportSize(vp(ancho))
    await docente.goto('/teacher/institucion/cursos')
    await expect(docente.getByRole('heading', { name: C.docente.titulo, level: 1 })).toBeVisible({ timeout: 60_000 })
    await docente.getByRole('button', { name: C.docente.link.nuevo, exact: true }).first().click()
    // L28 (C453): con el link vigente, «Nuevo link» pide confirmación.
    await docente.getByRole('button', { name: C.docente.link.confirmar.si }).click()
    await expect(docente.getByRole('textbox', { name: C.docente.link.etiqueta })).toBeVisible({ timeout: 60_000 })
    await medir(docente, 'cursos-link-renovado', info)
  })

  test(`DE6 · seguimiento con «Sugerir temas» abierto y la ficha de una alumna a ${ancho}`, async ({}, info) => {
    test.setTimeout(240_000)
    await docente.setViewportSize(vp(ancho))
    await docente.goto(`/teacher/institucion/seguimiento?curso=${cursoId}`)
    const vista = contenido(docente).locator('[data-seguimiento-del-curso]')
    await expect(vista).toBeVisible({ timeout: 60_000 })
    await expect(vista.locator('[data-comparten]')).toHaveText(SEGUIMIENTO_CURSO.comparten(2))
    const sugerir = contenido(docente).locator('[data-sugerir-al-curso]')
    await expect(sugerir).toBeVisible()
    await expect(docente.getByRole('heading', { name: Q.titulo })).toBeVisible()
    if ((await sugerir.locator('details').getAttribute('open')) === null) await sugerir.locator('summary').click()
    await expect(docente.getByText(Q.privacidad)).toBeVisible()
    await medir(docente, 'seguimiento-sugerir-abierto', info)

    // La ficha de la alumna del nombre largo: sus temas, con la fila a la vista.
    // «Sugerir temas» ya se midió abierto: se cierra para que axe no cuente sus casillas
    // fuera de pantalla como «tapadas» (a 1280, con la ficha abierta quedan arriba del
    // viewport; a la vista miden 24 px y nada las tapa — diagnóstico de DE6, 22/12).
    await sugerir.locator('summary').click()
    await expect(docente.getByText(Q.privacidad)).toBeHidden()
    const fila = vista.locator(`[data-alumno="${materia2}"]:visible`)
    await expect(fila.getByText(ALUMNA2_NOMBRE).first()).toBeVisible()
    await fila.getByRole('button', { name: SEGUIMIENTO_CURSO.verTemas }).click()
    await medir(docente, 'seguimiento-ficha-alumna', info)
  })
}

for (const ancho of ANCHOS) {
  test(`DE6 · la ficha del admin con una invitación generada a ${ancho}`, async ({}, info) => {
    test.setTimeout(240_000)
    await admin.setViewportSize(vp(ancho))
    await admin.goto(`/admin/instituciones/${institucionId}`)
    const ficha = contenido(admin).locator('[data-docentes-del-instituto]')
    await expect(ficha).toBeVisible({ timeout: 60_000 })
    if ((await ficha.locator('[data-invitacion]').count()) === 0) {
      await ficha.getByRole('button', { name: new RegExp(`^${T.invitar.boton}$`) }).click()
      await expect(ficha.getByLabel(T.invitar.copiar, { exact: true })).toBeVisible({ timeout: 30_000 })
    }
    await medir(admin, 'admin-ficha-con-invitacion', info)

    // El diálogo de revocar a la vista (se cierra sin revocar).
    await admin.goto(`/admin/instituciones/${institucionId}`)
    await expect(ficha).toBeVisible({ timeout: 60_000 })
    await ficha.locator('[data-invitacion]').first().getByRole('button', { name: new RegExp(`^${T.gestion.pendientes.revocar}$`) }).click()
    await expect(admin.getByRole('alertdialog')).toBeVisible()
    await medir(admin, 'admin-ficha-revocar-dialogo', info)
    await admin.getByRole('alertdialog').getByRole('button', { name: new RegExp(`^${T.gestion.pendientes.revocarDialogo.no}$`) }).click()
  })
}

test('DE6 · la IA quedó en cero', async () => {
  expect(sinSimular, 'una ruta de IA recibió un pedido').toEqual([])
  expect(await filasDeIA(), 'ai_usage_log cambió').toBe(iaAntes)
})
