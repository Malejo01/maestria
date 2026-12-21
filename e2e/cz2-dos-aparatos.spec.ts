import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { CONSENTIMIENTO_CURSO_VERSION } from '../lib/cursos-institucion'
import { AUTODIDACTA, SEGUIMIENTO_CURSO as S } from '../lib/textos'

/**
 * CZ2 · Lo que la alumna practicó en otro aparato llega a la materia de su cuenta, y se puede deshacer. Sin IA (USD 0).
 * docs/tandas/tanda-cz-2026-12-21.md, «CZ2». NECESITA LA 079 CORRIDA EN STAGING (`npx tsx scripts/run-migration-079.ts --env=staging`)
 * y el traspaso de CZ1 integrado. Sin la 079 el caso 1 avisa y se salta.
 *
 *   A. La cuenta tiene una materia del programa en un curso de una docente (comparte con la versión vigente, 2 resultados). Una
 *      invitada con el MISMO nombre practicó la materia del mismo programa en otro aparato (1 resultado). En la compu (1280), con
 *      la cookie de invitada, entra la cuenta: la portada hace el traspaso sin preguntar. La materia de la cuenta queda con 3
 *      resultados (uno con `movido_de` = la de la invitada); la de la invitada queda archivada, de la cuenta y vacía.
 *   B. La alumna ve la materia una sola vez y «Archivadas» no la nombra; la docente ve la alumna con 3 prácticas.
 *   C. Dos traspasos en paralelo de otra invitada igual: ningún 500 y el mismo conteo que con uno.
 *   D. Deshacer: el UPDATE del comentario de la 079, sobre las filas `stg-cz2-`, deja 2 y 1.
 *   E. 390 y 1280 sin desborde ni axe grave; IA en 0; limpieza: 0 filas `stg-cz2-`.
 *
 *   E2E_BASE=http://localhost:3100 node scripts/qa/regresion-sin-ia.mjs --solo=cz2-dos-aparatos
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const SLUG = 'instituto-demo'
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-cz2-docente-${SUFIJO}`
const ALUMNA_ID = `stg-cz2-alumna-${SUFIJO}`
const ALUMNA2_ID = `stg-cz2-alumna2-${SUFIJO}`
const DOCENTE_NOMBRE = `Docente Cz Ficticia ${SUFIJO}`
const NOMBRE = 'Lara Cz Ficticia'
const NOMBRE2 = `Lara Cz Dos ${SUFIJO}`
const CURSO = `stg-cz2 Curso ${SUFIJO}`
const MATERIA_DEL_PORTAL = 'Didáctica de la Matemática'
const GRAVES = new Set(['serious', 'critical'])
const IA = /\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/

const pedidosDeIA: string[] = []
const sqlPromesa = sqlDeStaging().catch(() => undefined)
const contextos: BrowserContext[] = []
const invitadosCreados: string[] = []

let hay079 = false
let institucionId = 0
let programaId = 0
let temaDelPrograma = 'Tema'
let cursoId = 0
let miembroCreado = false
let materiaCuenta = 0
let materiaInvitada = 0
let invitadaId = ''
let materiaCuenta2 = 0
let materiaInvitada2 = 0
let invitada2Id = ''
let contextoDeLaCompu: { ctx: BrowserContext; page: Page } | undefined

async function contextoNuevo(browser: Browser, ancho: number, alto: number): Promise<{ ctx: BrowserContext; page: Page }> {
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

/** El otro aparato: una invitada entra al portal, abre la materia del programa y practica (se siembra 1 resultado). */
async function invitadaPractica(page: Page, nombre: string): Promise<{ id: number; userId: string }> {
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
  const [m] = (await sql`SELECT user_id, programa_compartido_id FROM teacher_programs WHERE id = ${id}`) as { user_id: string; programa_compartido_id: number }[]
  expect(Number(m.programa_compartido_id), 'la materia del portal es la del programa').toBe(programaId)
  invitadosCreados.push(m.user_id)
  await sembrarResultados(m.user_id, id, 1)
  return { id, userId: m.user_id }
}

