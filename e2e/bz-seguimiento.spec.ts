import { mkdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, marca, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { CURSOS_INSTITUTO, SEGUIMIENTO_CURSO } from '../lib/textos'
import { partirElConsentimiento } from '../lib/cursos-institucion'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'

/**
 * BZ4 · Los cursos del instituto de punta a punta (docs/tandas/tanda-bz-2026-12-20.md, docs/decisiones/bz0-institucional-2.md). Sin IA.
 *
 *   1. La docente crea un curso en /teacher/institucion/cursos y lee el link del DOM.
 *   2. El alumno 1 abre el link, se suma y cae en la materia: la casilla del curso SIN marcar, con el texto de lib/textos.ts.
 *   3. La docente, en el seguimiento, NO lo ve («0 comparten»).
 *   4. El alumno 1 marca la casilla: la docente lo ve (nombre y tramo), nunca respuestas ni notas.
 *   5. El alumno 1 deja de compartir: la docente deja de verlo.
 *   6. El alumno 2 se suma y no comparte: sigue sin aparecer.
 *   7. El alumno 1 vuelve a compartir; la docente lo quita: sale del seguimiento y su materia queda sin curso.
 *   8. Un invitado que abre el link ve el curso y la materia, sin el nombre de la docente; la API responde 401.
 *   9. Un link con el token mal da 404.
 *   +  Por SQL: sumarse deja `compartir_con_profe = FALSE`.
 *
 * Datos «stg-bz-…» / @staging.invalid, sobre el «Instituto Demo» de staging; todo se borra en el `afterAll`.
 * El caso de las llaves apagadas (404) NO se prueba acá: el server tiene las llaves prendidas (ver app/api/i/[slug]/cursos/route.test.ts y
 * app/(portal)/i/[slug]/c/[token]/page.test.tsx en vitest).
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/bz-seguimiento.spec.ts --workers=1
 */
const DOCENTE_VP = { width: 1366, height: 800 }
const ALUMNO_VP = { width: 390, height: 844 }
const DIR = carpetaDeCapturas('bz-e2e')
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-bz-docente-${SUFIJO}`
const ALUMNO1_ID = `stg-bz-alumno1-${SUFIJO}`
const ALUMNO2_ID = `stg-bz-alumno2-${SUFIJO}`
const DOCENTE_NOMBRE = `Docente Prueba BZ ${SUFIJO}`
const ALUMNO1_NOMBRE = `Alumna Uno BZ ${SUFIJO}`
const ALUMNO2_NOMBRE = `Alumno Dos BZ ${SUFIJO}`
const INVITADO_NOMBRE = `Invitado Prueba BZ ${SUFIJO}`
const CURSO = `E2E BZ · Análisis I comisión B ${marca()}`
const INSTITUTO_SLUG = 'instituto-demo'

const C = CURSOS_INSTITUTO
const S = SEGUIMIENTO_CURSO

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let ctxDocente: BrowserContext
let ctxAlumno1: BrowserContext
let ctxAlumno2: BrowserContext
let ctxInvitado: BrowserContext
let docente: Page
let alumno1: Page
let alumno2: Page
let invitado: Page

let institucionId = 0
let programaId = 0
let programaNombre = ''
let programaCreado = false
let temas: string[] = []
let miembroCreado = false

let cursoId = 0
let link = ''
let urlDeLink: URL
let materia1 = 0
let materia2 = 0

const contexto = (browser: import('@playwright/test').Browser, viewport: { width: number; height: number }) =>
  browser.newContext({ baseURL: BASE, viewport, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })

const foto = (p: Page, nombre: string) => p.screenshot({ path: `${DIR}/${nombre}.png`, fullPage: true })

async function idDeMateria(p: Page): Promise<number> {
  await p.waitForURL(/\/autodidacta\/\d+/, { timeout: 60_000 })
  return Number(new URL(p.url()).pathname.split('/').pop())
}

/** La fila del alumno en el seguimiento (la docente), o null si no aparece. */
async function seguimiento(p: Page) {
  await p.goto(`/teacher/institucion/seguimiento?curso=${cursoId}`)
  await expect(contenido(p).locator('[data-seguimiento-del-curso]')).toBeVisible({ timeout: 60_000 })
  // DE4 · El seguimiento real no se titula «de ejemplo» (el anunciador de rutas lee el título).
  await expect(p).toHaveTitle(new RegExp(`^${S.titulo}`))
  return contenido(p).locator('[data-seguimiento-del-curso]')
}

test.beforeAll(async ({ browser }) => {
  mkdirSync(DIR, { recursive: true })
  const sql = await sqlPromesa

  const [inst] = (await sql`SELECT id FROM instituciones WHERE slug = ${INSTITUTO_SLUG}`) as { id: number }[]
  if (!inst) throw new Error('No está el «Instituto Demo» en staging (scripts/seed-staging-instituto-demo.ts)')
  institucionId = Number(inst.id)

  // El programa: uno Superior, publicado y asignado al instituto; si no hay, se crea uno ficticio.
  const [existente] = (await sql`
    SELECT id, nombre, temario FROM programas_compartidos
    WHERE institucion_id = ${institucionId} AND nivel = 'Superior' AND estado = 'publicado' ORDER BY (nombre = 'Análisis Matemático I') DESC, id LIMIT 1
  `) as { id: number; nombre: string; temario: { topics?: { name?: string }[] }[] }[]
  let temario = existente?.temario
  if (existente) {
    programaId = Number(existente.id)
    programaNombre = existente.nombre
  } else {
    programaNombre = `Programa Prueba BZ ${SUFIJO}`
    temario = [{ topics: [{ name: 'Límites' }, { name: 'Derivadas' }] }]
    const [nuevo] = (await sql`
      INSERT INTO programas_compartidos (slug, nombre, carrera, nivel, temario, estado, creado_por, institucion_id)
      VALUES (${`stgbz${SUFIJO}`.slice(0, 20)}, ${programaNombre}, 'Carrera ficticia', 'Superior', ${JSON.stringify(temario)}::jsonb, 'publicado', ${DOCENTE_ID}, ${institucionId})
      RETURNING id
    `) as { id: number }[]
    programaId = Number(nuevo.id)
    programaCreado = true
  }
  temas = (Array.isArray(temario) ? temario : []).flatMap((u) => (u.topics ?? []).map((t) => t.name ?? '')).filter(Boolean)

  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at) VALUES
      (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, ${DOCENTE_NOMBRE}, 'DOCENTE', true, 'curso', NOW(), NOW()),
      (${ALUMNO1_ID}, ${`${ALUMNO1_ID}@staging.invalid`}, ${ALUMNO1_NOMBRE}, 'ALUMNO', true, NULL, NOW(), NOW()),
      (${ALUMNO2_ID}, ${`${ALUMNO2_ID}@staging.invalid`}, ${ALUMNO2_NOMBRE}, 'ALUMNO', true, NULL, NOW(), NOW())
  `
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${institucionId}, ${DOCENTE_ID}, 'docente')`
  miembroCreado = true

  ctxDocente = await contexto(browser, DOCENTE_VP)
  ctxAlumno1 = await contexto(browser, ALUMNO_VP)
  ctxAlumno2 = await contexto(browser, ALUMNO_VP)
  ctxInvitado = await contexto(browser, ALUMNO_VP)
  for (const c of [ctxDocente, ctxAlumno1, ctxAlumno2, ctxInvitado]) await sinPrimeraVez(c)
  docente = await ctxDocente.newPage()
  alumno1 = await ctxAlumno1.newPage()
  alumno2 = await ctxAlumno2.newPage()
  invitado = await ctxInvitado.newPage()
  await entrarConId(docente, DOCENTE_ID)
  await entrarConId(alumno1, ALUMNO1_ID)
  await entrarConId(alumno2, ALUMNO2_ID)
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  for (const c of [ctxDocente, ctxAlumno1, ctxAlumno2, ctxInvitado]) await c?.close().catch(() => {})
  const log = (que: string) => (e: unknown) => console.log(`[bz-seguimiento] limpieza de ${que}:`, String(e).slice(0, 160))
  const invitados = ((await sql`SELECT id FROM users WHERE name = ${INVITADO_NOMBRE} AND is_guest = TRUE`.catch(() => [])) as { id: string }[]).map((f) => f.id)
  const personas = [ALUMNO1_ID, ALUMNO2_ID, ...invitados]
  // Primero las materias de los alumnos (sueltan curso_id: teacher_programs.curso_id es ON DELETE RESTRICT), después los cursos.
  await sql`UPDATE teacher_programs SET curso_id = NULL WHERE curso_id IN (SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} OR nombre = ${CURSO})`.catch(log('materias del curso'))
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ANY(${personas})`.catch(log('resultados'))
  await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${personas})`.catch(log('materias'))
  await sql`DELETE FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} OR nombre = ${CURSO}`.catch(log('cursos'))
  if (miembroCreado) await sql`DELETE FROM miembros_institucion WHERE user_id = ${DOCENTE_ID}`.catch(log('membresía'))
  if (programaCreado) await sql`DELETE FROM programas_compartidos WHERE id = ${programaId}`.catch(log('programa'))
  await sql`DELETE FROM users WHERE id = ANY(${[DOCENTE_ID, ...personas]})`.catch(log('usuarios'))
})

test('1 · la docente crea un curso y lee el link del DOM', async () => {
  test.setTimeout(120_000)
  await docente.goto('/teacher/institucion/cursos')
  await expect(docente.getByRole('heading', { name: C.docente.titulo, level: 1 })).toBeVisible({ timeout: 60_000 })
  await foto(docente, '01-docente-cursos-vacio-1366')

  await contenido(docente).getByLabel(C.docente.crear.nombre, { exact: true }).fill(CURSO)
  await docente.getByLabel(C.docente.crear.programa, { exact: true }).selectOption(String(programaId))
  await docente.getByRole('button', { name: C.docente.crear.boton }).click()

  const campo = docente.getByRole('textbox', { name: C.docente.link.etiqueta })
  await expect(campo).toBeVisible({ timeout: 60_000 })
  link = await campo.inputValue()
  expect(link, 'el link es /i/<slug>/c/<token>').toMatch(new RegExp(`/i/${INSTITUTO_SLUG}/c/[^/]+$`))
  urlDeLink = new URL(link)
  await docente.getByRole('button', { name: C.docente.link.copiar }).click()
  await foto(docente, '02-docente-curso-creado-con-link-1366')

  const sql = await sqlPromesa
  const [c] = (await sql`SELECT id, token_hash FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} AND nombre = ${CURSO}`) as { id: number; token_hash: string }[]
  expect(c, 'el curso quedó en la base').toBeTruthy()
  cursoId = Number(c.id)
  expect(link, 'el token no se guarda: en la base queda su hash').not.toContain(c.token_hash)
})

test('2 · el alumno 1 abre el link, se suma y cae en la materia con la casilla sin marcar', async () => {
  test.setTimeout(120_000)
  await alumno1.goto(urlDeLink.pathname)
  await expect(alumno1.getByRole('heading', { name: C.sumarse.sumarte(CURSO, DOCENTE_NOMBRE), level: 1 })).toBeVisible({ timeout: 60_000 })
  await foto(alumno1, '03-alumno1-link-del-curso-390')
  await alumno1.getByRole('button', { name: C.sumarse.boton }).click()
  materia1 = await idDeMateria(alumno1)

  await expect(alumno1.getByRole('heading', { name: C.consentimiento.titulo(CURSO) })).toBeVisible({ timeout: 60_000 })
  const casilla = alumno1.getByRole('checkbox', { name: C.consentimiento.casilla })
  await expect(casilla, 'sumarse no comparte nada').not.toBeChecked()
  // BZ5 (P2-8): el texto va en dos párrafos; juntos son exactamente el de lib/textos.ts.
  const [parteUno, parteDos] = partirElConsentimiento(C.consentimiento.texto(DOCENTE_NOMBRE, CURSO))
  expect(`${parteUno} ${parteDos}`).toBe(C.consentimiento.texto(DOCENTE_NOMBRE, CURSO))
  await expect(alumno1.getByText(parteUno, { exact: true }), 'el texto del consentimiento es el de lib/textos.ts').toBeVisible()
  await expect(alumno1.getByText(parteDos, { exact: true })).toBeVisible()
  // BZ5: recién sumada y sin decidir, ve el aviso con el ancla a la tarjeta.
  await expect(alumno1.getByText(C.consentimiento.recienSumada.titulo(CURSO))).toBeVisible()
  await expect(alumno1.getByText(C.consentimiento.noEstaCompartiendo)).toBeVisible()
  await foto(alumno1, '04-alumno1-materia-casilla-sin-marcar-390')

  // Por SQL: sumarse deja el consentimiento apagado y la materia en el curso.
  const sql = await sqlPromesa
  const [f] = (await sql`SELECT compartir_con_profe, curso_id FROM teacher_programs WHERE id = ${materia1} AND user_id = ${ALUMNO1_ID}`) as { compartir_con_profe: boolean; curso_id: number }[]
  expect(f.compartir_con_profe, 'sumarse deja compartir_con_profe = FALSE').toBe(false)
  expect(Number(f.curso_id)).toBe(cursoId)

  // Una práctica con resultados por tema (la ve el tramo «Esta semana» y los temas; nada de respuestas).
  const por = JSON.stringify(temas.slice(0, 3).map((tema, i) => ({ tema, correctas: i === 0 ? 3 : 0, total: 3 })))
  await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${ALUMNO1_ID}, ${materia1}, 'practica', ${por}::jsonb, NOW() - INTERVAL '1 day')`
})

