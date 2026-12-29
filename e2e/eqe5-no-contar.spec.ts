/**
 * EQE5.2 (J10) · «No contar esta pregunta» en una tarea ya rendida: las notas se rehacen para quien la respondió y para quien la
 * salteó, quien rinde después tampoco la suma, el alumno lo lee y «Volver a contarla» deja todo como estaba. Contra la base de
 * verdad, con entregas reales por la API y sin IA.
 *
 *   E2E_BASE=http://localhost:3410 npx playwright test e2e/eqe5-no-contar.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { REVISION_DEL_CUESTIONARIO as RC } from '../lib/textos'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let suf = ''
let docentes: string[] = []
let alumnos: string[] = []
let contextos: BrowserContext[] = []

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
  for (const id of docentes) await borrarTodo(sql, id, alumnos)
})

async function contexto(browser: Browser) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(c)
  await sinPrimeraVez(c)
  await c.route('**/api/explain-error', (r) => r.abort())
  return c
}
async function pedir<T>(page: Page, ruta: string, data: object, method = 'POST'): Promise<T> {
  const r = await page.request.fetch(ruta, { method, data, timeout: 90_000 })
  expect(r.ok(), `${ruta}: ${r.status()} ${await r.text()}`).toBe(true)
  return (await r.json()) as T
}

const temas = [{ id: 't1', name: 'Sumas' }]
const base = (id: string, question: string) => ({ id, topic: 't1', topicName: 'Sumas', question, explanation: 'Se suman.' })
const preguntas = [
  { ...base('e1', '¿Cuánto es 1 + 1?'), type: 'multiple_choice', options: ['3', '2', '4', '5'], correctAnswer: 0 },
  { ...base('e2', '2 es par'), type: 'true_false', correctAnswer: true },
  { ...base('e3', '3 es par'), type: 'true_false', correctAnswer: false },
  { ...base('e4', '¿Cuánto es 5 + 5?'), type: 'numeric', correctAnswer: 10 },
]

test('no contar una pregunta rehace las notas, vale para quien rinde después y se puede deshacer', async ({ browser }) => {
  const docenteId = `eqe5-doc-${suf}`
  await crearDocente(sql, { id: docenteId, nombre: 'eqe5 Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(docenteId)
  const page = await (await contexto(browser)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => { await b.click() })
  await entrarConId(page, docenteId)
  const materia = `eqe5 Matemática ${suf}`
  const { program } = await pedir<{ program: { id: number } }>(page, '/api/teacher/programs', {
    subjectName: materia, units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario', grado: '1er Año', createdFrom: 'manual',
  })
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: program.id, name: `eqe5 Curso ${suf}` })
  const { quiz } = await pedir<{ quiz: { id: number } }>(page, '/api/teacher/quizzes', {
    teacherProgramId: program.id, title: `eqe5 Guía ${suf}`, subjectName: materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: 4, questions: preguntas,
  })
  await pedir(page, `/api/teacher/classrooms/${classroom.id}/assignments`, { teacherQuizId: quiz.id, maxAttempts: 2 })
  const [{ id: asignacion }] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${classroom.id} AND teacher_quiz_id = ${quiz.id}`) as { id: number }[]

  /** Entra al curso y entrega todo bien; la primera (con la clave equivocada), mal o sin responder. */
  async function entrega(nombre: string, respondeLaPrimera: boolean) {
    const c = await contexto(browser)
    const suya = await c.newPage()
    await pedir(suya, '/api/classrooms/join', { code: classroom.join_code, displayName: `eqe5 ${nombre} ${suf}` })
    const { id } = (await (await c.request.get('/api/student/viewer', { timeout: 90_000 })).json()) as { id: string }
    alumnos.push(id)
    const elegidas = [
      ...(respondeLaPrimera ? [{ questionId: 'e1', type: 'multiple_choice', value: 1 as unknown }] : []),
      { questionId: 'e2', type: 'true_false', value: true },
      { questionId: 'e3', type: 'true_false', value: false },
      { questionId: 'e4', type: 'numeric', value: 10 },
    ]
    await pedir(suya, '/api/quiz/save-result', {
      subject: materia, mode: 'practico', topics: ['Sumas'], totalQuestions: 4, correctAnswers: 0, ungradedAnswers: 0, score: 0, assignmentId: asignacion,
      answers: elegidas.map(({ questionId, type, value }) => ({ questionId, type, seleccionServidor: { type, value } })),
    })
    return { id, page: suya }
  }
  const notas = async () =>
    Object.fromEntries(((await sql`SELECT user_id, score, correct_answers, total_questions FROM quiz_attempts WHERE assignment_id = ${asignacion}`) as { user_id: string; score: string; correct_answers: number; total_questions: number }[]).map((f) => [f.user_id, [Number(f.score), f.correct_answers, f.total_questions]]))

  const responde = await entrega('Responde', true)
  const saltea = await entrega('Saltea', false)
  expect(await notas()).toEqual({ [responde.id]: [7.5, 3, 4], [saltea.id]: [7.5, 3, 4] })

  await page.goto(`/teacher/quizzes/${quiz.id}/revisar`, { timeout: 120_000 })
  await esperarHidratacion(page)
  const boton = contenido(page).getByRole('button', { name: RC.noContar.conNumero(RC.noContar.boton, 1), exact: true })
  await expect(boton).toBeEnabled({ timeout: 90_000 })
  await boton.click()
  await expect(contenido(page).locator('[data-notas-recalculadas]')).toContainText(RC.noContar.ahoraNoCuenta, { timeout: 60_000 })
  await expect(contenido(page).locator('[data-no-cuenta]')).toHaveCount(1)
  expect(await notas()).toEqual({ [responde.id]: [10, 3, 3], [saltea.id]: [10, 3, 3] })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  const carpeta = carpetaDeCapturas('eqe')
  mkdirSync(carpeta, { recursive: true })
  await contenido(page).locator('[data-no-contar]').first().scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${carpeta}/eqe5-no-contar-390.png` })
  await sinViolacionesGraves(page, 'revisión con una pregunta que no cuenta')

  // Quien rinde después: la responde mal y no le resta.
  const despues = await entrega('Después', true)
  expect((await notas())[despues.id]).toEqual([10, 3, 3])

  // La alumna lo lee en su historial.
  await responde.page.goto('/aulas', { timeout: 120_000 })
  await expect(contenido(responde.page)).toContainText(/10(,0)? de 10/, { timeout: 60_000 })
  await responde.page.screenshot({ path: `${carpeta}/eqe5-alumna-390.png`, fullPage: true })

  // Al recargar, la marca sigue; se deshace y queda todo como estaba, también para quien rindió después.
  await page.reload()
  await esperarHidratacion(page)
  await contenido(page).getByRole('button', { name: RC.noContar.conNumero(RC.noContar.volver, 1), exact: true }).click({ timeout: 90_000 })
  await expect(contenido(page).locator('[data-notas-recalculadas]')).toContainText(RC.noContar.ahoraCuenta, { timeout: 60_000 })
  expect(await notas()).toEqual({ [responde.id]: [7.5, 3, 4], [saltea.id]: [7.5, 3, 4], [despues.id]: [7.5, 3, 4] })
  expect((await sql`SELECT 1 FROM quiz_answers x JOIN quiz_attempts t ON t.id = x.quiz_attempt_id WHERE t.assignment_id = ${asignacion} AND x.answer_payload ? 'noCuenta'`).length).toBe(0)
})
