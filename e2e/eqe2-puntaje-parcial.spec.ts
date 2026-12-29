/**
 * EQE2.1 · Puntaje parcial contra la base de verdad: la corta que la IA dio por parcial espera a la docente, ella elige cuánto
 * suma, el ensayo de 7,5 suma tres cuartos, y la misma nota sale en Mi progreso, en su tema y en el informe para la familia.
 * Las respuestas se cargan como las deja la entrega (sin IA).
 *
 *   E2E_BASE=http://localhost:3410 npx playwright test e2e/eqe2-puntaje-parcial.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { CORTAS_REVISADAS as T, ENSAYO } from '../lib/textos'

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
const LARGA = 'eqe2 Explicá por qué el orden no cambia la suma.'
const CORTA = 'eqe2 ¿Cómo se llama esa propiedad?'

test('la corta parcial y el ensayo de 7,5 dan la misma nota en todas las pantallas', async ({ browser }) => {
  const docenteId = `eqe2-doc-${suf}`
  await crearDocente(sql, { id: docenteId, nombre: 'eqe2 Docente Parcial', modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(docenteId)
  const docente = await (await contexto(browser)).newPage()
  await docente.addLocatorHandler(docente.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => { await b.click() })
  await entrarConId(docente, docenteId)
  const materia = `eqe2 Lengua ${suf}`
  const { program } = await pedir<{ program: { id: number } }>(docente, '/api/teacher/programs', {
    subjectName: materia, units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario', grado: '1er Año', createdFrom: 'manual',
  })
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(docente, '/api/teacher/classrooms', { teacherProgramId: program.id, name: `eqe2 Curso ${suf}` })
  const lista = [
    { id: 'l1', topic: 't1', topicName: 'Sumas', question: LARGA, explanation: 'Se mira.', type: 'essay', rubrica: [{ criterio: 'Nombra la propiedad' }, { criterio: 'Da un ejemplo' }] },
    { id: 'c1', topic: 't1', topicName: 'Sumas', question: CORTA, explanation: 'Se mira.', type: 'short_answer', acceptedAnswers: ['conmutativa'] },
  ]
  const { quiz } = await pedir<{ quiz: { id: number } }>(docente, '/api/teacher/quizzes', {
    teacherProgramId: program.id, title: `eqe2 Propiedades ${suf}`, subjectName: materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: 2, questions: lista,
  })
  await pedir(docente, `/api/teacher/classrooms/${classroom.id}/assignments`, { teacherQuizId: quiz.id, maxAttempts: 2 })
  const [{ id: tarea }] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${classroom.id}`) as { id: number }[]

  const alumnaId = `eqe2-al-parcial-${suf}`
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at) VALUES (${alumnaId}, ${`${alumnaId}@staging.invalid`}, 'eqe2 Ana', 'ALUMNO', true, NOW(), NOW())`
  alumnos.push(alumnaId)
  const alumna = await (await contexto(browser)).newPage()
  await entrarConId(alumna, alumnaId)
  await pedir(alumna, '/api/classrooms/join', { code: classroom.join_code, displayName: 'eqe2 Ana' })
  const [intento] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, ungraded_answers, score, passed, completed_at, classroom_id, assignment_id)
    VALUES (${alumnaId}, ${materia}, 'practico', ARRAY['Sumas'], 2, 1, 0, 1, 5, false, NOW() - INTERVAL '1 hour', ${classroom.id}, ${tarea}) RETURNING id`) as { id: number }[]
  const responder = async (i: number, q: { id: string; question: string; type: string }, payload: object, bien: boolean | null) =>
    ((await sql`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, answer_payload, is_correct, explanation, topic_name, created_at)
      VALUES (${intento.id}, ${i}, ${q.id}, ${q.question}, ${q.type}, '[]'::jsonb, ${JSON.stringify(payload)}::jsonb, ${bien}, 'Se mira.', 'Sumas', NOW() - INTERVAL '1 hour') RETURNING id`) as { id: number }[])[0].id
  const larga = await responder(0, lista[0], { selectedText: 'Porque se juntan las mismas cosas.', rubrica: lista[0].rubrica }, null)
  await responder(1, lista[1], { selectedText: 'la del orden', acceptedAnswers: ['conmutativa'], puntaje: 0.5, correccionIa: { isCorrect: true, feedback: 'Falta el nombre.', parcial: true } }, true)
  const nota = async () => Number(((await sql`SELECT score FROM quiz_attempts WHERE id = ${intento.id}`) as { score: string }[])[0].score)

  // La parcial de la IA espera a la docente, y dice cuánto suma antes de guardar.
  await docente.goto('/teacher/correcciones', { timeout: 90_000 })
  await esperarHidratacion(docente)
  const grupo = contenido(docente).getByText(CORTA).first()
  await expect(grupo).toBeVisible({ timeout: 60_000 })
  const tarjeta = contenido(docente).locator('[data-corta]').first()
  if (!(await tarjeta.isVisible())) await contenido(docente).getByRole('button', { name: new RegExp(CORTA.slice(5, 25)) }).first().click()
  await expect(tarjeta).toContainText(T.iaDijo.parcial)
  await tarjeta.getByText(T.partes[0.25], { exact: true }).click()
  await expect(tarjeta.locator('[data-cuenta-como]')).toContainText('un cuarto')
  await sinViolacionesGraves(docente, 'corta parcial')
  expect(await docente.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  const carpeta = carpetaDeCapturas('eqc/verif-eqe2')
  mkdirSync(carpeta, { recursive: true })
  await tarjeta.screenshot({ path: `${carpeta}/parcial-corta-390.png` })
  await tarjeta.locator('[data-guardar-revision]').click()
  await expect.poll(nota, { timeout: 60_000 }).toBe(2.5)

  // El ensayo de 7,5: (0,75 + 0,25) / 2.
  await pedir(docente, `/api/teacher/correcciones/${larga}/confirmar`, { criterios: [], nota: 7.5, devolucion: 'eqe2 Vas bien.' })
  expect(await nota()).toBe(5)

  await alumna.goto(`/history?intento=${intento.id}`, { timeout: 90_000 })
  await esperarHidratacion(alumna)
  await expect(contenido(alumna)).toContainText(ENSAYO.cuentaEnLaNota(0.75), { timeout: 60_000 })
  await expect(contenido(alumna)).toContainText(ENSAYO.cuentaEnLaNota(0.25))
  await sinViolacionesGraves(alumna, 'Mi progreso con parcial')
  await alumna.screenshot({ path: `${carpeta}/parcial-alumna-390.png`, fullPage: true })
  // En su tema, la misma nota: 5, no 10.
  const historial = (await (await alumna.request.get('/api/quiz/history')).json()) as { mastery: { topic_name: string; max_score: number }[] }
  expect(historial.mastery.find((m) => m.topic_name === 'Sumas')?.max_score).toBe(5)

  // Y en el informe para la familia.
  const { link } = await pedir<{ link: string }>(docente, `/api/teacher/alumnos/${alumnaId}/informes`, { proximosPasos: '' })
  await alumna.goto(new URL(link).pathname, { timeout: 90_000 })
  await expect(alumna.locator('main')).toContainText('nota 5,0 de 10', { timeout: 60_000 })
  await expect(alumna.locator('main')).not.toContainText('nota 10')
})