async function sembrarResultados(userId: string, materia: number, cuantos: number) {
  const sql = (await sqlPromesa)!
  const por = JSON.stringify([{ tema: temaDelPrograma, correctas: 2, total: 3 }])
  for (let i = 0; i < cuantos; i++) {
    await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${userId}, ${materia}, 'practica', ${por}::jsonb, NOW() - ${`${i + 1} hours`}::interval)`
  }
}

/** La materia de la cuenta: del mismo programa, en el curso, compartiendo con la versión vigente, con 2 resultados. */
async function materiaDeLaCuenta(userId: string, nombre: string): Promise<number> {
  const sql = (await sqlPromesa)!
  const [m] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal, fecha_examen,
                                  programa_compartido_id, curso_id, compartir_con_profe, compartido_en, consentimiento_version, created_at, updated_at)
    SELECT ${userId}, pc.nombre, 'book-open', 'teal', '{}'::jsonb, pc.temario, 'Superior', 'upload', 'active', TRUE, CURRENT_DATE + 30,
           pc.id, ${cursoId}, TRUE, NOW(), ${CONSENTIMIENTO_CURSO_VERSION}, NOW(), NOW()
    FROM programas_compartidos pc WHERE pc.id = ${programaId}
    RETURNING id
  `) as { id: number }[]
  void nombre
  await sembrarResultados(userId, Number(m.id), 2)
  return Number(m.id)
}

async function limpiar() {
  const sql = await sqlPromesa
  if (!sql) return
  const log = (que: string) => (e: unknown) => console.log(`[cz2] limpieza de ${que}:`, String(e).slice(0, 160))
  const claimed = ((await sql`SELECT id FROM users WHERE claimed_by_user_id IN (${ALUMNA_ID}, ${ALUMNA2_ID})`.catch(() => [])) as { id: string }[]).map((f) => f.id)
  const personas = [ALUMNA_ID, ALUMNA2_ID, ...invitadosCreados, ...claimed]
  await sql`UPDATE teacher_programs SET curso_id = NULL WHERE curso_id IN (SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID})`.catch(log('materias del curso'))
  await sql`DELETE FROM quiz_answers WHERE quiz_attempt_id IN (SELECT id FROM quiz_attempts WHERE user_id = ANY(${personas}))`.catch(log('respuestas'))
  await sql`DELETE FROM quiz_attempts WHERE user_id = ANY(${personas})`.catch(log('intentos'))
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ANY(${personas})`.catch(log('resultados'))
  await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${personas})`.catch(log('materias'))
  await sql`DELETE FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID}`.catch(log('cursos'))
  await sql`DELETE FROM miembros_institucion WHERE user_id = ${DOCENTE_ID}`.catch(log('membresía'))
  await sql`DELETE FROM users WHERE id = ANY(${[DOCENTE_ID, ...personas]})`.catch(log('usuarios'))
}

test.beforeAll(async () => {
  const sql = await sqlPromesa
  if (!sql) return
  const columna = (await sql`
    SELECT 1 AS hay FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'autodidacta_resultados' AND column_name = 'movido_de'
  `) as unknown[]
  hay079 = columna.length > 0
  if (!hay079) return
  const [inst] = (await sql`SELECT id FROM instituciones WHERE slug = ${SLUG}`) as { id: number }[]
  if (!inst) throw new Error('No está el «Instituto Demo» en staging (scripts/seed-staging-instituto-demo.ts)')
  institucionId = Number(inst.id)
  const [prog] = (await sql`
    SELECT id, temario FROM programas_compartidos
    WHERE institucion_id = ${institucionId} AND nivel = 'Superior' AND estado = 'publicado' AND nombre = ${MATERIA_DEL_PORTAL} LIMIT 1
  `) as { id: number; temario: { topics?: { name?: string }[] }[] }[]
  if (!prog) throw new Error(`No hay un programa Superior publicado «${MATERIA_DEL_PORTAL}» en el instituto de staging`)
  programaId = Number(prog.id)
  temaDelPrograma = (Array.isArray(prog.temario) ? prog.temario : []).flatMap((u) => (u.topics ?? []).map((t) => t.name ?? '')).find(Boolean) ?? temaDelPrograma

  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at) VALUES
      (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, ${DOCENTE_NOMBRE}, 'DOCENTE', true, 'curso', NOW(), NOW()),
      (${ALUMNA_ID}, ${`${ALUMNA_ID}@staging.invalid`}, ${NOMBRE}, NULL, true, NULL, NOW(), NOW()),
      (${ALUMNA2_ID}, ${`${ALUMNA2_ID}@staging.invalid`}, ${NOMBRE2}, NULL, true, NULL, NOW(), NOW())
  `
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${institucionId}, ${DOCENTE_ID}, 'docente')`
  miembroCreado = true
  const [c] = (await sql`
    INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre) VALUES (${institucionId}, ${DOCENTE_ID}, ${programaId}, ${CURSO}) RETURNING id
  `) as { id: number }[]
  cursoId = Number(c.id)
})

test.afterAll(async () => {
  try {
    await limpiar()
  } finally {
    for (const c of contextos) await c.close().catch(() => {})
  }
})

