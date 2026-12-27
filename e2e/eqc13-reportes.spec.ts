/**
 * EQC13.2 y 13.3 · Los reportes de una pregunta, contra la base de verdad: el reporte entra con sus vínculos (la consulta
 * al guardar solo estaba probada con la base simulada), la docente los marca con «Ya la revisé», a quien reportó no se le
 * promete una corrección, y a quien sacaron del grupo no se le dice «todavía».
 *
 * Sin IA ni mails: preguntas de opción múltiple, intentos escritos por SQL y la explicación cortada.
 *
 *   E2E_BASE=http://localhost:3400 npx playwright test e2e/eqc13-reportes.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { ACCIONES_DE_CUESTIONARIO, CUESTIONARIO_A_PANTALLA, ETIQUETAS_ACCESIBLES, REPORTAR, REPORTES_DEL_GRUPO } from '../lib/textos'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

let sql: Sql
let suf = ''
let docentes: string[] = []
let alumnos: string[] = []
let contextos: BrowserContext[] = []

test.beforeEach(async () => {
  test.setTimeout(300_000)
  sql = await sqlDeStaging()
  suf = Date.now().toString(36)
  docentes = []
  alumnos = []
  contextos = []
})

test.afterEach(async () => {
  for (const c of contextos) await c.close().catch(() => {})
  // Antes que las personas: al borrarlas, el reporte queda sin dueño y ya no se lo encuentra.
  for (const id of [...alumnos, ...docentes]) await sql`DELETE FROM feedback_reports WHERE user_id = ${id}`
  for (const id of docentes) await borrarTodo(sql, id, alumnos)
})

async function contextoNuevo(browser: Browser) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(c)
  await sinPrimeraVez(c)
  await c.route('**/api/explain-error', (ruta) => ruta.abort())
  return c
}

async function pedir<T>(page: Page, ruta: string, data: object): Promise<T> {
  const r = await page.request.post(ruta, { data, timeout: 90_000 })
  expect(r.ok(), `${ruta}: ${r.status()} ${await r.text()}`).toBe(true)
  return (await r.json()) as T
}

const temas = [{ id: 't1', name: 'Sumas' }]
const preguntas = () => [1, 2, 3].map((n) => ({ id: `eqc13r-q${n}-${suf}`, topic: 't1', topicName: 'Sumas', type: 'multiple_choice', question: `¿Cuánto es ${n} + ${n}?`, options: [`${n * 2}`, `${n * 2 + 1}`, `${n * 2 + 2}`, `${n * 2 + 3}`], correctAnswer: 0, explanation: 'Se suman.' }))

