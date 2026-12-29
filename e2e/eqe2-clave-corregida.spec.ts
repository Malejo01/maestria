/**
 * EQE2.3 · La docente corrige respuestas correctas que estaban mal en una tarea ya rendida: las notas se rehacen, ella lee
 * cuántas cambiaron y la alumna ve la nueva. Contra la base de verdad, con entregas reales por la API (sin IA: las cortas
 * coinciden con una aceptada o son vacías).
 *
 *   E2E_BASE=http://localhost:3410 npx playwright test e2e/eqe2-clave-corregida.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { ETIQUETAS_ACCESIBLES, PAGINA_DEL_GRUPO, REVISA_Y_APROBA, REVISION_DEL_CUESTIONARIO } from '../lib/textos'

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
/** `buena`: con las correctas bien puestas. Si no, la múltiple, el V/F y el orden vienen con la correcta equivocada. */
const preguntas = (buena: boolean) => [
  { ...base('e1', '¿Cuánto es 1 + 1?'), type: 'multiple_choice', options: ['3', '2', '4', '5'], correctAnswer: buena ? 1 : 0 },
  { ...base('e2', '2 es par'), type: 'true_false', correctAnswer: buena },
  { ...base('e3', 'Ordená de menor a mayor'), type: 'ordering', items: buena ? ['uno', 'dos', 'tres'] : ['dos', 'uno', 'tres'] },
  { ...base('e4', '¿Cuánto es 5 + 5?'), type: 'numeric', correctAnswer: 10 },
]