test('1 · A · la compu: entra la cuenta con la cookie de la invitada y lo practicado en el otro aparato se junta', async ({ browser }) => {
  test.skip(!hay079, 'falta la 079 en staging: npx tsx scripts/run-migration-079.ts --env=staging')
  test.setTimeout(240_000)
  materiaCuenta = await materiaDeLaCuenta(ALUMNA_ID, NOMBRE)
  const compu = await contextoNuevo(browser, 1280, 800)
  contextoDeLaCompu = compu
  const inv = await invitadaPractica(compu.page, NOMBRE)
  materiaInvitada = inv.id
  invitadaId = inv.userId

  // En el MISMO contexto la cookie de invitada sigue: entra la cuenta y la portada hace el traspaso sin preguntar.
  await entrarConId(compu.page, ALUMNA_ID)
  const traspaso = compu.page.waitForResponse((r) => new URL(r.url()).pathname === '/api/student/guest/claim' && r.request().method() === 'POST', { timeout: 60_000 })
  await compu.page.goto(`/i/${SLUG}`)
  expect((await traspaso).status(), 'el traspaso de la portada').toBe(200)

  const sql = (await sqlPromesa)!
  const resultados = (await sql`
    SELECT id, user_id, movido_de FROM autodidacta_resultados WHERE program_id = ${materiaCuenta}
  `) as { id: number; user_id: string; movido_de: number | null }[]
  expect(resultados, 'la materia de la cuenta tiene sus 2 resultados y el 1 del otro aparato').toHaveLength(3)
  expect(resultados.every((r) => r.user_id === ALUMNA_ID), 'todos son de la cuenta').toBe(true)
  expect(resultados.filter((r) => Number(r.movido_de) === materiaInvitada), 'uno solo viene de la materia de la invitada').toHaveLength(1)
  expect(resultados.filter((r) => r.movido_de === null)).toHaveLength(2)

  const [dup] = (await sql`SELECT user_id, status, personal FROM teacher_programs WHERE id = ${materiaInvitada}`) as { user_id: string; status: string; personal: boolean }[]
  expect(dup.user_id, 'la duplicada pasó a la cuenta').toBe(ALUMNA_ID)
  expect(dup.status, 'y quedó archivada').toBe('archived')
  const [vacia] = (await sql`SELECT COUNT(*)::int AS n FROM autodidacta_resultados WHERE program_id = ${materiaInvitada}`) as { n: number }[]
  expect(vacia.n, 'vacía').toBe(0)
  const [g] = (await sql`SELECT claimed_by_user_id FROM users WHERE id = ${invitadaId}`) as { claimed_by_user_id: string | null }[]
  expect(g.claimed_by_user_id).toBe(ALUMNA_ID)
})

test('2 · B · la alumna ve una sola materia y «Archivadas» sin fantasmas, a 1280 y a 390', async () => {
  test.skip(!contextoDeLaCompu || !materiaInvitada, 'depende del caso 1')
  test.setTimeout(120_000)
  const { page } = contextoDeLaCompu!
  for (const [ancho, alto] of [[1280, 800], [390, 844]] as const) {
    await page.setViewportSize({ width: ancho, height: alto })
    await page.goto('/autodidacta')
    await esperarHidratacion(page)
    await expect(contenido(page).locator(`a[href="/autodidacta/${materiaCuenta}"]`).first()).toBeVisible({ timeout: 60_000 })
    expect(await contenido(page).locator(`a[href="/autodidacta/${materiaCuenta}"]`).count(), `la materia, una sola vez a ${ancho}`).toBe(1)
    expect(await contenido(page).locator(`a[href="/autodidacta/${materiaInvitada}"]`).count(), 'la duplicada vacía no se lista').toBe(0)
    // Después de ver la lista de la materia (señal positiva), «Archivadas» no la nombra de nuevo.
    await expect(contenido(page).getByText(AUTODIDACTA.archivadas.titulo)).toHaveCount(0)
    await sinDesborde(page, `/autodidacta a ${ancho}`)
    await sinGravesDeAxe(page, `/autodidacta a ${ancho}`)
  }
  const respuesta = await page.goto(`/autodidacta/${materiaCuenta}`)
  expect(respuesta?.status(), 'la materia abre').toBe(200)
  await esperarHidratacion(page)
  await sinDesborde(page, 'la materia a 390')
})

