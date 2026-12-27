/**
 * EQD4 en el navegador: la entrega con la sesión vencida (EQD4.3) y «(versión anterior)» (EQD4.1). Datos `eqd5-` creados y borrados por
 * el spec. Sin IA. Los tokens de los links personales no se imprimen.
 */
import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { CUENTA, CUESTIONARIO_A_PANTALLA, DIAGNOSTICO, MIS_TAREAS_ALUMNO, PANTALLA_DE_RESULTADOS as PR } from '../lib/textos'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

const SAVE = '**/api/quiz/save-result'
const SIN_NOTA = /\/\s?10\b|\b\d de \d+ correctas|aprobad|% de aciertos/i

let sql: Sql
let suf = ''
let docentes: string[] = []
let alumnos: string[] = []
let contextos: BrowserContext[] = []
let idsAlEmpezar = 0

test.beforeAll(async () => {
  const s = await sqlDeStaging()
  const [r] = (await s`SELECT COALESCE(MAX(id), 0)::int AS n FROM ai_usage_log`) as { n: number }[]
  idsAlEmpezar = r.n
})
test.beforeEach(async () => {
  test.setTimeout(420_000)
  sql = await sqlDeStaging()
  suf = Date.now().toString(36)
  docentes = []
  alumnos = []
  contextos = []
})
test.afterEach(async () => {
  for (const c of contextos) await c.close().catch(() => {})
  for (const id of alumnos) {
    await sql`DELETE FROM student_misconceptions WHERE user_id = ${id}`
    await sql`DELETE FROM quiz_attempts WHERE user_id = ${id}`
    await sql`DELETE FROM teacher_programs WHERE user_id = ${id}`
  }
  for (const id of docentes) await borrarTodo(sql, id, alumnos)
  for (const id of alumnos) await sql`DELETE FROM users WHERE id = ${id}`
})
test.afterAll(async () => {
  const s = await sqlDeStaging()
  const filas = await s`SELECT * FROM ai_usage_log WHERE id > ${idsAlEmpezar} ORDER BY id`
  console.log(`[eqd5] ai_usage_log nuevas: ${JSON.stringify(filas)}`)
})

async function contextoNuevo(browser: Browser, ancho = 390, alto = ancho < 800 ? 844 : 800) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: alto }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(c)
  await sinPrimeraVez(c)
  for (const ia of ['**/api/explain-error', '**/api/generate-quiz', '**/api/quiz/grade-short-answer', '**/api/hint**']) await c.route(ia, (r) => r.abort())
  return c
}

async function pedir<T>(page: Page, ruta: string, data: object): Promise<T> {
  const r = await page.request.post(ruta, { data, timeout: 90_000 })
  expect(r.ok(), `${ruta}: ${r.status()} ${await r.text()}`).toBe(true)
  return (await r.json()) as T
}
async function ir(page: Page, ruta: string) {
  await page.goto(ruta, { timeout: 90_000 })
  await esperarHidratacion(page)
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
}
const archivo = (nombre: string) => `${carpetaDeCapturas('eqd')}/${nombre}.png`
const plano = (s: string) => s.replace(/\s+/g, ' ').trim()
const quieto = (page: Page) => page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))))

/** axe en claro y en oscuro; una violación se anota y el recorrido sigue. */
async function axe(page: Page, donde: string) {
  for (const tema of ['claro', 'oscuro']) {
    await page.evaluate((t) => { document.documentElement.dataset.theme = t }, tema)
    await page.waitForTimeout(400)
    await quieto(page).catch(() => {})
    let fallo = ''
    await sinViolacionesGraves(page, `${donde} (${tema})`).catch((e: Error) => { fallo = plano(e.message).slice(0, 900) })
    expect.soft(fallo, `axe ${donde} ${tema}`).toBe('')
  }
  await page.evaluate(() => { document.documentElement.dataset.theme = 'claro' })
}
const desborde = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

const temas = [{ id: 't1', name: 'Sumas' }]
const opcion = (n: number, extra: object = {}) => ({ id: `eqd5-q${n}-${suf}`, topic: 't1', topicName: 'Sumas', type: 'multiple_choice', question: `eqd5 ¿Cuánto es ${n} + ${n}?`, options: [`${n * 2}`, `${n * 2 + 1}`, `${n * 2 + 2}`, `${n * 2 + 3}`], correctAnswer: 0, explanation: 'Se suman.', ...extra })

