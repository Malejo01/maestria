/**
 * EQE6 en el navegador (J11): «Ver como alumno» con un curso real; y, si la 089 y la 090 ya corrieron en staging, otro intento a un
 * solo alumno y el aviso de cambio de fecha (sin ellas, esos dos casos se saltean). Datos `eqe6-` creados y borrados por el spec; las
 * rutas de IA se cortan.
 *
 *   E2E_BASE=http://localhost:3410 npx playwright test e2e/eqe6-la-docente-y-el-alumno.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { CUENTA, MIS_TAREAS_ALUMNO, OTRO_INTENTO, VISTA_DEL_CURSO } from '../lib/textos'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

let sql: Sql
let suf = ''
let docentes: string[] = []
let alumnos: string[] = []
let contextos: BrowserContext[] = []

test.beforeEach(async () => {
  test.setTimeout(600_000)
  sql = await sqlDeStaging()
  suf = Date.now().toString(36)
  docentes = []
  alumnos = []
  contextos = []
})
test.afterEach(async () => {
  for (const c of contextos) await c.close().catch(() => {})
  for (const id of alumnos) await sql`DELETE FROM quiz_attempts WHERE user_id = ${id}`
  for (const id of docentes) await borrarTodo(sql, id, alumnos)
  await sql`DELETE FROM users WHERE id = ANY(${alumnos}::text[])`
})

const ANCHOS = [390, 1280] as const
const alto = (a: number) => (a === 390 ? 844 : 800)

async function contextoNuevo(browser: Browser, ancho: number) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: alto(ancho) }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(c)
  await sinPrimeraVez(c)
  for (const ia of ['**/api/explain-error', '**/api/generate-quiz', '**/api/quiz/grade-short-answer', '**/api/quiz/pista', '**/api/teacher/correcciones/*/sugerir', '**/api/ayuda/preguntar']) await c.route(ia, (r) => r.abort())
  return c
}
async function pagina(c: BrowserContext) {
  const page = await c.newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => { await b.click() })
  return page
}
async function pedir<R>(page: Page, ruta: string, data: object): Promise<R> {
  const r = await page.request.post(ruta, { data, timeout: 90_000 })
  expect(r.ok(), `${ruta}: ${r.status()} ${await r.text()}`).toBe(true)
  return (await r.json()) as R
}
async function ir(page: Page, ruta: string) {
  await page.goto(ruta, { timeout: 120_000 })
  await esperarHidratacion(page)
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
}
const plano = (s: string) => s.replace(/\s+/g, ' ').trim()
const desborde = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const captura = (page: Page, n: string) => page.screenshot({ path: `${carpetaDeCapturas('eqe')}/${n}.png` })
async function axe(page: Page, donde: string) {
  for (const tema of ['claro', 'oscuro']) {
    await page.evaluate((t) => { document.documentElement.dataset.theme = t }, tema)
    await page.waitForTimeout(700)
    let fallo = ''
    await sinViolacionesGraves(page, `${donde} (${tema})`).catch((e: Error) => { fallo = plano(e.message).slice(0, 900) })
    expect.soft(fallo, `axe ${donde} ${tema}`).toBe('')
  }
  await page.evaluate(() => { document.documentElement.dataset.theme = 'claro' })
  await page.waitForTimeout(500)
}
async function docente(browser: Browser, ancho = 1280) {
  const id = `eqe6-doc-${suf}`
  const nombre = 'eqe6 Docente Prueba'
  await crearDocente(sql, { id, nombre, modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(id)
  const page = await pagina(await contextoNuevo(browser, ancho))
  await entrarConId(page, id)
  return { id, nombre, page }
}
const temas = [{ id: 't1', name: 'Sumas' }]
async function materiaPorApi(page: Page, materia = `eqe6 Mate ${suf}`) {
  const { program } = await pedir<{ program: { id: number } }>(page, '/api/teacher/programs', {
    subjectName: materia,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })
  return { materia, programaId: program.id }
}
async function cursoPorApi(page: Page, programaId: number, nombre = `eqe6 Curso A ${suf}`) {
  return (await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: programaId, name: nombre })).classroom
}
const mc = (n: number) => ({ id: `eqe6-q${n}-${suf}`, topic: 't1', topicName: 'Sumas', question: `eqe6 ¿Cuánto es ${n} + 1?`, explanation: 'Se suman.', type: 'multiple_choice', options: [`${n + 1}`, 'cero', 'diez', 'cien'], correctAnswer: 0 })
async function guardarTarea(page: Page, programaId: number, materia: string, titulo: string) {
  const preguntas = [mc(1), mc(2)]
  const { quiz } = await pedir<{ quiz: { id: number } }>(page, '/api/teacher/quizzes', {
    teacherProgramId: programaId, title: titulo, subjectName: materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: preguntas.length, questions: preguntas,
  })
  return quiz.id
}
async function mandar(page: Page, cursoId: number, quizId: number, extra: object = {}) {
  await pedir(page, `/api/teacher/classrooms/${cursoId}/assignments`, { teacherQuizId: quizId, maxAttempts: 1, ...extra })
  const [f] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${cursoId} AND teacher_quiz_id = ${quizId}`) as { id: number }[]
  return f.id
}
async function sumarAlumna(cursoId: number) {
  const id = `eqe6-alu-${suf}`
  alumnos.push(id)
  await sql`INSERT INTO users (id, name, email, role, onboarded) VALUES (${id}, 'eqe6 Alumna Prueba', ${`${id}@example.com`}, 'ALUMNO', TRUE)`
  await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status) VALUES (${cursoId}, ${id}, 'eqe6 Alumna Prueba', TRUE, 'active')`
  return id
}
const enDias = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()