test('3 · la docente no ve al alumno 1 mientras no comparte', async () => {
  test.setTimeout(120_000)
  const vista = await seguimiento(docente)
  await expect(vista.locator('[data-comparten]')).toHaveText(S.comparten(0))
  await expect(vista.getByText(S.sinNadie)).toBeVisible()
  await expect(docente.getByText(ALUMNO1_NOMBRE), 'no aparece su nombre').toHaveCount(0)
  await foto(docente, '05-docente-seguimiento-0-comparten-1366')
})

test('4 · el alumno 1 marca la casilla: la docente lo ve con nombre y tramo, sin respuestas ni notas', async () => {
  test.setTimeout(120_000)
  await alumno1.goto(`/autodidacta/${materia1}`)
  const casilla = alumno1.getByRole('checkbox', { name: C.consentimiento.casilla })
  await expect(casilla).toBeVisible({ timeout: 60_000 })
  await casilla.click()
  await expect(casilla, "la casilla queda marcada (tras el PUT)").toBeChecked({ timeout: 30_000 })
  await expect(alumno1.getByText(C.consentimiento.estaCompartiendo)).toBeVisible()
  // CH8a: con la fila de «Así te ve» a la vista, el aviso es avisoSiConFila.
  await expect(alumno1.getByText(C.consentimiento.avisoSi).or(alumno1.getByText(C.consentimiento.avisoSiConFila))).toBeVisible()
  await foto(alumno1, '06-alumno1-compartiendo-390')

  const vista = await seguimiento(docente)
  await expect(vista.locator('[data-comparten]')).toHaveText(S.comparten(1))
  const fila = vista.locator(`[data-alumno="${materia1}"]:visible`)
  await expect(fila.getByRole('rowheader', { name: ALUMNO1_NOMBRE })).toBeVisible()
  await expect(fila.locator('[data-tramo]')).toHaveText(S.tramos.esta_semana)
  await expect(fila.getByText(S.practicas(1))).toBeVisible()
  await fila.getByRole('button', { name: S.verTemas }).click()
  await foto(docente, '07-docente-ve-al-alumno-que-comparte-1366')
  // CG4: «Ver temas» agrupa por unidad (encabezado «Unidad N: …» + resumen), sin desbordar a 1366 ni a 390.
  const unidades = fila.locator('details[data-unidad]')
  expect(await unidades.count(), 'al menos una unidad con datos').toBeGreaterThan(0)
  await expect(unidades.first().locator('summary')).toContainText(/^Unidad 1/)
  const sinDesborde = () => docente.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  expect(await sinDesborde(), 'sin scroll horizontal a 1366').toBe(true)
  await docente.setViewportSize(ALUMNO_VP)
  const fila390 = contenido(docente).locator(`[data-alumno="${materia1}"]:visible`)
  await expect(fila390).toBeVisible()
  // CG7a: lo abierto en la tabla sigue abierto en la tarjeta (el estado es de la pantalla): no hay que volver a abrirlo.
  await expect(fila390.getByRole('button', { name: S.ocultarTemas })).toHaveAttribute('aria-expanded', 'true')
  await expect(fila390.locator('details[data-unidad] summary').first()).toBeVisible()
  expect(await sinDesborde(), 'sin scroll horizontal a 390').toBe(true)
  await foto(docente, '07b-docente-temas-por-unidad-390')
  await docente.setViewportSize(DOCENTE_VP)
  const texto = (await docente.locator('main, body').first().innerText()).toLowerCase()
  expect(texto, 'ni respuestas, ni notas, ni calificaciones').not.toMatch(/respuestas?\b|\bnotas?\b|calificaci/)
  expect(texto).not.toContain(ALUMNO2_NOMBRE.toLowerCase())

  const sql = await sqlPromesa
  const [f] = (await sql`SELECT compartir_con_profe, consentimiento_version FROM teacher_programs WHERE id = ${materia1}`) as { compartir_con_profe: boolean; consentimiento_version: string | null }[]
  expect(f.compartir_con_profe).toBe(true)
  expect(f.consentimiento_version, 'guarda la versión del texto aceptado').toBeTruthy()
})