test('3 · B · la docente ve a la alumna con las 3 prácticas', async ({ browser }) => {
  test.skip(!materiaCuenta || !materiaInvitada, 'depende del caso 1')
  test.setTimeout(120_000)
  const { page } = await contextoNuevo(browser, 1280, 800)
  await entrarConId(page, DOCENTE_ID)
  await page.goto(`/teacher/institucion/seguimiento?curso=${cursoId}`)
  const vista = contenido(page).locator('[data-seguimiento-del-curso]')
  await expect(vista).toBeVisible({ timeout: 60_000 })
  await expect(vista.locator('[data-comparten]')).toHaveText(S.comparten(1))
  const fila = vista.locator(`[data-alumno="${materiaCuenta}"]:visible`)
  await expect(fila.getByRole('rowheader', { name: NOMBRE })).toBeVisible()
  await expect(fila.getByText(S.practicas(3))).toBeVisible()
  await sinDesborde(page, 'el seguimiento a 1280')
  await sinGravesDeAxe(page, 'el seguimiento a 1280')
})

test('4 · C · dos traspasos a la vez: ningún 500 y ningún resultado duplicado', async ({ browser }) => {
  test.skip(!hay079 || !materiaCuenta, 'depende del caso 1')
  test.setTimeout(240_000)
  materiaCuenta2 = await materiaDeLaCuenta(ALUMNA2_ID, NOMBRE2)
  const celular = await contextoNuevo(browser, 390, 844)
  const inv = await invitadaPractica(celular.page, NOMBRE2)
  materiaInvitada2 = inv.id
  invitada2Id = inv.userId
  await entrarConId(celular.page, ALUMNA2_ID)
  const [a, b] = await Promise.all([
    celular.ctx.request.post('/api/student/guest/claim'),
    celular.ctx.request.post('/api/student/guest/claim'),
  ])
  expect(a.status(), 'el primer traspaso').toBeLessThan(500)
  expect(b.status(), 'el segundo traspaso').toBeLessThan(500)
  const sql = (await sqlPromesa)!
  const [n] = (await sql`SELECT COUNT(*)::int AS n FROM autodidacta_resultados WHERE program_id = ${materiaCuenta2}`) as { n: number }[]
  expect(n.n, 'el mismo conteo que con un traspaso: 2 + 1').toBe(3)
  const [m] = (await sql`SELECT COUNT(*)::int AS n FROM autodidacta_resultados WHERE program_id = ${materiaCuenta2} AND movido_de = ${materiaInvitada2}`) as { n: number }[]
  expect(m.n, 'y uno solo viene de la duplicada').toBe(1)
  expect(invitada2Id).toBeTruthy()
})

test('5 · D · deshacer: el UPDATE del comentario de la 079 deja 2 en la materia de la cuenta y 1 en la archivada', async () => {
  test.skip(!materiaCuenta || !materiaInvitada, 'depende del caso 1')
  const sql = (await sqlPromesa)!
  const personas = [ALUMNA_ID, ALUMNA2_ID]
  await sql`UPDATE autodidacta_resultados SET program_id = movido_de, movido_de = NULL WHERE movido_de IS NOT NULL AND user_id = ANY(${personas})`
  const [cuenta] = (await sql`SELECT COUNT(*)::int AS n FROM autodidacta_resultados WHERE program_id = ${materiaCuenta}`) as { n: number }[]
  const [archivada] = (await sql`SELECT COUNT(*)::int AS n FROM autodidacta_resultados WHERE program_id = ${materiaInvitada}`) as { n: number }[]
  expect(cuenta.n, 'la materia de la cuenta vuelve a sus 2').toBe(2)
  expect(archivada.n, 'la archivada vuelve a su 1').toBe(1)
  const [marcadas] = (await sql`SELECT COUNT(*)::int AS n FROM autodidacta_resultados WHERE movido_de IS NOT NULL AND user_id = ANY(${personas})`) as { n: number }[]
  expect(marcadas.n).toBe(0)
})

test('6 · ninguna ruta de IA se pidió', () => {
  expect(pedidosDeIA, 'rutas de IA pedidas').toEqual([])
})

test('7 · limpieza: 0 filas stg-cz2- después', async () => {
  test.skip(!hay079 && !miembroCreado, 'sin siembra')
  await limpiar()
  const sql = (await sqlPromesa)!
  const [u] = (await sql`SELECT COUNT(*)::int AS n FROM users WHERE id LIKE ${'stg-cz2-%'}`) as { n: number }[]
  expect(u.n).toBe(0)
  const [c] = (await sql`SELECT COUNT(*)::int AS n FROM cursos_institucion WHERE nombre LIKE ${'stg-cz2%'}`) as { n: number }[]
  expect(c.n).toBe(0)
})