for (const ancho of ANCHOS) {
  test(`1 · a ${ancho}: «Ver como alumno» muestra las tareas del curso y no guarda nada`, async ({ browser }) => {
    const d = await docente(browser, ancho)
    const { materia, programaId } = await materiaPorApi(d.page)
    const viejo = await cursoPorApi(d.page, programaId, `eqe6 Curso A ${suf}`)
    const curso = await cursoPorApi(d.page, programaId, `eqe6 Curso B ${suf}`)
    const titulo = `eqe6 Para mirar ${suf}`
    const asignacion = await mandar(d.page, curso.id, await guardarTarea(d.page, programaId, materia, titulo))

    await ir(d.page, `/teacher/grupos/${curso.id}`)
    await contenido(d.page).getByRole('button', { name: /^Más/ }).first().click()
    await d.page.getByRole('menuitem', { name: CUENTA.verComoAlumno }).click()
    await d.page.waitForURL(/\/aulas\?curso=/, { timeout: 120_000 })
    await esperarHidratacion(d.page)
    const pantalla = contenido(d.page)
    await expect(pantalla.getByText(VISTA_DEL_CURSO.detalle(`eqe6 Curso B ${suf}`))).toBeVisible({ timeout: 60_000 })
    await expect(pantalla.getByRole('heading', { name: titulo })).toBeVisible()
    await expect(d.page.getByText(CUENTA.vistaAlumno.aviso)).toBeVisible()
    expect.soft(await desborde(d.page)).toBeLessThanOrEqual(0)
    await captura(d.page, `eqe6-1-ver-como-alumno-${ancho}`)
    await axe(d.page, `ver como alumno ${ancho}`)

    // Se rinde entera en la vista previa: no queda ni un intento ni una membresía.
    await pantalla.getByRole('button', { name: new RegExp(MIS_TAREAS_ALUMNO.empezar) }).click()
    await expect(d.page.getByText('eqe6 ¿Cuánto es 1 + 1?')).toBeVisible({ timeout: 60_000 })
    expect((await sql`SELECT 1 FROM quiz_attempts WHERE assignment_id = ${asignacion}`).length).toBe(0)
    expect((await sql`SELECT 1 FROM classroom_members WHERE classroom_id = ${curso.id} AND user_id = ${d.id}`).length).toBe(0)

    // El otro curso no tiene tareas; uno que no es suyo cae en el último de los suyos.
    await ir(d.page, `/aulas?curso=${viejo.id}`)
    await expect(contenido(d.page).getByRole('heading', { name: VISTA_DEL_CURSO.vacio.titulo })).toBeVisible({ timeout: 60_000 })
    await captura(d.page, `eqe6-1-sin-tareas-${ancho}`)
    await ir(d.page, '/aulas?curso=1')
    await expect(contenido(d.page).getByText(VISTA_DEL_CURSO.detalle(`eqe6 Curso B ${suf}`))).toBeVisible({ timeout: 60_000 })
  })
}