test('5 · el alumno 1 deja de compartir y la docente deja de verlo', async () => {
  test.setTimeout(120_000)
  await alumno1.goto(`/autodidacta/${materia1}`)
  await alumno1.getByRole('button', { name: C.consentimiento.dejar }).click()
  await expect(alumno1.getByText(C.consentimiento.avisoNo)).toBeVisible({ timeout: 30_000 })
  await expect(alumno1.getByRole('checkbox', { name: C.consentimiento.casilla })).not.toBeChecked()
  await foto(alumno1, '08-alumno1-dejo-de-compartir-390')

  const vista = await seguimiento(docente)
  await expect(vista.locator('[data-comparten]')).toHaveText(S.comparten(0))
  await expect(docente.getByText(ALUMNO1_NOMBRE)).toHaveCount(0)
  await foto(docente, '09-docente-ya-no-lo-ve-1366')
})

test('6 · el alumno 2 se suma, no comparte, y sigue sin aparecer', async () => {
  test.setTimeout(120_000)
  await alumno2.goto(urlDeLink.pathname)
  await alumno2.getByRole('button', { name: C.sumarse.boton }).click()
  materia2 = await idDeMateria(alumno2)
  await expect(alumno2.getByRole('checkbox', { name: C.consentimiento.casilla })).not.toBeChecked({ timeout: 60_000 })
  await foto(alumno2, '10-alumno2-sumado-sin-compartir-390')

  const sql = await sqlPromesa
  const [f] = (await sql`SELECT compartir_con_profe, curso_id FROM teacher_programs WHERE id = ${materia2} AND user_id = ${ALUMNO2_ID}`) as { compartir_con_profe: boolean; curso_id: number }[]
  expect(f.compartir_con_profe, 'sumarse deja compartir_con_profe = FALSE').toBe(false)
  expect(Number(f.curso_id)).toBe(cursoId)

  const vista = await seguimiento(docente)
  await expect(vista.locator('[data-comparten]')).toHaveText(S.comparten(0))
  await expect(docente.getByText(ALUMNO2_NOMBRE)).toHaveCount(0)
  await foto(docente, '11-docente-alumno2-no-aparece-1366')
})