async function escenario(browser: Browser) {
  const docenteId = `eqd5-doc-${suf}`
  await crearDocente(sql, { id: docenteId, nombre: 'eqd5 Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(docenteId)
  const page = await (await contextoNuevo(browser, 1280)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => { await b.click() })
  await entrarConId(page, docenteId)
  const materia = `eqd5 Mate ${suf}`
  const { program } = await pedir<{ program: { id: number } }>(page, '/api/teacher/programs', {
    subjectName: materia,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: program.id, name: `eqd5 Curso ${suf}` })
  return { docente: page, docenteId, materia, programaId: program.id, grupoId: classroom.id, codigo: classroom.join_code }
}
type Escenario = Awaited<ReturnType<typeof escenario>>

async function tarea(e: Escenario, titulo: string, preguntas: { id: string }[], maxAttempts = 2) {
  const { quiz } = await pedir<{ quiz: { id: number } }>(e.docente, '/api/teacher/quizzes', {
    teacherProgramId: e.programaId, title: titulo, subjectName: e.materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: preguntas.length, questions: preguntas,
  })
  await pedir(e.docente, `/api/teacher/classrooms/${e.grupoId}/assignments`, { teacherQuizId: quiz.id, maxAttempts })
  const [fila] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${e.grupoId} AND teacher_quiz_id = ${quiz.id}`) as { id: number }[]
  return { quizId: quiz.id, asignacionId: fila.id, titulo }
}
type Tarea = Awaited<ReturnType<typeof tarea>>

async function comoDiagnostico(e: Escenario, t: Tarea) {
  const [d] = (await sql`INSERT INTO diagnosticos (teacher_id, classroom_id, teacher_program_id, modo) VALUES (${e.docenteId}, ${e.grupoId}, ${e.programaId}, 'integral') RETURNING id`) as { id: number }[]
  await sql`UPDATE teacher_quizzes SET tipo = 'diagnostico', diagnostico_id = ${d.id} WHERE id = ${t.quizId}`
}

type Quien = 'cuenta' | 'invitado'
async function alumno(browser: Browser, e: Escenario, quien: Quien, apodo: string, ancho = 390, alto?: number) {
  const nombre = `eqd5 ${apodo} ${suf}`
  const contexto = await contextoNuevo(browser, ancho, alto)
  const page = await contexto.newPage()
  let id = `eqd5-al-${apodo.replace(/\W/g, '').toLowerCase()}-${suf}`
  if (quien === 'cuenta') {
    await sql`INSERT INTO users (id, email, name, role, is_onboarded, nivel, grado, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, 'ALUMNO', true, 'Secundario', '1er Año', NOW(), NOW())`
    alumnos.push(id)
    await entrarConId(page, id)
  }
  const r = await contexto.request.post('/api/classrooms/join', { data: { code: e.codigo, displayName: nombre }, timeout: 90_000 })
  expect(r.ok(), `unir: ${r.status()} ${await r.text()}`).toBe(true)
  if (quien === 'invitado') {
    id = ((await (await contexto.request.get('/api/student/viewer', { timeout: 90_000 })).json()) as { id: string }).id
    alumnos.push(id)
  }
  return { id, nombre, quien, contexto, page }
}

const capa = (page: Page) => page.getByRole('dialog', { name: CUESTIONARIO_A_PANTALLA.etiqueta })
const barra = (page: Page) => capa(page).locator('[data-quiz-action-bar]')

async function empezar(page: Page, t: Tarea) {
  await ir(page, '/aulas')
  await contenido(page).getByRole('listitem').filter({ hasText: t.titulo }).first().getByRole('button', { name: /^Empezar/ }).click()
  await abierta(page)
}
/** Un diagnóstico abre con su pantalla de «Empezar». */
async function abierta(page: Page) {
  const radio = capa(page).getByRole('radio').first()
  const boton = page.getByRole('button', { name: DIAGNOSTICO.alumno.empezar, exact: true })
  await expect(radio.or(boton).first()).toBeVisible({ timeout: 90_000 })
  if (await boton.isVisible()) await boton.click()
  await expect(radio).toBeVisible({ timeout: 60_000 })
}

/** Responde la pregunta n de total (primera opción). Con `ultimo: false` deja sin tocar el botón que termina. */
async function responder(page: Page, n: number, total: number, diagnostico = false, ultimo = true) {
  await expect(capa(page).getByText(`¿Cuánto es ${n} + ${n}?`)).toBeVisible({ timeout: 60_000 })
  await capa(page).getByRole('radio').first().click()
  if (diagnostico) {
    if (n < total || ultimo) await barra(page).getByRole('button', { name: n < total ? DIAGNOSTICO.alumno.siguiente : DIAGNOSTICO.alumno.terminar, exact: true }).click()
    return
  }
  await barra(page).getByRole('button', { name: /^Verificar/ }).click()
  const sigue = barra(page).getByRole('button', { name: n < total ? /^Siguiente/ : /^Ver resultados/ })
  await expect(sigue).toBeVisible({ timeout: 60_000 })
  if (n < total || ultimo) await sigue.click()
}

const filas = async (userId: string) => ((await sql`SELECT COUNT(*)::int AS n FROM quiz_attempts WHERE user_id = ${userId}`) as { n: number }[])[0].n
const texto = async (l: Locator) => plano(await l.innerText())

const pendientesDe = (page: Page, id: string) => page.evaluate((i) => Object.keys(localStorage).filter((k) => k.startsWith(`maestria:pendiente:${i}:`)).length, id)

/** Termina una tarea sin la cookie de la sesión y devuelve lo que se lee. */
async function terminarSinSesion(browser: Browser, quien: Quien, conCierre = false) {
  const e = await escenario(browser)
  const t = await tarea(e, `eqd5 Sesión ${suf}`, [opcion(1), opcion(2)])
  if (conCierre) await sql`UPDATE classroom_assignments SET due_at = NOW() + INTERVAL '2 days' WHERE id = ${t.asignacionId}`
  const a = await alumno(browser, e, quien, 'Ana')
  await empezar(a.page, t)
  await responder(a.page, 1, 2)
  await responder(a.page, 2, 2, false, false)
  if (quien === 'cuenta') await a.contexto.clearCookies({ name: /session-token/ })
  else await a.contexto.clearCookies()
  await barra(a.page).getByRole('button', { name: /^Ver resultados/ }).click()
  const titulo = quien === 'cuenta' ? PR.sinMandar.tarea.titulo : PR.sinMandar.invitado.titulo(true)
  await expect(capa(a.page).getByRole('heading', { name: titulo })).toBeVisible({ timeout: 90_000 })
  await a.page.waitForTimeout(3000)
  const pantalla = await texto(capa(a.page))
  const botones = await a.page.getByRole('button').or(a.page.getByRole('link')).allInnerTexts()
  console.log(`[eqd5 1] ${quien} sin sesión: ${pantalla} · botones ${JSON.stringify(botones.map(plano).filter(Boolean))}`)
  const detalle = quien === 'cuenta' ? (conCierre ? PR.sinMandar.tarea.detalleSinSesionConCierre : PR.sinMandar.tarea.detalleSinSesion) : PR.sinMandar.invitado.detalle(true, conCierre)
  expect.soft(pantalla).toContain(detalle)
  expect.soft(pantalla).not.toMatch(/No se pudo guardar|no se entregó|internet/i)
  expect(await pendientesDe(a.page, a.id), 'queda en el equipo').toBe(1)
  expect(await filas(a.id)).toBe(0)
  await axe(a.page, `sin sesión ${quien}`)
  return { e, t, a }
}

async function volverAEntrar(contexto: BrowserContext, id: string, ruta = '/aulas') {
  const page = await contexto.newPage()
  await entrarConId(page, id)
  await ir(page, ruta)
  return page
}
async function unaSolaFila(id: string) {
  await expect.poll(() => filas(id), { timeout: 60_000, message: 'se manda sola' }).toBe(1)
  await new Promise((r) => setTimeout(r, 5000))
  expect(await filas(id), 'una sola fila').toBe(1)
}

test('1a · cuenta: queda guardada, pide volver a entrar y al entrar se manda sola', async ({ browser }) => {
  const { a } = await terminarSinSesion(browser, 'cuenta')
  await a.page.screenshot({ path: archivo('e1-sesion-vencida-390') })
  const deVolver = a.page.getByRole('button', { name: 'Volver a entrar' })
  const tapado = (await deVolver.count()) === 0 ? 'no está' : await deVolver.first().click({ trial: true, timeout: 5000 }).then(() => 'se puede tocar', () => 'tapado')
  console.log(`[eqd5 1] «Volver a entrar» en los resultados: ${tapado}`)
  await capa(a.page).getByRole('button', { name: /^Continuar/ }).click()
  await a.page.waitForTimeout(5000)
  console.log(`[eqd5 1] tras Continuar: ${new URL(a.page.url()).pathname} · «Volver a entrar» visible ${await deVolver.first().isVisible().catch(() => false)} · ${(await texto(a.page.locator('body'))).slice(0, 300)}`)
  await a.page.close()
  const page = await volverAEntrar(a.contexto, a.id)
  await unaSolaFila(a.id)
  await expect.poll(() => pendientesDe(page, a.id)).toBe(0)
  console.log(`[eqd5 1] al volver: ${(await texto(contenido(page))).slice(0, 300)}`)
})

test('1b · otra cuenta en el mismo navegador: ni se guarda a su nombre ni la ve; al volver la primera se manda', async ({ browser }) => {
  const { a } = await terminarSinSesion(browser, 'cuenta')
  await a.page.close()
  const otraId = `eqd5-al-otra-${suf}`
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, nivel, grado, created_at, updated_at) VALUES (${otraId}, ${`${otraId}@staging.invalid`}, ${`eqd5 Otra ${suf}`}, 'ALUMNO', true, 'Secundario', '1er Año', NOW(), NOW())`
  alumnos.push(otraId)
  const page = await volverAEntrar(a.contexto, otraId)
  const respuestas: string[] = []
  page.on('response', (r) => { if (r.url().includes('/api/quiz/save-result')) respuestas.push(String(r.status())) })
  for (const ruta of ['/aulas', '/history']) {
    await ir(page, ruta)
    await page.waitForTimeout(8000)
    const visto = await texto(page.locator('body'))
    console.log(`[eqd5 1] otra cuenta en ${ruta}: ${visto.slice(0, 300)}`)
    expect.soft(visto).not.toContain('eqd5 Sesión')
    expect.soft(visto).not.toMatch(/guardada en este equipo|no se entregó/)
  }
  console.log(`[eqd5 1] otra cuenta, save-result: ${respuestas.join()}`)
  expect(await filas(otraId), 'a nombre de la otra, nada').toBe(0)
  expect(await filas(a.id)).toBe(0)
  expect(await pendientesDe(page, a.id), 'sigue guardada').toBe(1)
  await page.close()
  const vuelta = await volverAEntrar(a.contexto, a.id)
  await unaSolaFila(a.id)
  expect(await filas(otraId)).toBe(0)
  await expect.poll(() => pendientesDe(vuelta, a.id)).toBe(0)
})

test('1c · invitado: conserva la entrega y con su link personal se manda', async ({ browser }) => {
  const { e, a } = await terminarSinSesion(browser, 'invitado')
  await a.page.close()
  const { token } = await pedir<{ token: string }>(e.docente, '/api/teacher/links-personales', { classroomId: e.grupoId, userId: a.id })
  const page = await a.contexto.newPage()
  await page.goto(`/aula/p/${token}`, { timeout: 90_000 }).catch(() => { throw new Error('no abrió el link personal') })
  await esperarHidratacion(page)
  await unaSolaFila(a.id)
  await expect.poll(() => pendientesDe(page, a.id)).toBe(0)
  console.log(`[eqd5 1] invitado con link: ${(await texto(contenido(page))).slice(0, 300)}`)
})

test('1d · cerrar sesión a propósito borra la entrega guardada', async ({ browser }) => {
  const e = await escenario(browser)
  const t = await tarea(e, `eqd5 Cierro ${suf}`, [opcion(1), opcion(2)])
  const a = await alumno(browser, e, 'cuenta', 'Ana')
  await a.contexto.route(SAVE, (r) => r.fulfill({ status: 503, body: '{}' }))
  await empezar(a.page, t)
  await responder(a.page, 1, 2)
  await responder(a.page, 2, 2)
  await expect(capa(a.page).getByRole('heading', { name: PR.sinMandar.tarea.titulo })).toBeVisible({ timeout: 90_000 })
  expect(await pendientesDe(a.page, a.id)).toBe(1)
  await ir(a.page, '/aulas')
  await a.page.getByRole('button', { name: 'Abrir el menú de tu cuenta' }).click()
  await a.page.getByRole('menuitem', { name: CUENTA.cerrarSesion }).click()
  await expect.poll(async () => (await a.contexto.cookies()).filter((c) => c.name.includes('session-token')).length, { timeout: 60_000 }).toBe(0)
  await expect.poll(() => pendientesDe(a.page, a.id).catch(() => -1), { timeout: 30_000, message: 'se borra del equipo' }).toBe(0)
  await a.contexto.unroute(SAVE)
  await volverAEntrar(a.contexto, a.id)
  await a.page.waitForTimeout(8000)
  expect(await filas(a.id), 'no se manda después').toBe(0)
})

test('1e · con la tarea ya cerrada al volver, lo dice', async ({ browser }) => {
  const { t, a } = await terminarSinSesion(browser, 'cuenta', true)
  await a.page.close()
  await sql`UPDATE classroom_assignments SET opens_at = NOW() - INTERVAL '3 days', due_at = NOW() - INTERVAL '1 hour' WHERE id = ${t.asignacionId}`
  const page = await volverAEntrar(a.contexto, a.id)
  await page.waitForTimeout(10_000)
  const visto = await texto(contenido(page))
  console.log(`[eqd5 1] cerrada al volver: ${visto.slice(0, 500)}`)
  expect.soft(visto).toMatch(/no se guardó: la tarea ya venció/)
  expect.soft(visto).toContain(t.titulo)
  expect(await filas(a.id)).toBe(0)
  await page.screenshot({ path: archivo('e1-cerrada-al-volver-390') })
  await axe(page, 'cerrada al volver')
})

test('3 · «(versión anterior)»: el alumno no la lee y la docente sí', async ({ browser }) => {
  const e = await escenario(browser)
  const base = `eqd5 Fracciones ${suf}`
  const marcado = `${base} (versión anterior)`
  const { quiz } = await pedir<{ quiz: { id: number } }>(e.docente, '/api/teacher/quizzes', { teacherProgramId: e.programaId, title: base, subjectName: e.materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: 2, questions: [opcion(1), opcion(2)] })
  await sql`UPDATE teacher_quizzes SET title = ${marcado} WHERE id = ${quiz.id}`
  const a = await alumno(browser, e, 'cuenta', 'Vera')
  await pedir(e.docente, `/api/teacher/classrooms/${e.grupoId}/assignments`, { teacherQuizId: quiz.id, maxAttempts: 2 })
  const { page } = a
  const sinMarca = async (donde: string, l: Locator = page.locator('body')) => {
    await page.waitForTimeout(1500)
    const visto = `${await l.innerText()} ${(await l.evaluate((el) => [...el.querySelectorAll('[aria-label], [title]')].map((x) => `${x.getAttribute('aria-label') ?? ''} ${x.getAttribute('title') ?? ''}`).join(' ')))}`
    expect.soft(visto, donde).not.toContain('versión anterior')
    console.log(`[eqd5 3] ${donde}: nombra la tarea ${visto.includes(base)} · marca ${visto.includes('versión anterior')}`)
  }
  await ir(page, '/aulas')
  await expect(contenido(page).getByText(base).first()).toBeVisible({ timeout: 60_000 })
  await sinMarca('Mis tareas')
  await page.getByRole('button', { name: /^Avisos/ }).click()
  await expect(page.getByText(base).last()).toBeVisible({ timeout: 30_000 })
  await sinMarca('campanita')
  await page.keyboard.press('Escape')
  await contenido(page).getByRole('button', { name: /^Empezar/ }).first().click()
  await abierta(page)
  await sinMarca('cuestionario')
  await responder(page, 1, 2)
  await responder(page, 2, 2)
  await expect(capa(page).getByText('2 de 2 correctas')).toBeVisible({ timeout: 60_000 })
  await sinMarca('resultados')
  await ir(page, '/history')
  await expect(contenido(page).locator('[data-intento]').first()).toBeVisible({ timeout: 60_000 })
  await sinMarca('Mi progreso')
  await contenido(page).locator('[data-intento]').first().click()
  await sinMarca('Mi progreso, intento abierto')
  await ir(page, '/aulas')
  await sinMarca('Mis tareas, hecha')

  const docente = await (await contextoNuevo(browser, 1280)).newPage()
  await entrarConId(docente, e.docenteId)
  await ir(docente, '/teacher?seccion=tareas')
  await expect.soft(docente.getByText(marcado).first(), 'la docente ve la marca').toBeVisible({ timeout: 60_000 })
})