test('2 · otro intento a una sola alumna, y el aviso de que cambió la fecha', async ({ browser }) => {
  const [hay] = (await sql`
    SELECT to_regclass('intentos_de_mas') IS NOT NULL AS la089,
           EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'classroom_assignments' AND column_name = 'cambio_el') AS la090
  `) as { la089: boolean; la090: boolean }[]
  test.skip(!hay.la089 || !hay.la090, 'faltan la 089 o la 090 en staging')

  const d = await docente(browser)
  const { materia, programaId } = await materiaPorApi(d.page)
  const curso = await cursoPorApi(d.page, programaId)
  const alumna = await sumarAlumna(curso.id)
  const titulo = `eqe6 Rendida ${suf}`
  const asignacion = await mandar(d.page, curso.id, await guardarTarea(d.page, programaId, materia, titulo), { dueAt: enDias(2) })
  await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, total_questions, correct_answers, score, classroom_id, assignment_id, attempt_number, completed_at)
    VALUES (${alumna}, ${materia}, 'practico', 2, 1, 5, ${curso.id}, ${asignacion}, 1, NOW())
  `
  const a = await pagina(await contextoNuevo(browser, 390))
  await entrarConId(a, alumna)
  await ir(a, '/aulas')
  await expect(contenido(a).getByRole('heading', { name: titulo })).toBeVisible({ timeout: 60_000 })
  await expect(contenido(a).getByRole('button', { name: new RegExp(MIS_TAREAS_ALUMNO.volverAHacer) })).toHaveCount(0)

  await ir(d.page, `/teacher/grupos/${curso.id}?pestaña=tareas&tarea=${asignacion}`)
  await contenido(d.page).locator('[data-acciones-de-fila] button').first().click({ timeout: 90_000 })
  await d.page.getByRole('menuitem', { name: OTRO_INTENTO.accion(true) }).click()
  const dialogo = d.page.getByRole('dialog')
  await expect(dialogo).toBeVisible()
  await captura(d.page, 'eqe6-2-otro-intento-1280')
  await axe(d.page, 'otro intento')
  await dialogo.getByRole('button', { name: OTRO_INTENTO.dar }).click()
  await expect(d.page.getByText(OTRO_INTENTO.listo('eqe6 Alumna Prueba', null))).toBeVisible({ timeout: 60_000 })

  await ir(a, '/aulas')
  await expect(contenido(a).getByRole('button', { name: new RegExp(MIS_TAREAS_ALUMNO.volverAHacer) })).toBeVisible({ timeout: 60_000 })
  const cambio = await d.page.request.patch(`/api/teacher/classrooms/${curso.id}/assignments/${asignacion}`, { data: { dueAt: enDias(9) } })
  expect(cambio.ok()).toBe(true)
  const { avisos } = (await (await a.request.get('/api/avisos')).json()) as { avisos: { tipo: string; titulo: string }[] }
  expect(avisos.filter((x) => ['otroIntento', 'tareaCambio'].includes(x.tipo)).map((x) => x.tipo).sort()).toEqual(['otroIntento', 'tareaCambio'])
  await captura(a, 'eqe6-2-alumna-390')
})
