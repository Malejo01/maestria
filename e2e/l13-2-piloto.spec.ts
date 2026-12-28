import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { limpiarEqa, sembrarPrograma, TEMA_CENTRO, TEMA_DISPERSION } from './l11-datos'
import { CONSENTIMIENTO_CURSO_VERSION } from '../lib/cursos-institucion'
import { ARMAR_TAREA, CURSOS_INSTITUTO, INSTITUCION, SEGUIMIENTO_CURSO } from '../lib/textos'

/**
 * L13.2-c (C351) · El piloto de punta a punta (docs/tandas/tanda-l13-2-2026-12-27.md). Sin IA (USD 0).
 *
 * Todo por la interfaz salvo los resultados (y las otras cuatro alumnas, que se suman y comparten por SQL): el admin genera la
 * invitación, una cuenta sin rol se suma como docente, crea el curso, una alumna entra por su link y comparte, la docente mira el
 * seguimiento y arma con los temas del curso, y la alumna deja de compartir. Nadie tiene plan pago.
 *
 * Exige el server de staging con MAESTRIA_INSTITUCIONES=1, MAESTRIA_INSTITUCIONES_CURSOS=1, MAESTRIA_PORTAL_INSTITUCION=1,
 * MAESTRIA_BANCO_DEL_PROGRAMA=1, MAESTRIA_BANCO_EN_ARMAR=1 y ADMIN_EMAILS con stg-admin-qa@staging.invalid.
 *
 *   E2E_BASE=http://localhost:3000 npx playwright test e2e/l13-2-piloto.spec.ts --workers=1 --retries=0
 *
 * Datos `eqa-l132-`; se borran al principio y al final, y se comprueba que no queda ninguna fila.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const PREFIJOS = { guion: 'eqa-l132-', slug: 'eqal132' }
const SUFIJO = Date.now().toString(36)
const ADMIN_ID = 'stg-admin-qa'
const DOCENTE_ID = `${PREFIJOS.guion}doc-${SUFIJO}`
const DOCENTE_NOMBRE = `Docente Prueba EQA L132 ${SUFIJO}`
const ALUMNAS = [1, 2, 3, 4, 5].map((n) => ({ id: `${PREFIJOS.guion}al${n}-${SUFIJO}`, nombre: `Alumna Prueba EQA ${n} ${SUFIJO}` }))
const CURSO = `eqa- Curso piloto ${SUFIJO}`
const DIR = carpetaDeCapturas('l13-2')
const RUTAS_DE_IA = /\/api\/(generate-quiz|quiz\/grade|curriculum\/|autodidacta\/[^/]+\/trabajo-practico|i\/[^/]+\/pedir-materia)/

const C = CURSOS_INSTITUTO
const S = SEGUIMIENTO_CURSO
const T = INSTITUCION

/** El tema flojo de las cinco es TEMA_CENTRO; TEMA_DISPERSION va bien, así se distingue cuál viaja a Armar. */
const POR_TEMA = JSON.stringify([
  { tema: TEMA_CENTRO, correctas: 0, total: 3 },
  { tema: TEMA_DISPERSION, correctas: 3, total: 3 },
])

const sqlPromesa = sqlDeStaging()
const pedidosDeIA: string[] = []
const contextos: BrowserContext[] = []
let programa: Awaited<ReturnType<typeof sembrarPrograma>>
let admin: Page
let docente: Page
let alumna: Page
let invitacion = ''
let linkDelCurso = ''
let cursoId = 0
let materia1 = 0

async function limpiar() {
  const sql = await sqlPromesa
  const usuarios = `${PREFIJOS.guion}%`
  await sql`DELETE FROM invitaciones_institucion WHERE institucion_id IN (SELECT id FROM instituciones WHERE slug LIKE ${usuarios})`
  await sql`DELETE FROM miembros_institucion WHERE user_id LIKE ${usuarios} OR institucion_id IN (SELECT id FROM instituciones WHERE slug LIKE ${usuarios})`
  await sql`DELETE FROM autodidacta_resultados WHERE user_id LIKE ${usuarios}`
  // El puente a Armar registra la materia de la docente en el índice de materias.
  await sql`DELETE FROM subjects WHERE teacher_program_id IN (SELECT id FROM teacher_programs WHERE user_id LIKE ${usuarios})`
  await limpiarEqa(sql, PREFIJOS)
}

async function contexto(browser: import('@playwright/test').Browser, userId: string): Promise<Page> {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 800 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', reducedMotion: 'reduce' })
  contextos.push(ctx)
  await sinPrimeraVez(ctx)
  await ctx.route(RUTAS_DE_IA, (r) => {
    pedidosDeIA.push(`${r.request().method()} ${new URL(r.request().url()).pathname}`)
    return r.abort('blockedbyclient')
  })
  const page = await ctx.newPage()
  await entrarConId(page, userId)
  return page
}