/** Docente de curso con su grupo y una tarea mandada. `n` distingue a una segunda docente. */
async function escenario(browser: Browser, n = 1) {
  const docenteId = `eqc13r-doc${n}-${suf}`
  await crearDocente(sql, { id: docenteId, nombre: `eqc13r Docente Prueba ${n}`, modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(docenteId)
  const page = await (await contextoNuevo(browser)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => {
    await b.click()
  })
  await entrarConId(page, docenteId)
  const materia = `eqc13r Matemática ${n} ${suf}`
  const { program } = await pedir<{ program: { id: number } }>(page, '/api/teacher/programs', {
    subjectName: materia,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: program.id, name: `eqc13r Curso ${n} ${suf}` })
  const titulo = `eqc13r Guía ${n} ${suf}`
  const { quiz } = await pedir<{ quiz: { id: number } }>(page, '/api/teacher/quizzes', {
    teacherProgramId: program.id, title: titulo, subjectName: materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: 3, questions: preguntas(),
  })
  await pedir(page, `/api/teacher/classrooms/${classroom.id}/assignments`, { teacherQuizId: quiz.id, maxAttempts: 2 })
  const [fila] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${classroom.id} AND teacher_quiz_id = ${quiz.id}`) as { id: number }[]
  return { docente: page, docenteId, materia, grupoId: classroom.id, codigo: classroom.join_code, quizId: quiz.id, tareaId: fila.id, titulo }
}
type Escenario = Awaited<ReturnType<typeof escenario>>

async function unir(contexto: BrowserContext, e: Escenario, nombre: string) {
  const r = await contexto.request.post('/api/classrooms/join', { data: { code: e.codigo, displayName: nombre }, timeout: 90_000 })
  expect(r.ok(), `unir: ${r.status()} ${await r.text()}`).toBe(true)
}

/** Un alumno invitado o con cuenta, con su celular; con `e`, ya en el grupo. */
async function alumno(browser: Browser, e: Escenario | null, nombre: string, cuenta: boolean) {
  const contexto = await contextoNuevo(browser)
  const page = await contexto.newPage()
  const completo = `eqc13r ${nombre} ${suf}`
  let id = ''
  if (cuenta) {
    id = `eqc13r-al-${nombre.toLowerCase()}-${suf}`
    await sql`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${completo}, 'ALUMNO', true, NOW(), NOW())`
    alumnos.push(id)
    await entrarConId(page, id)
    if (e) await unir(contexto, e, completo)
  } else {
    await unir(contexto, e!, completo)
    id = ((await (await contexto.request.get('/api/student/viewer', { timeout: 90_000 })).json()) as { id: string }).id
    alumnos.push(id)
  }
  return { id, contexto, page, nombre: completo }
}

async function ir(page: Page, ruta: string) {
  await page.goto(ruta, { timeout: 90_000 })
  await esperarHidratacion(page)
  await page.waitForLoadState('networkidle').catch(() => {})
}

const capa = (page: Page) => page.getByRole('dialog', { name: CUESTIONARIO_A_PANTALLA.etiqueta })

async function empezar(page: Page, e: Escenario) {
  await ir(page, '/aulas')
  await contenido(page).getByRole('listitem').filter({ hasText: e.titulo }).first().getByRole('button', { name: 'Empezar tarea' }).click()
  await expect(capa(page).getByRole('radio').first()).toBeVisible({ timeout: 90_000 })
}

/** Reporta desde adentro del cuestionario abierto. */
async function reportar(page: Page, texto: string) {
  await capa(page).getByRole('button', { name: REPORTAR.abrir }).click()
  await page.getByRole('textbox', { name: ETIQUETAS_ACCESIBLES.descripcionDelProblema, exact: true }).fill(texto)
  const respuesta = page.waitForResponse((r) => r.url().endsWith('/api/feedback') && r.request().method() === 'POST', { timeout: 90_000 })
  await page.getByRole('button', { name: 'Enviar reporte', exact: true }).click()
  const r = await respuesta
  expect(r.status(), await r.text()).toBe(200)
  await expect(page.getByText('Gracias. Quedó registrado.')).toBeVisible()
}

type Fila = { id: number; status: string; teacher_quiz_id: number | null; assignment_id: number | null; classroom_id: number | null; question_index: number | null; resuelto_el: Date | null }
const reportesDe = async (userId: string) => (await sql`SELECT id, status, teacher_quiz_id, assignment_id, classroom_id, question_index, resuelto_el FROM feedback_reports WHERE user_id = ${userId} ORDER BY id`) as Fila[]

async function abreElReporte(page: Page, id: number, texto: string, titulo: string) {
  await ir(page, `/reportes/${id}`)
  await expect(contenido(page)).toContainText(texto, { timeout: 60_000 })
  await expect(contenido(page)).toContainText(`«${titulo}»`)
}

/** Un reporte por la API, con los vínculos que se digan. */
async function reportarPorApi(page: Page, texto: string, vinculos: { teacherQuizId?: number; assignmentId?: number; classroomId?: number; questionIndex?: number }) {
  const r = await page.request.post('/api/feedback', { data: { description: texto, pathname: '/aulas', ...vinculos }, timeout: 90_000 })
  expect(r.status(), await r.text()).toBe(200)
  return ((await r.json()) as { id: number }).id
}
const vinculosDe = (e: Escenario) => ({ teacherQuizId: e.quizId, assignmentId: e.tareaId, classroomId: e.grupoId, questionIndex: 0 })

test('a · reportan una alumna con cuenta, un invitado y la docente desde la vista previa: entra con sus vínculos', async ({ browser }) => {
  const e = await escenario(browser)
  for (const cuenta of [true, false]) {
    const quien = cuenta ? 'con cuenta' : 'invitado'
    const a = await alumno(browser, e, cuenta ? 'Cuenta' : 'Invitado', cuenta)
    const texto = `eqc13r reporte ${quien} ${suf}`
    await empezar(a.page, e)
    await reportar(a.page, texto)
    const filas = await reportesDe(a.id)
    console.log(`[eqc13r a] ${quien}: ${JSON.stringify(filas)} (tarea ${e.quizId}, asignación ${e.tareaId}, grupo ${e.grupoId})`)
    expect(filas).toHaveLength(1)
    expect(filas[0]).toMatchObject({ teacher_quiz_id: e.quizId, assignment_id: e.tareaId, classroom_id: e.grupoId, question_index: 0, status: 'nuevo', resuelto_el: null })
    await abreElReporte(a.page, filas[0].id, texto, e.titulo)
  }

  const page = e.docente
  const texto = `eqc13r reporte de la docente ${suf}`
  await ir(page, '/teacher?seccion=tareas')
  await contenido(page).getByRole('button', { name: new RegExp(`^Más acciones de ${e.titulo}`) }).click({ timeout: 90_000 })
  await page.getByRole('menuitem', { name: ACCIONES_DE_CUESTIONARIO.nombre.verComoAlumno, exact: true }).click()
  await expect(capa(page).getByRole('button', { name: REPORTAR.abrir })).toBeVisible({ timeout: 90_000 })
  await reportar(page, texto)
  const filas = await reportesDe(e.docenteId)
  console.log(`[eqc13r a] docente en vista previa: ${JSON.stringify(filas)}`)
  expect(filas).toHaveLength(1)
  expect(filas[0]).toMatchObject({ teacher_quiz_id: e.quizId, question_index: 0 })
  await abreElReporte(page, filas[0].id, texto, e.titulo)
})

test('b · la tarea pasó a una copia mientras la hacía: el reporte entra igual', async ({ browser }) => {
  const e = await escenario(browser)
  const otro = await alumno(browser, e, 'Rindio', false)
  await sql`INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
    VALUES (${otro.id}, ${e.materia}, 'practico', ARRAY['Sumas'], 3, 3, 0, 10, true, NOW() - INTERVAL '1 hour', ${e.grupoId}, ${e.tareaId})`
  const a = await alumno(browser, e, 'Haciendo', true)
  await empezar(a.page, e)

  const [q1, q2, q3] = preguntas()
  const r = await e.docente.request.patch(`/api/teacher/quizzes/${e.quizId}`, { data: { questions: [{ ...q1, question: '¿Cuánto da 1 + 1?' }, q2, q3], strategy: 'copy' }, timeout: 90_000 })
  expect(r.ok(), `${r.status()} ${await r.text()}`).toBe(true)
  const [asignacion] = (await sql`SELECT teacher_quiz_id FROM classroom_assignments WHERE id = ${e.tareaId}`) as { teacher_quiz_id: number }[]
  expect(asignacion.teacher_quiz_id, 'la asignación pasó a la copia').not.toBe(e.quizId)

  const texto = `eqc13r reporte con la tarea ya copiada ${suf}`
  await reportar(a.page, texto)
  const filas = await reportesDe(a.id)
  console.log(`[eqc13r b] ${JSON.stringify(filas)} (original ${e.quizId}, copia ${asignacion.teacher_quiz_id})`)
  expect(filas).toHaveLength(1)
  expect(filas[0]).toMatchObject({ teacher_quiz_id: e.quizId, assignment_id: e.tareaId, classroom_id: e.grupoId })
  await abreElReporte(a.page, filas[0].id, texto, e.titulo)
  await expect(contenido(a.page)).not.toContainText('versión anterior')
})

test('c · con vínculos que no son de quien reporta, entra sin ellos', async ({ browser }) => {
  const mia = await escenario(browser, 1)
  const ajena = await escenario(browser, 2)
  const a = await alumno(browser, mia, 'Curioso', true)
  const casos = [
    { quien: 'alumno con todo ajeno', page: a.page, userId: a.id, vinculos: vinculosDe(ajena), queda: { teacher_quiz_id: null, assignment_id: null, classroom_id: null } },
    { quien: 'alumno con su asignación y un cuestionario ajeno', page: a.page, userId: a.id, vinculos: { ...vinculosDe(mia), teacherQuizId: ajena.quizId }, queda: { teacher_quiz_id: null, assignment_id: mia.tareaId, classroom_id: mia.grupoId } },
    { quien: 'alumno con ids que no existen', page: a.page, userId: a.id, vinculos: { teacherQuizId: 2147483000, assignmentId: 2147483000, classroomId: 2147483000, questionIndex: 0 }, queda: { teacher_quiz_id: null, assignment_id: null, classroom_id: null } },
    { quien: 'docente con lo de otra', page: mia.docente, userId: mia.docenteId, vinculos: vinculosDe(ajena), queda: { teacher_quiz_id: null, assignment_id: null, classroom_id: null } },
  ]
  for (const c of casos) {
    const texto = `eqc13r ${c.quien} ${suf}`
    const id = await reportarPorApi(c.page, texto, c.vinculos)
    const fila = (await reportesDe(c.userId)).find((f) => f.id === id)!
    console.log(`[eqc13r c] ${c.quien}: ${JSON.stringify(fila)}`)
    expect(fila, c.quien).toMatchObject({ ...c.queda, question_index: 0 })
    await ir(c.page, `/reportes/${id}`)
    await expect(contenido(c.page)).toContainText(texto, { timeout: 60_000 })
    await expect(c.page.locator('body')).not.toContainText(ajena.titulo)
  }
})

test('d · «Ya la revisé»: sale sin recargar, el foco sigue, se anuncia, y el que ya no está no se reintenta', async ({ browser }) => {
  const e = await escenario(browser)
  const a = await alumno(browser, e, 'Reporta', false)
  const uno = `eqc13r primero ${suf}`
  const dos = `eqc13r segundo ${suf}`
  await reportarPorApi(a.page, uno, vinculosDe(e))
  await reportarPorApi(a.page, dos, { ...vinculosDe(e), questionIndex: 1 })

  const page = e.docente
  const T = REPORTES_DEL_GRUPO
  async function abrirLista() {
    await ir(page, `/teacher/grupos/${e.grupoId}`)
    const toggle = contenido(page).getByRole('button', { name: /reportaron \d+ problema/ })
    await toggle.click({ timeout: 90_000 })
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  }
  const fila = (texto: string) => contenido(page).getByRole('listitem').filter({ hasText: texto })
  const boton = (texto: string) => fila(texto).getByRole('button', { name: new RegExp(`^${T.yaLaRevise}`) })
  const anuncio = (texto: string) => contenido(page).getByRole('status').filter({ hasText: texto })

  await abrirLista()
  await page.evaluate(() => ((window as unknown as { marca: number }).marca = 1))
  const caja = await boton(uno).boundingBox()
  expect(caja!.height, '44 px').toBeGreaterThanOrEqual(44)
  await sinViolacionesGraves(page, 'reportes del grupo')
  // Se toca el que esté primero en la lista.
  const textos = await contenido(page).getByRole('listitem').filter({ hasText: 'eqc13r' }).filter({ has: page.getByRole('button', { name: new RegExp(`^${T.yaLaRevise}`) }) }).allInnerTexts()
  expect(textos).toHaveLength(2)
  const [primero, ultimo] = textos[0].includes(uno) ? [uno, dos] : [dos, uno]
  await boton(primero).focus()
  await page.keyboard.press('Enter')
  await expect(fila(primero)).toHaveCount(0, { timeout: 60_000 })
  await expect(boton(ultimo), 'el foco pasa al que sigue').toBeFocused()
  await expect(anuncio(T.revisado)).toHaveCount(1)
  await expect(contenido(page).getByRole('button', { name: /reportaron 1 problema/ })).toBeVisible()
  await boton(ultimo).click()
  const fin = contenido(page).locator('p[tabindex="-1"]').filter({ hasText: T.sinPendientes })
  await expect(fin).toBeVisible({ timeout: 60_000 })
  await expect(fin, 'el foco va al texto final').toBeFocused()
  await expect(anuncio(T.revisado), 'el último también se anuncia').toHaveCount(1)
  expect(await page.evaluate(() => (window as unknown as { marca?: number }).marca), 'sin recargar').toBe(1)
  const despues = await reportesDe(a.id)
  expect(despues.map((f) => [f.status, Boolean(f.resuelto_el)])).toEqual([['nuevo', true], ['nuevo', true]])

  // El que ya no está.
  const tres = `eqc13r tercero ${suf}`
  const id = await reportarPorApi(a.page, tres, vinculosDe(e))
  await abrirLista()
  await expect(fila(tres)).toHaveCount(1)
  await sql`DELETE FROM feedback_reports WHERE id = ${id}`
  const respuesta = page.waitForResponse((r) => r.url().includes(`/reportes/${id}`) && r.request().method() === 'PATCH', { timeout: 90_000 })
  await boton(tres).click()
  expect((await respuesta).status()).toBe(404)
  await expect(fila(tres)).toHaveCount(0)
  await expect(contenido(page).getByText(T.yaNoEsta).first()).toBeVisible()
  await expect(anuncio(T.yaNoEsta)).toHaveCount(1)
  await expect(contenido(page).getByRole('button', { name: new RegExp(T.reintentar) })).toHaveCount(0)
  await expect(contenido(page).getByText(T.noSePudo)).toHaveCount(0)
})

test('e · quien reportó lee que su docente lo revisó, nunca que está corregido', async ({ browser }) => {
  const e = await escenario(browser)
  for (const cuenta of [true, false]) {
    const quien = cuenta ? 'con cuenta' : 'invitado'
    const a = await alumno(browser, e, cuenta ? 'Lee' : 'LeeInv', cuenta)
    const texto = `eqc13r para revisar ${quien} ${suf}`
    const id = await reportarPorApi(a.page, texto, vinculosDe(e))
    const r = await e.docente.request.patch(`/api/teacher/grupos/${e.grupoId}/reportes/${id}`, { timeout: 90_000 })
    expect(r.status(), await r.text()).toBe(200)
    const [fila] = await reportesDe(a.id)
    expect(fila.status, 'la cola de la administración no se toca').toBe('nuevo')
    expect(fila.resuelto_el).not.toBeNull()

    const sinPromesa = () => expect(a.page.locator('body'), quien).not.toContainText(/corregid/i)
    await ir(a.page, '/aulas')
    const aviso = a.page.getByText(/^Gracias por avisarnos\./)
    await expect(aviso).toBeVisible({ timeout: 60_000 })
    console.log(`[eqc13r e] ${quien} aviso: ${await aviso.innerText()}`)
    await expect(aviso).toContainText('Tu docente ya revisó lo que reportaste')
    await expect(aviso).toContainText(`«${e.titulo}»`)
    await sinPromesa()
    const avisos = ((await (await a.contexto.request.get('/api/avisos', { timeout: 90_000 })).json()) as { avisos: { tipo: string; titulo?: string; detalle?: string }[] }).avisos
    const delReporte = avisos.find((x) => x.tipo === 'reporteResuelto')
    console.log(`[eqc13r e] ${quien} /api/avisos: ${JSON.stringify(delReporte)}`)
    expect.soft(delReporte, `${quien}: la campanita`).toMatchObject({ titulo: 'Tu docente revisó tu reporte', detalle: 'Gracias por avisar.' })
    await a.page.getByRole('button', { name: /^Avisos/ }).click()
    await expect.soft(a.page.getByText('Tu docente revisó tu reporte').first(), `${quien}: la campanita`).toBeVisible({ timeout: 10_000 })
    await sinPromesa()
    await abreElReporte(a.page, id, texto, e.titulo)
    await expect(contenido(a.page)).toContainText('Tu docente lo revisó el')
    await expect(contenido(a.page)).toContainText('Gracias por avisar.')
    console.log(`[eqc13r e] ${quien} /reportes: ${(await contenido(a.page).innerText()).replace(/\s+/g, ' ')}`)
    await sinPromesa()
  }
})

test('f · a quien sacaron del grupo no se le dice «todavía»; a quien nunca entró, sí', async ({ browser }) => {
  const e = await escenario(browser)
  const quienes = [await alumno(browser, e, 'Sacada', true), await alumno(browser, e, 'Sacado', false)]
  for (const a of quienes) {
    await sql`INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
      VALUES (${a.id}, ${e.materia}, 'practico', ARRAY['Sumas'], 3, 3, 0, 10, true, NOW() - INTERVAL '1 hour', ${e.grupoId}, ${e.tareaId})`
    const [miembro] = (await sql`SELECT id FROM classroom_members WHERE classroom_id = ${e.grupoId} AND user_id = ${a.id}`) as { id: number }[]
    const r = await e.docente.request.delete(`/api/teacher/classrooms/${e.grupoId}/members/${miembro.id}`, { timeout: 90_000 })
    expect(r.ok(), `${r.status()} ${await r.text()}`).toBe(true)
  }
  for (const [i, a] of quienes.entries()) {
    const quien = i === 0 ? 'con cuenta' : 'invitado'
    await ir(a.page, '/aulas')
    await expect(contenido(a.page).getByText('Ya no estás en el grupo de tu profe'), quien).toBeVisible({ timeout: 60_000 })
    await expect(contenido(a.page)).toContainText('Lo que hiciste sigue en Mi progreso.')
    await expect(contenido(a.page)).not.toContainText('Todavía no estás')
    await expect(contenido(a.page).locator('#join-code')).toBeVisible()
    const progreso = contenido(a.page).getByRole('link', { name: 'Mi progreso', exact: true })
    console.log(`[eqc13r f] ${quien}: ${(await contenido(a.page).innerText()).replace(/\s+/g, ' ')}`)
    await expect(progreso, quien).toBeVisible()
    await sinViolacionesGraves(a.page, `sacado ${quien}`)
    await progreso.click()
    await a.page.waitForURL(/\/history/, { timeout: 60_000 })
    await expect(contenido(a.page), 'Mi progreso tiene lo que hizo').toContainText(e.materia, { timeout: 60_000 })
  }
  const nueva = await alumno(browser, null, 'Nueva', true)
  await ir(nueva.page, '/aulas')
  await expect(contenido(nueva.page).getByText('Todavía no estás en ningún grupo')).toBeVisible({ timeout: 60_000 })
  await expect(contenido(nueva.page)).not.toContainText('Ya no estás')
})
