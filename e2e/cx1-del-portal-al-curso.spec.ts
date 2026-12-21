import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { aparece, contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { CURSOS_INSTITUTO as C, PORTAL, SEGUIMIENTO_CURSO as S, TRASPASO_DE_INVITADO } from '../lib/textos'

/**
 * CX1 · Lo que la alumna practicó como invitada llega a su cuenta antes de sumarse al curso, y la portada lo muestra. Sin IA (USD 0).
 * docs/tandas/tanda-cx-2026-12-21.md, «CX1».
 *
 *   A. Del portal al curso: una invitada abre la materia de un programa del instituto y practica (se siembran 2 resultados); en el
 *      MISMO contexto (la cookie de invitada sigue) entra con su cuenta, abre el link del curso de su docente y aprieta «Sumarme».
 *      En la base: la materia de la cuenta es la MISMA fila que tenía la invitada (con sus 2 resultados y el curso), no hay ninguna
 *      archivada, y el invitado quedó reclamado. Marca la casilla y la docente la ve CON actividad.
 *   B. De Google a la portada: otra invitada, la misma secuencia, pero la cuenta vuelve a `/i/instituto-demo`: «Seguí con…» muestra
 *      la materia después del refresco y el invitado queda reclamado.
 *   C. 390 y 1280: sin desborde y axe sin serious ni critical. Las rutas de IA se pidieron 0 veces. Limpieza: 0 filas `stg-cx1-`.
 *
 * Siembra «stg-cx1-<sufijo>», sobre el «Instituto Demo» de staging. Necesita el dev server con las cuatro llaves (ver la tanda).
 *
 *   E2E_BASE=http://localhost:3100 node scripts/qa/regresion-sin-ia.mjs --solo=cx1-del-portal-al-curso
 *   (o E2E_BASE=http://localhost:3100 npx playwright test e2e/cx1-del-portal-al-curso.spec.ts --workers=1)
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const SLUG = 'instituto-demo'
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-cx1-docente-${SUFIJO}`
const ALUMNA_ID = `stg-cx1-alumna-${SUFIJO}`
const ALUMNA2_ID = `stg-cx1-alumna2-${SUFIJO}`
const DOCENTE_NOMBRE = `stg-cx1 Docente ${SUFIJO}`
const ALUMNA_NOMBRE = `stg-cx1 Alumna ${SUFIJO}`
const INVITADA_NOMBRE = `stg-cx1-inv-${SUFIJO}`
const INVITADA2_NOMBRE = `stg-cx1-inv2-${SUFIJO}`
const CURSO = `stg-cx1 Curso ${SUFIJO}`
const MATERIA_DEL_PORTAL = 'Didáctica de la Matemática'
const GRAVES = new Set(['serious', 'critical'])
const IA = /\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/

const pedidosDeIA: string[] = []
const sqlPromesa = sqlDeStaging().catch(() => undefined)
const contextos: BrowserContext[] = []

let institucionId = 0
let programaId = 0
let miembroCreado = false
let cursoId = 0
let urlDelLink = ''
let materiaId = 0
let invitadaId = ''
let nombreDeLaMateria = ''
let materia2Id = 0
let invitada2Id = ''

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

/** La invitada entra al portal por la pantalla y abre la materia del programa; devuelve la materia y quién es. */
async function entrarComoInvitada(page: Page, nombre: string) {
  const respuesta = await page.goto(`/i/${SLUG}`)
  expect(respuesta?.status(), 'la portada devolvió 404: falta MAESTRIA_PORTAL_INSTITUCION=1 o el seed del instituto').toBe(200)
  await esperarHidratacion(page)
  for (const boton of await page.getByRole('button', { name: /^Profesorado/ }).all()) {
    if ((await boton.getAttribute('aria-expanded')) !== 'true') await boton.click()
  }
  await page.getByRole('button', { name: new RegExp(`^${MATERIA_DEL_PORTAL}`) }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Tu nombre', { exact: true }).fill(nombre)
  await dialogo.getByRole('button', { name: `Entrar a ${MATERIA_DEL_PORTAL}` }).click()
  await page.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
  const id = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
  expect(id).toBeGreaterThan(0)
  const sql = (await sqlPromesa)!
  const [m] = (await sql`SELECT user_id, subject_name, programa_compartido_id FROM teacher_programs WHERE id = ${id}`) as { user_id: string; subject_name: string; programa_compartido_id: number }[]
  expect(Number(m.programa_compartido_id), 'la materia del portal es la del programa del curso').toBe(programaId)
  return { id, userId: m.user_id, nombre: m.subject_name }
}

/** Siembra resultados de práctica (no se genera nada). */
async function sembrarPractica(userId: string, programa: number, cuantos: number, materia: string) {
  const sql = (await sqlPromesa)!
  const por = JSON.stringify([{ tema: 'Tema stg-cx1', correctas: 2, total: 3 }])
  for (let i = 0; i < cuantos; i++) {
    await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${userId}, ${programa}, 'practica', ${por}::jsonb, NOW() - ${`${i + 1} hours`}::interval)`
    // Como lo deja /api/quiz/save-result: un intento de la materia (es lo que el traspaso cuenta como «movedAttempts»).
    await sql`
      INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, materia_personal_id)
      VALUES (${userId}, ${materia}, 'mixto', ARRAY['Tema stg-cx1'], 3, 2, 1, 67, true, NOW() - ${`${i + 1} hours`}::interval, ${programa})
    `
  }
}

test.beforeAll(async () => {
  const sql = await sqlPromesa
  if (!sql) return
  const [inst] = (await sql`SELECT id FROM instituciones WHERE slug = ${SLUG}`) as { id: number }[]
  if (!inst) throw new Error('No está el «Instituto Demo» en staging (scripts/seed-staging-instituto-demo.ts)')
  institucionId = Number(inst.id)
  const [prog] = (await sql`
    SELECT id FROM programas_compartidos
    WHERE institucion_id = ${institucionId} AND nivel = 'Superior' AND estado = 'publicado' AND nombre = ${MATERIA_DEL_PORTAL} LIMIT 1
  `) as { id: number }[]
  if (!prog) throw new Error(`No hay un programa Superior publicado «${MATERIA_DEL_PORTAL}» en el instituto de staging`)
  programaId = Number(prog.id)

  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at) VALUES
      (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, ${DOCENTE_NOMBRE}, 'DOCENTE', true, 'curso', NOW(), NOW()),
      (${ALUMNA_ID}, ${`${ALUMNA_ID}@staging.invalid`}, ${ALUMNA_NOMBRE}, NULL, true, NULL, NOW(), NOW()),
      (${ALUMNA2_ID}, ${`${ALUMNA2_ID}@staging.invalid`}, ${`${ALUMNA_NOMBRE} 2`}, NULL, true, NULL, NOW(), NOW())
  `
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${institucionId}, ${DOCENTE_ID}, 'docente')`
  miembroCreado = true
})

async function limpiar() {
  const sql = await sqlPromesa
  if (!sql) return
  const log = (que: string) => (e: unknown) => console.log(`[cx1] limpieza de ${que}:`, String(e).slice(0, 160))
  const invitados = ((await sql`SELECT id FROM users WHERE name LIKE ${'stg-cx1-inv%'} AND is_guest = TRUE`.catch(() => [])) as { id: string }[]).map((f) => f.id)
  const personas = [ALUMNA_ID, ALUMNA2_ID, ...invitados]
  await sql`UPDATE teacher_programs SET curso_id = NULL WHERE curso_id IN (SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID})`.catch(log('materias del curso'))
  await sql`DELETE FROM quiz_answers WHERE quiz_attempt_id IN (SELECT id FROM quiz_attempts WHERE user_id = ANY(${personas}))`.catch(log('respuestas'))
  await sql`DELETE FROM quiz_attempts WHERE user_id = ANY(${personas})`.catch(log('intentos'))
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ANY(${personas})`.catch(log('resultados'))
  await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${personas})`.catch(log('materias'))
  await sql`DELETE FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID}`.catch(log('cursos'))
  await sql`DELETE FROM miembros_institucion WHERE user_id = ${DOCENTE_ID}`.catch(log('membresía'))
  await sql`DELETE FROM users WHERE id = ANY(${[DOCENTE_ID, ...personas]})`.catch(log('usuarios'))
}

test.afterAll(async () => {
  try {
    await limpiar()
  } finally {
    for (const c of contextos) await c.close().catch(() => {})
  }
})

test('1 · la docente arma un curso del programa y lee su link', async ({ browser }) => {
  test.setTimeout(120_000)
  const { page } = await contextoNuevo(browser, 1366, 800)
  await entrarConId(page, DOCENTE_ID)
  await page.goto('/teacher/institucion/cursos')
  await expect(page.getByRole('heading', { name: C.docente.titulo, level: 1 })).toBeVisible({ timeout: 60_000 })
  await contenido(page).getByLabel(C.docente.crear.nombre, { exact: true }).fill(CURSO)
  await page.getByLabel(C.docente.crear.programa, { exact: true }).selectOption(String(programaId))
  await page.getByRole('button', { name: C.docente.crear.boton }).click()
  const campo = page.getByRole('textbox', { name: C.docente.link.etiqueta })
  await expect(campo).toBeVisible({ timeout: 60_000 })
  urlDelLink = new URL(await campo.inputValue()).pathname
  expect(urlDelLink).toMatch(new RegExp(`/i/${SLUG}/c/[^/]+$`))
  const sql = (await sqlPromesa)!
  const [c] = (await sql`SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} AND nombre = ${CURSO}`) as { id: number }[]
  expect(c, 'el curso quedó en la base').toBeTruthy()
  cursoId = Number(c.id)
})

test('2 · A · la invitada practica, entra con su cuenta y se suma: su materia es la misma, con lo practicado', async ({ browser }) => {
  test.skip(!cursoId, 'depende del caso 1')
  test.setTimeout(180_000)
  const { page } = await contextoNuevo(browser)
  const inv = await entrarComoInvitada(page, INVITADA_NOMBRE)
  materiaId = inv.id
  invitadaId = inv.userId
  nombreDeLaMateria = inv.nombre
  await sembrarPractica(invitadaId, materiaId, 2, nombreDeLaMateria)

  // En el MISMO contexto la cookie de invitada sigue puesta: entra con la cuenta y abre el link del curso.
  await entrarConId(page, ALUMNA_ID)
  await page.goto(urlDelLink)
  await expect(page.getByRole('heading', { name: C.sumarse.sumarte(CURSO, DOCENTE_NOMBRE), level: 1 })).toBeVisible({ timeout: 60_000 })
  await esperarHidratacion(page)
  await sinDesborde(page, 'el link del curso a 390')
  await sinGravesDeAxe(page, 'el link del curso a 390')
  const respuesta = page.waitForResponse((r) => new URL(r.url()).pathname === `/api/i/${SLUG}/cursos` && r.request().method() === 'POST', { timeout: 60_000 })
  await page.getByRole('button', { name: C.sumarse.boton }).click()
  const res = await respuesta
  expect(res.status(), 'sumarse con el traspaso hecho').toBe(200)
  expect(((await res.json()) as { traspaso?: boolean }).traspaso, 'la respuesta avisa que hubo traspaso').toBe(true)

  const sql = (await sqlPromesa)!
  const materias = (await sql`
    SELECT id, status, curso_id FROM teacher_programs WHERE user_id = ${ALUMNA_ID} AND personal = TRUE AND programa_compartido_id = ${programaId}
  `) as { id: number; status: string; curso_id: number | null }[]
  expect(materias.map((m) => Number(m.id)), 'una sola materia del programa: la que tenía la invitada').toEqual([materiaId])
  expect(materias[0].status).toBe('active')
  expect(Number(materias[0].curso_id), 'y quedó en el curso').toBe(cursoId)
  expect(materias.filter((m) => m.status === 'archived'), 'ninguna archivada').toEqual([])
  const [r] = (await sql`SELECT COUNT(*)::int AS n FROM autodidacta_resultados WHERE program_id = ${materiaId} AND user_id = ${ALUMNA_ID}`) as { n: number }[]
  expect(r.n, 'con sus 2 resultados').toBe(2)
  const [g] = (await sql`SELECT claimed_by_user_id FROM users WHERE id = ${invitadaId}`) as { claimed_by_user_id: string | null }[]
  expect(g.claimed_by_user_id, 'el invitado quedó reclamado por la cuenta').toBe(ALUMNA_ID)

  // La alumna marca la casilla de compartir.
  await page.goto(`/autodidacta/${materiaId}`)
  const casilla = page.getByRole('checkbox', { name: C.consentimiento.casilla })
  await expect(casilla).toBeVisible({ timeout: 60_000 })
  await casilla.click()
  await expect(casilla, 'la casilla queda marcada (tras el PUT)').toBeChecked({ timeout: 30_000 })
})

test('3 · la docente ve a la alumna con actividad, no «sin actividad»', async ({ browser }) => {
  test.skip(!cursoId || !materiaId, 'depende de los casos 1 y 2')
  test.setTimeout(120_000)
  const { page } = await contextoNuevo(browser, 1366, 800)
  await entrarConId(page, DOCENTE_ID)
  await page.goto(`/teacher/institucion/seguimiento?curso=${cursoId}`)
  const vista = contenido(page).locator('[data-seguimiento-del-curso]')
  await expect(vista).toBeVisible({ timeout: 60_000 })
  await expect(vista.locator('[data-comparten]')).toHaveText(S.comparten(1))
  const fila = vista.locator(`[data-alumno="${materiaId}"]:visible`)
  await expect(fila.getByRole('rowheader', { name: ALUMNA_NOMBRE })).toBeVisible()
  await expect(fila.locator('[data-tramo]')).toHaveText(S.tramos.esta_semana)
  await expect(fila.getByText(S.practicas(2))).toBeVisible()
  await sinDesborde(page, 'el seguimiento a 1366')
})

test('4 · B · de Google a la portada: «Seguí con…» muestra la materia después del refresco y el invitado queda reclamado', async ({ browser }) => {
  test.skip(!cursoId, 'depende del caso 1')
  test.setTimeout(180_000)
  const { page } = await contextoNuevo(browser)
  const inv = await entrarComoInvitada(page, INVITADA2_NOMBRE)
  materia2Id = inv.id
  invitada2Id = inv.userId
  await sembrarPractica(invitada2Id, materia2Id, 1, inv.nombre)

  await entrarConId(page, ALUMNA2_ID)
  const traspaso = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/student/guest/claim' && r.request().method() === 'POST', { timeout: 60_000 })
  await page.goto(`/i/${SLUG}`)
  expect((await traspaso).status(), 'el traspaso de la portada').toBe(200)
  const seguiCon = contenido(page).getByRole('heading', { name: PORTAL.portada.seguiCon })
  expect(await aparece(seguiCon, 30_000), '«Seguí con…» aparece después del refresco').toBe(true)
  // CX6: después del refresco la confirmación se ve junta con «Seguí con…» (la marca de sessionStorage sobrevive al refresh).
  await expect(contenido(page).getByRole('status').getByText(TRASPASO_DE_INVITADO.titulo, { exact: true })).toBeVisible()
  await expect(contenido(page).getByRole('status').getByText(TRASPASO_DE_INVITADO.detalle, { exact: true })).toBeVisible()
  await expect(contenido(page).getByRole('link', { name: new RegExp(nombreDeLaMateria.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).first()).toBeVisible()

  const sql = (await sqlPromesa)!
  const [g] = (await sql`SELECT claimed_by_user_id FROM users WHERE id = ${invitada2Id}`) as { claimed_by_user_id: string | null }[]
  expect(g.claimed_by_user_id, 'el invitado quedó reclamado por la cuenta').toBe(ALUMNA2_ID)
  const [m] = (await sql`SELECT user_id FROM teacher_programs WHERE id = ${materia2Id}`) as { user_id: string }[]
  expect(m.user_id, 'la materia pasó a la cuenta').toBe(ALUMNA2_ID)

  for (const [ancho, alto] of [[390, 844], [1280, 800]] as const) {
    await page.setViewportSize({ width: ancho, height: alto })
    await page.goto(`/i/${SLUG}`)
    await esperarHidratacion(page)
    await expect(contenido(page).getByRole('heading', { name: PORTAL.portada.seguiCon })).toBeVisible({ timeout: 30_000 })
    await sinDesborde(page, `la portada a ${ancho}`)
    await sinGravesDeAxe(page, `la portada a ${ancho}`)
  }
})

test('5 · ninguna ruta de IA se pidió', () => {
  expect(pedidosDeIA, 'rutas de IA pedidas').toEqual([])
})

test('6 · limpieza: 0 filas stg-cx1- después', async () => {
  test.skip(!miembroCreado, 'sin siembra')
  await limpiar()
  const sql = (await sqlPromesa)!
  const [u] = (await sql`SELECT COUNT(*)::int AS n FROM users WHERE id LIKE ${'stg-cx1-%'} OR name LIKE ${'stg-cx1%'}`) as { n: number }[]
  expect(u.n).toBe(0)
  const [c] = (await sql`SELECT COUNT(*)::int AS n FROM cursos_institucion WHERE nombre LIKE ${'stg-cx1%'}`) as { n: number }[]
  expect(c.n).toBe(0)
})