/** A 390 y a 1280: sin desborde horizontal y sin violaciones serious ni critical de axe. Deja la página a 1280. */
async function medir(page: Page, pantalla: string) {
  for (const ancho of [390, 1280]) {
    await page.setViewportSize({ width: ancho, height: ancho > 1000 ? 800 : 844 })
    // Con tope: una animación finita en pausa (fuera de pantalla) no termina nunca y colgaba la medición.
    await page.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))), new Promise((r) => setTimeout(r, 3000))]))
    const medida = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
    expect(medida.ancho, `${pantalla} a ${ancho}: desborde horizontal`).toBeLessThanOrEqual(medida.visible)
    await page.screenshot({ path: `${DIR}/${pantalla}-${ancho}.png`, fullPage: true })
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
    expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.impact} · ${v.id}`), `${pantalla} a ${ancho}: axe`).toEqual([])
  }
}

async function seguimiento() {
  await docente.goto(`/teacher/institucion/seguimiento?curso=${cursoId}`)
  const vista = contenido(docente).locator('[data-seguimiento-del-curso]')
  await expect(vista).toBeVisible({ timeout: 60_000 })
  return vista
}

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  const [hayAdmin] = (await sql`SELECT COUNT(*)::int AS n FROM users WHERE id = ${ADMIN_ID}`) as { n: number }[]
  if (hayAdmin.n !== 1) throw new Error(`Falta la cuenta ${ADMIN_ID} en staging`)
  await limpiar()
  programa = await sembrarPrograma(sql, PREFIJOS, SUFIJO)
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, ${DOCENTE_NOMBRE}, NULL, FALSE, NOW(), NOW())
  `
  for (const a of ALUMNAS) {
    await sql`
      INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
      VALUES (${a.id}, ${`${a.id}@staging.invalid`}, ${a.nombre}, 'ALUMNO', TRUE, NOW(), NOW())
    `
  }
  admin = await contexto(browser, ADMIN_ID)
  docente = await contexto(browser, DOCENTE_ID)
  alumna = await contexto(browser, ALUMNAS[0].id)
})

test.afterAll(async () => {
  for (const c of contextos) await c.close().catch(() => {})
  await limpiar()
  const sql = await sqlPromesa
  const usuarios = `${PREFIJOS.guion}%`
  const [quedan] = (await sql`
    SELECT (SELECT COUNT(*) FROM users WHERE id LIKE ${usuarios})::int
         + (SELECT COUNT(*) FROM instituciones WHERE slug LIKE ${usuarios})::int
         + (SELECT COUNT(*) FROM programas_compartidos WHERE slug LIKE ${`${PREFIJOS.slug}%`} AND nombre LIKE 'eqa-%')::int
         + (SELECT COUNT(*) FROM teacher_programs WHERE user_id LIKE ${usuarios})::int
         + (SELECT COUNT(*) FROM miembros_institucion WHERE user_id LIKE ${usuarios})::int
         + (SELECT COUNT(*) FROM cursos_institucion WHERE nombre = ${CURSO})::int
         + (SELECT COUNT(*) FROM autodidacta_resultados WHERE user_id LIKE ${usuarios})::int AS n
  `) as { n: number }[]
  expect(Number(quedan.n), 'no queda ninguna fila eqa-l132-').toBe(0)
})

test('1 · el admin genera el link de invitación en la ficha del instituto', async () => {
  test.setTimeout(180_000)
  await admin.goto(`/admin/instituciones/${programa.institucionId}`)
  const ficha = contenido(admin).locator('[data-docentes-del-instituto]')
  await expect(ficha, 'la ficha pide ADMIN_EMAILS y MAESTRIA_INSTITUCIONES=1').toBeVisible({ timeout: 60_000 })
  await ficha.getByRole('button', { name: T.invitar.boton, exact: true }).click()
  const campo = ficha.getByLabel(T.invitar.copiar, { exact: true })
  await expect(campo).toBeVisible({ timeout: 60_000 })
  invitacion = new URL(await campo.inputValue()).pathname
  expect(invitacion).toMatch(/^\/teacher\/institucion\/unirse\/[^/]+$/)
})