test('corregir la correcta rehace las notas, avisa cuántas cambiaron y la alumna ve la nueva', async ({ browser }) => {
  const docenteId = `eqe2-doc-${suf}`
  await crearDocente(sql, { id: docenteId, nombre: 'eqe2 Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(docenteId)
  const page = await (await contexto(browser)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => { await b.click() })
  await entrarConId(page, docenteId)
  const materia = `eqe2 Matemática ${suf}`
  const { program } = await pedir<{ program: { id: number } }>(page, '/api/teacher/programs', {
    subjectName: materia, units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario', grado: '1er Año', createdFrom: 'manual',
  })
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: program.id, name: `eqe2 Curso ${suf}` })
  const { quiz } = await pedir<{ quiz: { id: number } }>(page, '/api/teacher/quizzes', {
    teacherProgramId: program.id, title: `eqe2 Guía ${suf}`, subjectName: materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: 4, questions: preguntas(false),
  })
  await pedir(page, `/api/teacher/classrooms/${classroom.id}/assignments`, { teacherQuizId: quiz.id, maxAttempts: 2 })
  const [{ id: asignacion }] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${classroom.id} AND teacher_quiz_id = ${quiz.id}`) as { id: number }[]

  /** Entra al curso y entrega: `bien` contesta lo correcto de verdad; si no, lo que decía la clave equivocada. */
  async function entrega(nombre: string, bien: boolean) {
    const c = await contexto(browser)
    const suya = await c.newPage()
    await pedir(suya, '/api/classrooms/join', { code: classroom.join_code, displayName: `eqe2 ${nombre} ${suf}` })
    const { id } = (await (await c.request.get('/api/student/viewer', { timeout: 90_000 })).json()) as { id: string }
    alumnos.push(id)
    const tarea = (await (await c.request.get(`/api/student/assignments/${asignacion}`, { timeout: 90_000 })).json()) as { questions?: { id: string; items?: string[] }[]; assignment?: { questions?: { id: string; items?: string[] }[] } }
    const recibidas = tarea.questions ?? tarea.assignment?.questions ?? []
    const items = recibidas.find((q) => q.items)?.items ?? []
    const orden = (bien ? ['uno', 'dos', 'tres'] : ['dos', 'uno', 'tres']).map((t) => items.indexOf(t))
    const elegidas = [
      { type: 'multiple_choice', value: bien ? 1 : 0 },
      { type: 'true_false', value: bien },
      { type: 'ordering', value: orden },
      { type: 'numeric', value: 10 },
    ]
    await pedir(suya, '/api/quiz/save-result', {
      subject: materia, mode: 'practico', topics: ['Sumas'], totalQuestions: 4, correctAnswers: 0, ungradedAnswers: 0, score: 0, assignmentId: asignacion,
      answers: elegidas.map((seleccionServidor, i) => ({ questionId: `e${i + 1}`, type: seleccionServidor.type, seleccionServidor })),
    })
    return { id, page: suya }
  }
  const notas = async () =>
    Object.fromEntries(((await sql`SELECT user_id, score, correct_answers, passed FROM quiz_attempts WHERE assignment_id = ${asignacion}`) as { user_id: string; score: string; correct_answers: number; passed: boolean }[]).map((f) => [f.user_id, [Number(f.score), f.correct_answers, f.passed]]))

  const sabe = await entrega('Sabe', true)
  const copio = await entrega('Copio', false)
  // Con la clave equivocada, quien sabe quedó con 2,5 y quien contestó lo que decía la clave, con 10.
  expect(await notas()).toEqual({ [sabe.id]: [2.5, 1, false], [copio.id]: [10, 4, true] })

  // En la pantalla, una: la múltiple.
  // EQE4.3 · Se llega desde «Las que más erraron», donde se ve el error: la pregunta ya está en edición y con el foco.
  await page.goto(`/teacher/grupos/${classroom.id}?pestaña=tareas&tarea=${asignacion}`, { timeout: 90_000 })
  await esperarHidratacion(page)
  const atajo = contenido(page).getByRole('link', { name: PAGINA_DEL_GRUPO.tareas.masErradas.claveMalDe(1), exact: true })
  await atajo.scrollIntoViewIfNeeded({ timeout: 90_000 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  mkdirSync(carpetaDeCapturas('eqc/verif-eqe4'), { recursive: true })
  await page.screenshot({ path: `${carpetaDeCapturas('eqc/verif-eqe4')}/clave-mal-390.png` })
  await atajo.click()
  await expect(page).toHaveURL(/\/revisar\?.*pregunta=1/, { timeout: 90_000 })
  await expect.poll(() => page.evaluate(() => Boolean(document.querySelector('[data-editor-de="0"]')?.contains(document.activeElement))), { timeout: 90_000 }).toBe(true)
  await contenido(page).getByRole('radio', { name: ETIQUETAS_ACCESIBLES.opcion.marcarCorrecta('B'), exact: true }).check()
  await contenido(page).getByRole('button', { name: REVISA_Y_APROBA.terminarEdicionEtiqueta(1), exact: true }).click()
  await contenido(page).getByRole('button', { name: /^Guardar( cambios)?$/ }).and(page.locator(':enabled')).first().click()
  const dialogo = page.getByRole('dialog').filter({ has: page.getByRole('button', { name: REVISION_DEL_CUESTIONARIO.guardarComoCopia, exact: true }) })
  await expect(dialogo).toContainText(REVISION_DEL_CUESTIONARIO.seRecalculan, { timeout: 60_000 })
  await expect(dialogo).not.toContainText(REVISION_DEL_CUESTIONARIO.notasQuietas)
  await sinViolacionesGraves(page, 'diálogo con clave corregida')
  const carpeta = carpetaDeCapturas('eqc/verif-eqe2')
  mkdirSync(carpeta, { recursive: true })
  await page.screenshot({ path: `${carpeta}/clave-corregida-390.png` })
  // EQE3 · Con la letra agrandada (texto al doble) no se corta nada, y Escape devuelve el foco a «Guardar».
  await dialogo.evaluate((d) => {
    const medidas = [...d.querySelectorAll<HTMLElement>('p, strong, li, button, h2, span')].map((e) => [e, parseFloat(getComputedStyle(e).fontSize)] as const)
    for (const [e, px] of medidas) e.style.fontSize = `${px * 2}px`
  })
  expect(await dialogo.evaluate((d) => d.scrollWidth - d.clientWidth), 'ancho de más con la letra al doble').toBeLessThanOrEqual(1)
  await page.keyboard.press('Escape')
  const guardar = contenido(page).getByRole('button', { name: /^Guardar( cambios)?$/ }).and(page.locator(':enabled')).first()
  await expect(guardar).toBeFocused()
  await guardar.press('Enter')
  await expect(dialogo).toContainText(REVISION_DEL_CUESTIONARIO.seRecalculan, { timeout: 60_000 })
  await dialogo.getByRole('button', { name: REVISION_DEL_CUESTIONARIO.guardarComoCopia, exact: true }).click()
  await expect(page.getByText(/2 notas cambiaron: 1 subió y 1 bajó\./).first()).toBeVisible({ timeout: 60_000 })
  await expect(contenido(page).locator('[data-notas-recalculadas]')).toContainText('2 notas cambiaron')
  expect(await notas()).toEqual({ [sabe.id]: [5, 2, false], [copio.id]: [7.5, 3, true] })

  // Las otras dos, por la API: verdadero o falso y ordenar.
  const [{ teacher_quiz_id: copiaId }] = (await sql`SELECT teacher_quiz_id FROM classroom_assignments WHERE id = ${asignacion}`) as { teacher_quiz_id: number }[]
  expect(copiaId).not.toBe(quiz.id)
  const r = await pedir<{ recalculo: object }>(page, `/api/teacher/quizzes/${copiaId}`, { questions: preguntas(true), strategy: 'copy' }, 'PATCH')
  expect(r.recalculo).toEqual({ notas: 2, subieron: 1, bajaron: 1, porCorregir: 0, quedaron: 0, distintas: 0 })
  expect(await notas()).toEqual({ [sabe.id]: [10, 4, true], [copio.id]: [2.5, 1, false] })

  // La alumna (entró sin cuenta): la nota nueva en Mis tareas.
  await sabe.page.goto('/aulas', { timeout: 90_000 })
  await expect(contenido(sabe.page)).toContainText(/10(,0)? de 10/, { timeout: 60_000 })
  await sabe.page.screenshot({ path: `${carpeta}/clave-alumna-390.png`, fullPage: true })
})