test('7 · la docente quita al alumno 1 (que comparte de nuevo) y su materia queda sin curso', async () => {
  test.setTimeout(120_000)
  await alumno1.goto(`/autodidacta/${materia1}`)
  const casilla = alumno1.getByRole('checkbox', { name: C.consentimiento.casilla })
  await expect(casilla).toBeVisible({ timeout: 60_000 })
  await casilla.click()
  await expect(casilla, "la casilla queda marcada (tras el PUT)").toBeChecked({ timeout: 30_000 })
  // CH8a: con la fila de «Así te ve» a la vista, el aviso es avisoSiConFila.
  await expect(alumno1.getByText(C.consentimiento.avisoSi).or(alumno1.getByText(C.consentimiento.avisoSiConFila))).toBeVisible()

  const vista = await seguimiento(docente)
  await expect(vista.locator('[data-comparten]')).toHaveText(S.comparten(1))
  await docente.getByRole('button', { name: C.docente.quitar.boton(ALUMNO1_NOMBRE) }).click()
  await expect(docente.getByRole('alertdialog').or(docente.getByRole('dialog'))).toBeVisible()
  await foto(docente, '12-docente-confirma-quitar-1366')
  await docente.getByRole('button', { name: C.docente.quitar.soloQuitar }).click()
  await expect(docente.getByText(S.quitado(ALUMNO1_NOMBRE))).toBeVisible({ timeout: 30_000 })
  await expect(vista.locator('[data-comparten]')).toHaveText(S.comparten(0))
  await foto(docente, '13-docente-quito-al-alumno-1366')

  const sql = await sqlPromesa
  const [f] = (await sql`SELECT curso_id, compartir_con_profe FROM teacher_programs WHERE id = ${materia1}`) as { curso_id: number | null; compartir_con_profe: boolean }[]
  expect(f.curso_id, 'la materia queda sin curso').toBeNull()
  expect(f.compartir_con_profe, 'y sin compartir').toBe(false)

  const api = await alumno1.request.get(`/api/autodidacta/${materia1}/curso`)
  expect(await api.json()).toEqual({ curso: null })
  await alumno1.goto(`/autodidacta/${materia1}`)
  await expect(alumno1.getByRole('heading', { name: C.consentimiento.titulo(CURSO) })).toHaveCount(0)
  await foto(alumno1, '14-alumno1-materia-sin-curso-390')

  // Al recargar, la docente tampoco lo ve.
  await seguimiento(docente)
  await expect(docente.getByText(ALUMNO1_NOMBRE)).toHaveCount(0)
})