test('2 · la cuenta sin rol abre el link, toca «Sumarme» y queda DOCENTE', async () => {
  test.setTimeout(180_000)
  const sql = await sqlPromesa
  await docente.goto(invitacion)
  const nombreDelInstituto = `eqa- Instituto ${SUFIJO}`
  await expect(contenido(docente).getByRole('heading', { name: T.unirse.titulo(nombreDelInstituto), level: 1, exact: true })).toBeVisible({ timeout: 60_000 })
  await medir(docente, '01-invitacion')
  await contenido(docente).getByRole('button', { name: T.unirse.boton, exact: true }).click()
  await expect(contenido(docente).locator('[data-aviso-union]')).toContainText(T.unirse.listo(nombreDelInstituto), { timeout: 60_000 })

  const [u] = (await sql`SELECT role, plan_vence_el FROM users WHERE id = ${DOCENTE_ID}`) as { role: string | null; plan_vence_el: string | null }[]
  expect(u.role).toBe('DOCENTE')
  expect(u.plan_vence_el, 'la docente no tiene plan pago').toBeNull()
  const miembros = (await sql`SELECT rol FROM miembros_institucion WHERE institucion_id = ${programa.institucionId} AND user_id = ${DOCENTE_ID}`) as { rol: string }[]
  expect(miembros.map((m) => m.rol)).toEqual(['docente'])
})

test('3 · la docente crea el curso y lee el link del campo', async () => {
  test.setTimeout(180_000)
  await docente.goto('/teacher/institucion/cursos')
  await expect(contenido(docente).getByRole('heading', { name: C.docente.titulo, level: 1, exact: true })).toBeVisible({ timeout: 60_000 })
  await contenido(docente).getByLabel(C.docente.crear.nombre, { exact: true }).fill(CURSO)
  await contenido(docente).getByLabel(C.docente.crear.programa, { exact: true }).selectOption(String(programa.programaId))
  await contenido(docente).getByRole('button', { name: C.docente.crear.boton, exact: true }).click()
  const campo = contenido(docente).getByRole('textbox', { name: C.docente.link.etiqueta, exact: true })
  await expect(campo).toBeVisible({ timeout: 60_000 })
  linkDelCurso = new URL(await campo.inputValue()).pathname
  expect(linkDelCurso).toMatch(new RegExp(`^/i/${PREFIJOS.guion}${SUFIJO}/c/[^/]+$`))
  await medir(docente, '02-curso-con-link')

  const sql = await sqlPromesa
  const [c] = (await sql`SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} AND nombre = ${CURSO}`) as { id: number }[]
  cursoId = Number(c.id)
})

test('4 · la alumna 1 se suma y comparte por la interfaz; las otras cuatro, por SQL', async () => {
  test.setTimeout(180_000)
  await alumna.goto(linkDelCurso)
  await expect(contenido(alumna).getByRole('heading', { name: C.sumarse.sumarte(CURSO, DOCENTE_NOMBRE), level: 1, exact: true })).toBeVisible({ timeout: 60_000 })
  await medir(alumna, '03-link-del-curso')
  await contenido(alumna).getByRole('button', { name: C.sumarse.boton, exact: true }).click()
  await alumna.waitForURL(/\/autodidacta\/\d+/, { timeout: 60_000 })
  materia1 = Number(new URL(alumna.url()).pathname.split('/').pop())

  const casilla = contenido(alumna).getByRole('checkbox', { name: C.consentimiento.casilla, exact: true })
  await expect(casilla).toBeVisible({ timeout: 60_000 })
  await expect(casilla, 'sumarse no comparte nada').not.toBeChecked()
  await casilla.click()
  await expect(casilla).toBeChecked({ timeout: 30_000 })
  await expect(contenido(alumna).getByText(C.consentimiento.estaCompartiendo, { exact: true })).toBeVisible()
  await medir(alumna, '04-materia-compartiendo')

  const sql = await sqlPromesa
  const [f] = (await sql`SELECT curso_id, compartir_con_profe, consentimiento_version FROM teacher_programs WHERE id = ${materia1} AND user_id = ${ALUMNAS[0].id}`) as {
    curso_id: number
    compartir_con_profe: boolean
    consentimiento_version: string | null
  }[]
  expect(Number(f.curso_id)).toBe(cursoId)
  expect(f.compartir_con_profe).toBe(true)
  expect(f.consentimiento_version).toBe(CONSENTIMIENTO_CURSO_VERSION)

  // La alumna 1: solo el diagnóstico.
  await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${ALUMNAS[0].id}, ${materia1}, 'diagnostico', ${POR_TEMA}::jsonb, NOW() - INTERVAL '1 day')`
  for (const a of ALUMNAS.slice(1)) {
    const [materia] = (await sql`
      INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal,
                                    programa_compartido_id, curso_id, compartir_con_profe, compartido_en, consentimiento_version, created_at, updated_at)
      SELECT ${a.id}, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal,
             programa_compartido_id, curso_id, TRUE, NOW(), ${CONSENTIMIENTO_CURSO_VERSION}, NOW(), NOW()
      FROM teacher_programs WHERE id = ${materia1}
      RETURNING id
    `) as { id: number }[]
    await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${a.id}, ${Number(materia.id)}, 'practica', ${POR_TEMA}::jsonb, NOW() - INTERVAL '1 day')`
  }
})