test('8 · un invitado ve el curso y la materia, sin la docente, y la API le responde 401', async () => {
  test.setTimeout(120_000)
  const entrada = await invitado.request.post(`/api/i/${INSTITUTO_SLUG}/entrar`, { data: { nombre: INVITADO_NOMBRE } })
  expect(entrada.ok(), `el portal tiene que dejar entrar a un invitado: ${entrada.status()}`).toBe(true)
  expect(((await entrada.json()) as { esInvitado: boolean }).esInvitado).toBe(true)

  await invitado.goto(urlDeLink.pathname)
  await expect(invitado.getByRole('heading', { name: C.sumarse.invitadoTitulo(CURSO, programaNombre), level: 1 })).toBeVisible({ timeout: 60_000 })
  await expect(invitado.getByText(DOCENTE_NOMBRE), 'sin cuenta no se muestra la docente').toHaveCount(0)
  await expect(invitado.getByRole('button', { name: C.sumarse.entrar })).toBeVisible()
  await expect(invitado.getByRole('button', { name: C.sumarse.boton }), 'no hay botón para sumarse').toHaveCount(0)
  await foto(invitado, '15-invitado-guarda-tu-progreso-390')

  const token = urlDeLink.pathname.split('/').pop()!
  const res = await invitado.request.post(`/api/i/${INSTITUTO_SLUG}/cursos`, { data: { token } })
  expect(res.status(), 'un invitado no se puede sumar').toBe(401)
  expect(((await res.json()) as { codigo?: string }).codigo).toBe('necesita_cuenta')

  const sql = await sqlPromesa
  const [n] = (await sql`
    SELECT COUNT(*)::int AS n FROM teacher_programs t JOIN users u ON u.id = t.user_id WHERE u.name = ${INVITADO_NOMBRE} AND t.curso_id IS NOT NULL
  `) as { n: number }[]
  expect(n.n, 'el invitado no quedó en ningún curso').toBe(0)
})

test('9 · un link con el token mal da 404', async () => {
  test.setTimeout(120_000)
  const original = urlDeLink.pathname.split('/').pop()!
  const malo = original.slice(0, -1) + (original.endsWith('a') ? 'b' : 'a')
  const pagina = await alumno2.goto(`/i/${INSTITUTO_SLUG}/c/${malo}`)
  expect(pagina?.status(), 'la página del link con el token mal').toBe(404)
  await foto(alumno2, '16-alumno-link-con-token-mal-390')

  const api = await alumno2.request.post(`/api/i/${INSTITUTO_SLUG}/cursos`, { data: { token: malo } })
  expect(api.status(), 'la API con el token mal').toBe(404)
  expect((await alumno2.request.post(`/api/i/${INSTITUTO_SLUG}/cursos`, { data: { token: 'x' } })).status()).toBe(404)
})