test('5 · el seguimiento: 5 comparten y la alumna con solo el diagnóstico tiene chips', async () => {
  test.setTimeout(180_000)
  const vista = await seguimiento()
  await expect(vista.locator('[data-comparten]')).toHaveText(S.comparten(5))

  const fila = vista.locator(`[data-alumno="${materia1}"]:visible`)
  await expect(fila.getByRole('rowheader', { name: ALUMNAS[0].nombre, exact: true })).toBeVisible()
  await expect(fila.getByText(S.practicas(0), { exact: true })).toBeVisible()
  await expect(fila.getByText(S.bien(1), { exact: true })).toBeVisible()
  await expect(fila.getByText(S.flojos(1), { exact: true })).toBeVisible()
  await expect(fila.getByRole('button', { name: S.verTemas, exact: true })).toBeVisible()
  await expect(fila.getByText(S.sinPracticas, { exact: true })).toHaveCount(0)

  const reforzar = vista.getByRole('region', { name: S.reforzarTitulo, exact: true })
  await expect(reforzar.getByRole('heading', { name: S.reforzarTitulo, exact: true })).toBeVisible()
  await expect(reforzar.getByRole('listitem')).toHaveCount(1)
  await expect(reforzar.getByRole('listitem')).toContainText(TEMA_CENTRO)
  await expect(reforzar.getByRole('button', { name: S.armar.botonDe(CURSO), exact: true }), 'sin MAESTRIA_BANCO_EN_ARMAR=1 no hay botón').toBeVisible()
  await medir(docente, '05-seguimiento-5-comparten')
})

test('6 · «Armar una tarea con estos temas» abre Armar con esos temas y sin alumno en la URL', async () => {
  test.setTimeout(180_000)
  const vista = await seguimiento()
  await vista.getByRole('region', { name: S.reforzarTitulo, exact: true }).getByRole('button', { name: S.armar.botonDe(CURSO), exact: true }).click()
  await docente.waitForURL(/\/teacher\?.*armar=1/, { timeout: 60_000 })

  const sql = await sqlPromesa
  const materias = (await sql`SELECT id, programa_compartido_id FROM teacher_programs WHERE user_id = ${DOCENTE_ID} AND personal = FALSE`) as { id: number; programa_compartido_id: number }[]
  expect(materias.map((m) => Number(m.programa_compartido_id))).toEqual([programa.programaId])

  const url = new URL(docente.url())
  expect(url.searchParams.get('materia')).toBe(String(materias[0].id))
  expect(url.searchParams.getAll('temas')).toEqual([TEMA_CENTRO])
  expect(url.searchParams.has('alumno'), 'la URL no nombra a ninguna alumna').toBe(false)
  await expect(contenido(docente).getByText(ARMAR_TAREA.temasElegidos(1), { exact: true })).toBeVisible({ timeout: 60_000 })
  await expect(contenido(docente).getByRole('button', { name: /^Generar la tarea/ })).toContainText('1 tema seleccionado')
  await expect(contenido(docente).locator('[data-tarea-para-alumno]')).toHaveCount(0)
  await medir(docente, '06-armar-con-temas')
})

test('7 · la alumna 1 deja de compartir: 4 comparten, sin «Temas para reforzar» ni botón', async () => {
  test.setTimeout(180_000)
  await alumna.goto(`/autodidacta/${materia1}`)
  await contenido(alumna).getByRole('button', { name: C.consentimiento.dejar, exact: true }).click()
  await expect(contenido(alumna).getByText(C.consentimiento.avisoNo, { exact: true })).toBeVisible({ timeout: 30_000 })

  const vista = await seguimiento()
  await expect(vista.locator('[data-comparten]')).toHaveText(S.comparten(4))
  await expect(contenido(docente).getByText(ALUMNAS[0].nombre, { exact: true })).toHaveCount(0)
  await expect(vista.getByRole('heading', { name: S.reforzarTitulo, exact: true })).toHaveCount(0)
  await expect(vista.locator('[data-temas-para-reforzar]')).toHaveCount(0)
  await expect(vista.getByRole('button', { name: S.armar.botonDe(CURSO), exact: true })).toHaveCount(0)
  await medir(docente, '07-seguimiento-4-comparten')
})

test('8 · ninguna ruta de IA recibió un pedido', async () => {
  expect(pedidosDeIA).toEqual([])
  const sql = await sqlPromesa
  const [uso] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id LIKE ${`${PREFIJOS.guion}%`}`) as { n: number }[]
  expect(Number(uso.n)).toBe(0)
})
