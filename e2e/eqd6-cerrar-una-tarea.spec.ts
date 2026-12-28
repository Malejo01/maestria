/**
 * EQD6.1 en el navegador: la docente cierra una tarea. Fórmulas en «Las que más erraron», resumen de la cerrada, «No entregó»,
 * tarjetas hasta 1279, impresión, «Corregirlas», «Armar un repaso» y «Revisá y aprobá». Datos `eqd6-` creados y borrados por el
 * spec; las entregas se cargan por SQL y las rutas de IA se cortan.
 *
 *   E2E_BASE=http://localhost:3410 npx playwright test e2e/eqd6-cerrar-una-tarea.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { BANCO, CORTAS_REVISADAS, CUESTIONARIO_A_PANTALLA, ENSAYO, PAGINA_DEL_GRUPO, TEXTOS_SUELTOS } from '../lib/textos'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>
const T = PAGINA_DEL_GRUPO.tareas
const P = T.planilla

let sql: Sql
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
  for (const id of alumnos) await sql`DELETE FROM quiz_attempts WHERE user_id = ${id}`
  for (const id of docentes) await borrarTodo(sql, id, alumnos)
  await sql`DELETE FROM users WHERE id = ANY(${alumnos}::text[])`
})

async function contextoNuevo(browser: Browser, ancho = 390, alto = 844) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: alto }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(c)
  await sinPrimeraVez(c)
  for (const ia of ['**/api/explain-error', '**/api/generate-quiz', '**/api/quiz/grade-short-answer', '**/api/quiz/pista']) await c.route(ia, (r) => r.abort())
  return c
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
const archivo = (n: string) => `${carpetaDeCapturas('eqd')}/${n}.png`
const plano = (s: string) => s.replace(/\s+/g, ' ').trim()
const texto = async (l: Locator) => plano(await l.innerText())
const desborde = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
/** Lo que se lee, sin el MathML oculto de KaTeX. */
const sinMathml = (l: Locator) =>
  l.evaluate((el) => {
    const c = el.cloneNode(true) as HTMLElement
    c.querySelectorAll('.katex-mathml').forEach((x) => x.remove())
    return (c.textContent ?? '').replace(/\s+/g, ' ')
  })
async function axe(page: Page, donde: string) {
  for (const tema of ['claro', 'oscuro']) {
    await page.evaluate((t) => { document.documentElement.dataset.theme = t }, tema)
    await page.waitForTimeout(700)
    let fallo = ''
    await sinViolacionesGraves(page, `${donde} (${tema})`).catch((e: Error) => { fallo = plano(e.message).slice(0, 900) })
    expect.soft(fallo, `axe ${donde} ${tema}`).toBe('')
  }
  await page.evaluate(() => { document.documentElement.dataset.theme = 'claro' })
  await page.waitForTimeout(700)
}

const temas = [{ id: 't1', name: 'Sumas' }]
const base = (n: string, question: string) => ({ id: `eqd6-${n}-${suf}`, topic: 't1', topicName: 'Sumas', question, explanation: 'Se suman.' })
const mc = (n: string, question: string, options: string[]) => ({ ...base(n, question), type: 'multiple_choice', options, correctAnswer: 0 })
const LARGA = 'eqd6 Explicá con tus palabras por qué el orden de los sumandos no cambia el resultado.'
const CORTA = 'eqd6 ¿Cómo se llama esa propiedad?'
const preguntas = () => [
  mc('q1', 'eqd6 Calculá $\\frac{1}{2} + \\frac{1}{4}$', ['$\\frac{3}{4}$', '$\\frac{2}{6}$', '$\\frac{1}{8}$', '$2^{3}$']),
  mc('q2', 'eqd6 Un alfajor cuesta $500 y un jugo $800. ¿Cuánto gastás?', ['$1300', '$1200', '$300', '$400']),
  mc('q3', 'eqd6 ¿Cuánto es $2^{5}$?', ['$2^{5} = 32$', '$2^{5} = 10$', '$2^{5} = 25$', '$2^{5} = 7$']),
  mc('q4', 'eqd6 ¿Cuánto es 4 + 4?', ['8', '9', '10', '11']),
  mc('q5', 'eqd6 ¿Cuánto es 5 + 5?', ['10', '11', '12', '13']),
  mc('q6', 'eqd6 ¿Cuánto es 6 + 6?', ['12', '13', '14', '15']),
  { ...base('q7', LARGA), type: 'essay', rubrica: [{ criterio: 'Nombra la propiedad' }, { criterio: 'Da un ejemplo' }] },
  { ...base('q8', CORTA), type: 'short_answer', acceptedAnswers: ['conmutativa'] },
]
/** Quiénes (de los 10 que entregan) erran cada una. Solo el 7 tiene todo bien. */
const ERRAN: Record<number, number[]> = { 0: [1, 2, 3, 4, 5, 6, 8, 9], 1: [1, 2, 3, 4, 5, 6], 2: [1, 2, 3, 4, 8, 9], 3: [1, 2, 3, 4, 5], 4: [1, 2, 3, 4, 5, 6, 8], 5: [2, 3, 4, 5, 10], 7: [1, 2] }
const SIN_CORREGIR: Record<number, number[]> = { 6: [1, 2, 3], 7: [3, 4] }

async function escenario(browser: Browser) {
  const docenteId = `eqd6-doc-${suf}`
  await crearDocente(sql, { id: docenteId, nombre: 'eqd6 Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(docenteId)
  const page = await (await contextoNuevo(browser, 1280, 900)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => { await b.click() })
  await entrarConId(page, docenteId)
  const materia = `eqd6 Mate ${suf}`
  const { program } = await pedir<{ program: { id: number } }>(page, '/api/teacher/programs', {
    subjectName: materia,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })
  const curso = async (nombre: string) => (await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: program.id, name: `eqd6 ${nombre} ${suf}` })).classroom
  const antes = await curso('Curso A')
  const principal = await curso('Curso B')
  const despues = await curso('Curso C')
  return { docente: page, docenteId, materia, programaId: program.id, grupoId: principal.id, codigo: principal.join_code, nombreDelCurso: `eqd6 Curso B ${suf}`, otros: [antes.id, despues.id] }
}
type Escenario = Awaited<ReturnType<typeof escenario>>

async function tarea(e: Escenario, titulo: string, lista: object[]) {
  const { quiz } = await pedir<{ quiz: { id: number } }>(e.docente, '/api/teacher/quizzes', {
    teacherProgramId: e.programaId, title: titulo, subjectName: e.materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: lista.length, questions: lista,
  })
  await pedir(e.docente, `/api/teacher/classrooms/${e.grupoId}/assignments`, { teacherQuizId: quiz.id, maxAttempts: 2 })
  const [fila] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${e.grupoId} AND teacher_quiz_id = ${quiz.id}`) as { id: number }[]
  return { quizId: quiz.id, asignacionId: fila.id, titulo }
}

const nombreDe = (n: number) => `eqd6 Alumno ${String(n).padStart(2, '0')} ${suf}`
const idDe = (n: number) => `eqd6-al-${n}-${suf}`
/** `cuantos` alumnos en el curso; del `desdeTarde` en adelante se suman hoy (los demás, hace 30 días). */
async function miembros(e: Escenario, cuantos: number, desdeTarde = cuantos + 1) {
  const ids = Array.from({ length: cuantos }, (_, i) => idDe(i + 1))
  alumnos.push(...ids)
  const nombres = ids.map((_, i) => nombreDe(i + 1))
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    SELECT x.id, x.id || '@staging.invalid', x.nombre, 'ALUMNO', true, NOW(), NOW() FROM unnest(${ids}::text[], ${nombres}::text[]) AS x(id, nombre)`
  await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, joined_at)
    SELECT ${e.grupoId}, x.id, x.nombre, CASE WHEN x.n >= ${desdeTarde} THEN NOW() ELSE NOW() - INTERVAL '30 days' END
    FROM unnest(${ids}::text[], ${nombres}::text[]) WITH ORDINALITY AS x(id, nombre, n)`
}

/** La entrega del alumno `n` sobre las ocho preguntas, escrita en la base. */
async function entrega(e: Escenario, n: number, asignacionId: number) {
  const lista = preguntas()
  const res = lista.map((q, i) => (SIN_CORREGIR[i]?.includes(n) ? null : !ERRAN[i]?.includes(n)))
  const bien = res.filter((r) => r === true).length
  const mal = res.filter((r) => r === false).length
  const sin = res.filter((r) => r === null).length
  const nota = (bien / lista.length) * 10
  const [a] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, ungraded_answers, score, passed, completed_at, classroom_id, assignment_id)
    VALUES (${idDe(n)}, ${e.materia}, 'practico', ARRAY['Sumas'], ${lista.length}, ${bien}, ${mal}, ${sin}, ${nota}, ${nota >= 6}, NOW() - INTERVAL '3 days', ${e.grupoId}, ${asignacionId})
    RETURNING id`) as { id: number }[]
  for (const [i, q] of lista.entries()) {
    const opciones = 'options' in q ? (q.options as string[]) : []
    const elegida = opciones.length ? (res[i] ? 0 : 1) : null
    const payload = q.type === 'essay'
      ? { selectedText: `eqd6 ${n}: da lo mismo el orden porque se juntan las mismas cosas.`, rubrica: (q as { rubrica: object[] }).rubrica }
      : q.type === 'short_answer'
        ? { selectedText: res[i] ? 'conmutativa' : `la del orden ${n}`, acceptedAnswers: ['conmutativa'] }
        : { options: opciones, selectedAnswer: elegida, correctAnswer: 0 }
    await sql`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name, created_at)
      VALUES (${a.id}, ${i}, ${q.id}, ${q.question}, ${q.type}, ${JSON.stringify(opciones)}::jsonb, ${elegida}, ${opciones.length ? 0 : null}, ${JSON.stringify(payload)}::jsonb, ${res[i]}, 'Se suman.', 'Sumas', NOW() - INTERVAL '3 days')`
  }
}
const cerrar = (id: number) => sql`UPDATE classroom_assignments SET created_at = NOW() - INTERVAL '10 days', opens_at = NOW() - INTERVAL '10 days', due_at = NOW() - INTERVAL '1 day' WHERE id = ${id}`

/** La tarea de ocho preguntas, con `total` alumnos (los dos últimos, sumados tarde), 10 entregas, y cerrada. */
async function cerradaConEntregas(browser: Browser, total: number) {
  const e = await escenario(browser)
  const t = await tarea(e, `eqd6 Guía ${suf}`, preguntas())
  await miembros(e, total, total - 1)
  for (let n = 1; n <= 10; n++) await entrega(e, n, t.asignacionId)
  return { e, t }
}

const planilla = (page: Page) => contenido(page).locator('[data-planilla-de-tarea-tabla]').first()
const fila = (page: Page, n: number) => planilla(page).locator('[data-fila-de-alumno]').filter({ hasText: nombreDe(n) })
const resumen = (page: Page) => contenido(page).locator('[data-resumen-de-cerrada]')
const enVivo = (page: Page) => contenido(page).locator('[data-en-vivo]')
const quienHizo = async (page: Page, e: Escenario, asignacionId: number) => {
  await ir(page, `/teacher/grupos/${e.grupoId}?pesta%C3%B1a=tareas&tarea=${asignacionId}`)
  await expect(planilla(page)).toBeVisible({ timeout: 90_000 })
  await page.waitForTimeout(2000)
}

/** Alumno con cuenta que abre la tarea y responde la primera sin terminar. */
async function empieza(browser: Browser, e: Escenario, titulo: string, apodo: string, diagnostico = false) {
  const id = `eqd6-al-${apodo.toLowerCase()}-${suf}`
  const nombre = `eqd6 ${apodo} ${suf}`
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, nivel, grado, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, 'ALUMNO', true, 'Secundario', '1er Año', NOW(), NOW())`
  alumnos.push(id)
  const contexto = await contextoNuevo(browser)
  const page = await contexto.newPage()
  await entrarConId(page, id)
  await pedir(page, '/api/classrooms/join', { code: e.codigo, displayName: nombre })
  await sql`UPDATE classroom_members SET joined_at = NOW() - INTERVAL '30 days' WHERE user_id = ${id}`
  await ir(page, '/aulas')
  await contenido(page).getByRole('listitem').filter({ hasText: titulo }).first().getByRole('button', { name: /^(Empezar|Seguir)/ }).click()
  const capa = page.getByRole('dialog', { name: CUESTIONARIO_A_PANTALLA.etiqueta })
  await expect(capa).toBeVisible({ timeout: 90_000 })
  if (diagnostico) await capa.getByRole('button', { name: /^Empezar/ }).click()
  await capa.getByRole('radio').first().click({ timeout: 60_000 })
  await capa.locator('[data-quiz-action-bar]').getByRole('button', { name: diagnostico ? /^(Siguiente|Verificar)/ : /^Verificar/ }).click()
  await expect.poll(async () => ((await sql`SELECT COUNT(*)::int AS n FROM progreso_en_vivo WHERE user_id = ${id} AND respondida`) as { n: number }[])[0].n, { timeout: 60_000, message: 'quedó registrado en vivo' }).toBeGreaterThan(0)
  return { id, nombre, page }
}

// ── 1, 2 y 3 ────────────────────────────────────────────────────────────────────────────────────

test('1-3 · cerrada: fórmulas, resumen con números ciertos, «No entregó», sin «En vivo», y reabierta', async ({ browser }) => {
  const { e, t } = await cerradaConEntregas(browser, 40)
  const empezo = await empieza(browser, e, t.titulo, 'Empezo')
  await empezo.page.close()
  await cerrar(t.asignacionId)
  await sql`UPDATE progreso_en_vivo SET actualizada_el = NOW() - INTERVAL '2 days', abierta_desde = NOW() - INTERVAL '2 days' WHERE assignment_id = ${t.asignacionId}`
  await sql`UPDATE respuestas_reveladas SET creado_el = NOW() - INTERVAL '2 days' WHERE assignment_id = ${t.asignacionId}`
  const page = e.docente
  await quienHizo(page, e, t.asignacionId)

  // 2 · el resumen
  await expect(resumen(page)).toBeVisible({ timeout: 60_000 })
  await expect.soft(resumen(page)).toContainText('erró la mitad', { timeout: 30_000 }).catch(() => {})
  await page.waitForTimeout(2000)
  const r = await texto(resumen(page))
  console.log(`[eqd6 b2] resumen: ${r}`)
  expect.soft(r).toContain(T.entregaronDe(10, 39))
  expect.soft(r, 'por corregir: 3 largas + 2 cortas').toMatch(/\b5\b.*Corregirlas/)
  expect.soft(r).toContain(P.resumenCerrada.erradas(6))
  expect.soft(r).toContain(P.resumenCerrada.repaso)
  expect.soft((await resumen(page).boundingBox())!.y, 'arriba de la planilla').toBeLessThan((await planilla(page).boundingBox())!.y)
  if (await enVivo(page).count()) console.log(`[eqd6 b2] «En vivo» en la cerrada: ${(await texto(enVivo(page))).slice(0, 300)}`)
  await expect.soft(enVivo(page), 'sin «En vivo» en una cerrada').toHaveCount(0)

  // 3 · los estados
  const estado = async (l: Locator) => texto(l.locator('[data-estado-de-alumno]'))
  const [sinEntregar, entrego, tarde] = [await estado(fila(page, 11)), await estado(fila(page, 1)), await estado(fila(page, 40))]
  const laEmpezo = await estado(planilla(page).locator('[data-fila-de-alumno]').filter({ hasText: empezo.nombre }))
  console.log(`[eqd6 b3] no entregó «${sinEntregar}» · entregó «${entrego}» · tarde «${tarde}» (${await texto(fila(page, 40).getByRole('rowheader'))}) · empezó «${laEmpezo}»`)
  expect.soft(sinEntregar).toContain(P.estado.noEntrego)
  expect.soft(sinEntregar).not.toContain('empezó')
  expect.soft(entrego).not.toContain(P.estado.noEntrego)
  expect.soft(tarde, 'sumado tarde').not.toContain(P.estado.noEntrego)
  expect.soft(laEmpezo).toContain(P.estado.noEntregoEmpezada)
  expect.soft(await planilla(page).locator('[data-estado-de-alumno]').filter({ hasText: P.estado.noEntrego }).count(), '29 sin entregar').toBe(29)

  // 1 · fórmulas
  const seccion = contenido(page).locator(`section[aria-labelledby="mas-erradas-${t.asignacionId}"]`)
  const items = seccion.locator('ol > li').filter({ hasText: 'eqd6' })
  await expect(items).toHaveCount(5, { timeout: 60_000 })
  const q1 = items.filter({ hasText: 'Calculá' })
  console.log(`[eqd6 b1] q1: ${await sinMathml(q1)}`)
  expect.soft(await q1.locator('p').filter({ hasText: 'Calculá' }).locator('.katex').count(), 'consigna').toBe(1)
  expect.soft(await q1.locator('.katex').count(), 'consigna, correcta y más elegida').toBeGreaterThanOrEqual(3)
  expect.soft(await q1.locator('[data-mas-elegida] .katex').count(), 'la más elegida').toBe(1)
  const plegados = seccion.locator('button[aria-expanded="false"]')
  for (let i = await plegados.count(); i > 0; i--) await plegados.first().click()
  await page.waitForTimeout(1000)
  console.log(`[eqd6 b1] q1 abierta: ${await sinMathml(q1)}`)
  expect.soft(await q1.locator('.katex').count(), 'con las opciones').toBeGreaterThanOrEqual(6)
  const todo = await sinMathml(seccion)
  expect.soft(todo, 'nada de LaTeX en crudo').not.toMatch(/\\frac|\$\\|\$2\^/)
  const precio = items.filter({ hasText: 'alfajor' })
  await expect.soft(precio).toContainText('cuesta $500 y un jugo $800')
  await expect.soft(precio).toContainText('$1300')
  expect.soft(await precio.locator('.katex').count(), 'el precio queda como texto').toBe(0)
  await axe(page, 'quién hizo, cerrada, 1280')
  await page.setViewportSize({ width: 768, height: 1024 })
  await page.waitForTimeout(800)
  await resumen(page).scrollIntoViewIfNeeded()
  await page.screenshot({ path: archivo('e6-resumen-cerrada-768') })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(800)
  expect.soft(await desborde(page), '390').toBeLessThanOrEqual(0)
  await axe(page, 'quién hizo, cerrada, 390')

  // Reabierta
  await sql`UPDATE classroom_assignments SET due_at = NULL WHERE id = ${t.asignacionId}`
  await page.setViewportSize({ width: 1280, height: 900 })
  await quienHizo(page, e, t.asignacionId)
  await expect.soft(resumen(page), 'reabierta: sin resumen').toHaveCount(0)
  await expect.soft(enVivo(page), 'reabierta: «En vivo»').toBeVisible({ timeout: 30_000 })
  await expect.soft(planilla(page).locator('[data-estado-de-alumno]').filter({ hasText: P.estado.noEntrego })).toHaveCount(0)
  await expect.soft(fila(page, 11)).toContainText(P.estado.sinEmpezar)
  await expect.soft(contenido(page).getByRole('button', { name: P.filtros.sinEmpezar(29 + 2), exact: true }).or(contenido(page).getByRole('button', { name: /Sin empezar/ })).first()).toBeVisible()
})

test('3 · diagnóstico recién cerrado: a quien lo está rindiendo no le dice «No entregó»', async ({ browser }) => {
  const e = await escenario(browser)
  const d = await tarea(e, `eqd6 Diagnóstico ${suf}`, preguntas().slice(3, 6))
  const [diag] = (await sql`INSERT INTO diagnosticos (teacher_id, classroom_id, teacher_program_id, modo) VALUES (${e.docenteId}, ${e.grupoId}, ${e.programaId}, 'integral') RETURNING id`) as { id: number }[]
  await sql`UPDATE teacher_quizzes SET tipo = 'diagnostico', diagnostico_id = ${diag.id} WHERE id = ${d.quizId}`
  await miembros(e, 2)
  const rinde = await empieza(browser, e, d.titulo, 'Rinde', true)
  await sql`UPDATE classroom_assignments SET created_at = NOW() - INTERVAL '2 days', due_at = NOW() - INTERVAL '1 minute' WHERE id = ${d.asignacionId}`
  const page = e.docente
  await quienHizo(page, e, d.asignacionId)
  const suya = await texto(planilla(page).locator('[data-fila-de-alumno]').filter({ hasText: rinde.nombre }).locator('[data-estado-de-alumno]'))
  const otro = await texto(fila(page, 1).locator('[data-estado-de-alumno]'))
  console.log(`[eqd6 b3] diagnóstico: rindiendo «${suya}» · el que no entró «${otro}» · en vivo ${await enVivo(page).count()} «${(await enVivo(page).count()) ? (await texto(enVivo(page))).slice(0, 200) : ''}»`)
  expect.soft(suya, 'lo está rindiendo').not.toContain(P.estado.noEntrego)
  expect.soft(otro).toContain(P.estado.noEntrego)
  await expect.soft(enVivo(page), 'alguien rindiendo: «En vivo» sí').toBeVisible()
})

// ── 4 ───────────────────────────────────────────────────────────────────────────────────────────

test('4 · tarjetas hasta 1279 y tabla desde 1280, en «Quién hizo» y en la planilla del curso', async ({ browser }) => {
  const { e, t } = await cerradaConEntregas(browser, 14)
  await cerrar(t.asignacionId)
  const page = e.docente
  const medir = (tabla: Locator) =>
    tabla.evaluate((tb) => {
      const cont = (tb.parentElement as HTMLElement).getBoundingClientRect()
      const tr = tb.querySelector('tbody tr') as HTMLElement
      const fuera = [...tb.querySelectorAll('tbody a, tbody button')]
        .filter((x) => x.getClientRects().length > 0)
        .map((x) => ({ n: (x.getAttribute('aria-label') || x.textContent || '').trim().slice(0, 30), r: x.getBoundingClientRect() }))
        .filter(({ r }) => r.left < Math.max(0, cont.left) - 1 || r.right > Math.min(window.innerWidth, cont.right) + 1)
        .map((x) => `${x.n} (${Math.round(x.r.left)}-${Math.round(x.r.right)})`)
      const p = tb.parentElement as HTMLElement
      return { fila: getComputedStyle(tr).display, fuera: fuera.slice(0, 5), cuantasFuera: fuera.length, scroll: p.scrollWidth - p.clientWidth }
    })
  const nombres = (tabla: Locator) => tabla.locator('tbody tr th').allInnerTexts().then((l) => l.map((x) => plano(x).match(/Alumno \d\d/)?.[0] ?? plano(x)))

  for (const cual of ['quién hizo', 'planilla del curso'] as const) {
    for (const [ancho, alto] of [[390, 844], [768, 1024], [1024, 768], [1279, 800], [1280, 800]]) {
      await page.setViewportSize({ width: ancho, height: alto })
      if (cual === 'quién hizo') await quienHizo(page, e, t.asignacionId)
      else await ir(page, `/teacher/grupos/${e.grupoId}`)
      const tabla = cual === 'quién hizo' ? planilla(page) : contenido(page).getByRole('table', { name: PAGINA_DEL_GRUPO.planilla.titulo })
      await expect(tabla.locator('tbody tr').first()).toBeVisible({ timeout: 60_000 })
      const m = await medir(tabla)
      const orden = contenido(page).getByLabel(P.ordenarPor, { exact: true })
      const conOrden = await orden.isVisible()
      console.log(`[eqd6 b4] ${cual} ${ancho}: ${JSON.stringify(m)} · «Ordenar por» ${conOrden} · desborde ${await desborde(page)}`)
      expect.soft(m.fila, `${cual} ${ancho}`).toBe(ancho < 1280 ? 'grid' : 'table-row')
      expect.soft(conOrden, `${cual} ${ancho} ordenar por`).toBe(ancho < 1280)
      expect.soft(m.cuantasFuera, `${cual} ${ancho} acciones fuera`).toBe(0)
      expect.soft(await desborde(page), `${cual} ${ancho}`).toBeLessThanOrEqual(0)
      if (conOrden) {
        expect.soft((await orden.boundingBox())!.height).toBeGreaterThanOrEqual(44)
        const columna = cual === 'quién hizo' ? 'mejor' : 'promedio'
        await orden.selectOption(`${columna}|desc`)
        await expect.soft.poll(async () => (await nombres(tabla))[0], { message: `${cual} ${ancho}: primero el mejor`, timeout: 15_000 }).toBe('Alumno 07')
        await orden.selectOption('alumno|desc')
        await expect.soft.poll(async () => (await nombres(tabla))[0], { message: `${cual} ${ancho}: nombre descendente`, timeout: 15_000 }).toBe('Alumno 14')
        await orden.selectOption('alumno|asc')
        await expect.soft.poll(async () => (await nombres(tabla))[0], { timeout: 15_000 }).toBe('Alumno 01')
      }
      if (ancho === 768 || ancho === 1280) await axe(page, `${cual} ${ancho}`)
    }
  }
})

// ── 5 ───────────────────────────────────────────────────────────────────────────────────────────

test('5 · impresión en A4 vertical: tabla entera, sin «Ordenar por», en las dos planillas', async ({ browser }, info) => {
  const { e, t } = await cerradaConEntregas(browser, 40)
  await cerrar(t.asignacionId)
  const page = e.docente
  for (const cual of ['quien-hizo', 'curso'] as const) {
    await page.emulateMedia({ media: 'screen' })
    await page.setViewportSize({ width: 1280, height: 900 })
    if (cual === 'quien-hizo') await quienHizo(page, e, t.asignacionId)
    else await ir(page, `/teacher/grupos/${e.grupoId}`)
    const tabla = cual === 'quien-hizo' ? planilla(page) : contenido(page).getByRole('table', { name: PAGINA_DEL_GRUPO.planilla.titulo })
    await expect(tabla.locator('tbody tr').first()).toBeVisible({ timeout: 60_000 })
    await page.emulateMedia({ media: 'print' })
    await page.setViewportSize({ width: 794, height: 1123 })
    await page.waitForTimeout(1500)
    const m = await tabla.evaluate((tb) => {
      const r = tb.getBoundingClientRect()
      const celdas = [...tb.querySelectorAll('th, td')].filter((c) => c.getClientRects().length > 0)
      const cortadas = celdas.filter((c) => c.getBoundingClientRect().right > window.innerWidth + 1 || (c as HTMLElement).scrollWidth > (c as HTMLElement).clientWidth + 1)
      let p = tb.parentElement
      const recortan: string[] = []
      while (p) {
        const s = getComputedStyle(p)
        if ((s.overflowX !== 'visible' && p.scrollWidth > p.clientWidth + 1) || (s.overflowY !== 'visible' && s.maxHeight !== 'none' && p.scrollHeight > p.clientHeight + 1)) recortan.push(p.className.slice(0, 60))
        p = p.parentElement
      }
      return { tabla: getComputedStyle(tb).display, filas: tb.querySelectorAll('tbody tr').length, izq: Math.round(r.left), der: Math.round(r.right), columnas: [...tb.querySelectorAll('thead th')].filter((c) => c.getClientRects().length > 0).map((c) => (c.textContent ?? '').trim()), cortadas: cortadas.slice(0, 4).map((c) => `${(c.textContent ?? '').trim().slice(0, 30)} ${(c as HTMLElement).scrollWidth}/${(c as HTMLElement).clientWidth}`), recortan }
    })
    const conOrden = await contenido(page).getByLabel(P.ordenarPor, { exact: true }).isVisible()
    console.log(`[eqd6 b5] ${cual}: ${JSON.stringify(m)} · «Ordenar por» ${conOrden}`)
    expect.soft(m.tabla).toBe('table')
    expect.soft(m.filas).toBe(40)
    expect.soft(m.der, 'ninguna columna fuera').toBeLessThanOrEqual(794)
    expect.soft(m.cortadas).toEqual([])
    expect.soft(m.recortan, 'nada recorta filas').toEqual([])
    expect.soft(conOrden).toBe(false)
    if (cual === 'quien-hizo') await tabla.locator('xpath=..').screenshot({ path: archivo('e6-impresion-quien-hizo'), clip: undefined } as object)
    const pdf = `${info.outputDir}/../../pdf/${cual}.pdf`
    await page.pdf({ path: pdf, format: 'A4', landscape: false, preferCSSPageSize: false, margin: { top: '10mm', bottom: '10mm', left: '10mm', right: '10mm' } })
    console.log(`[eqd6 b5] pdf ${pdf}`)
  }
})

// ── 6 ───────────────────────────────────────────────────────────────────────────────────────────

test('6 · «Corregirlas» abre Correcciones por esa tarea, dice cuántas quedan fuera y «Todas» vuelve', async ({ browser }) => {
  const { e, t } = await cerradaConEntregas(browser, 12)
  const otra = await tarea(e, `eqd6 Otra ${suf}`, preguntas())
  await entrega(e, 3, otra.asignacionId)
  await cerrar(t.asignacionId)
  const page = e.docente
  const F = ENSAYO.correcciones.filtro
  const cortas = contenido(page).locator('section:has(#cortas-titulo)')
  const largas = () => contenido(page).getByRole('combobox', { name: F.tarea, exact: true })
  const filtroDeCortas = contenido(page).locator('[data-filtro-de-cortas]')
  const todo = async () => texto(contenido(page))

  for (const [ancho, alto] of [[390, 844], [768, 1024], [1280, 800]]) {
    await page.setViewportSize({ width: ancho, height: alto })
    await quienHizo(page, e, t.asignacionId)
    await resumen(page).getByRole('link', { name: 'Corregirlas', exact: true }).click()
    await page.waitForURL(/correcciones\?tarea=/, { timeout: 90_000 })
    await esperarHidratacion(page)
    await expect(filtroDeCortas).toBeVisible({ timeout: 60_000 })
    const valor = await largas().inputValue()
    const visto = await todo()
    console.log(`[eqd6 b6] ${ancho}: tarea elegida ${valor} (es ${t.asignacionId} / quiz ${t.quizId}) · cortas «${await texto(filtroDeCortas)}» · ${visto.match(/\d+ respuestas? quedan? fuera[^.]*\./g)}`)
    expect.soft(valor, 'las largas filtradas').not.toBe('')
    expect.soft(await largas().locator('option:checked').innerText()).toBe(t.titulo)
    await expect.soft(filtroDeCortas).toContainText(CORTAS_REVISADAS.soloTarea(t.titulo))
    // Fuera quedan: 1 larga y 1 corta (la de la otra tarea, alumno 3, no contestada).
    expect.soft(visto.split(F.afuera(1)).length - 1, 'dice cuántas quedan fuera, en largas y en cortas').toBe(2)
    expect.soft(await desborde(page)).toBeLessThanOrEqual(0)
    if (ancho === 768) await axe(page, 'correcciones filtradas 768')
    await largas().selectOption('')
    await filtroDeCortas.getByRole('button', { name: CORTAS_REVISADAS.verTodas, exact: true }).click()
    await expect.soft(filtroDeCortas).toHaveCount(0)
    await expect.soft(cortas).toContainText(otra.titulo)
    expect.soft(await todo()).not.toContain('quedan fuera')
    await expect.soft(cortas.locator('#cortas-titulo'), 'el foco no se pierde').toBeFocused()
  }

  await ir(page, '/teacher/correcciones?tarea=999999999')
  await expect(cortas).toContainText(otra.titulo, { timeout: 60_000 })
  await expect.soft(cortas).toContainText(t.titulo)
  await expect.soft(filtroDeCortas).toHaveCount(0)
  expect.soft(await largas().inputValue(), 'id ajeno: todas').toBe('')
  expect.soft(await todo()).not.toMatch(/quedan? fuera/)
})

// ── 7 y 8 ───────────────────────────────────────────────────────────────────────────────────────

test('7 · «Armar un repaso» desde la tarea: el curso llega elegido · 8 · el contorno del título no pisa el rótulo', async ({ browser }) => {
  const { e, t } = await cerradaConEntregas(browser, 12)
  await cerrar(t.asignacionId)
  const page = e.docente
  await quienHizo(page, e, t.asignacionId)
  await resumen(page).getByRole('link', { name: P.resumenCerrada.repaso, exact: true }).click()
  await page.waitForURL(/armar=1/, { timeout: 90_000 })
  expect.soft(new URL(page.url()).searchParams.get('grupo')).toBe(String(e.grupoId))
  await esperarHidratacion(page)
  await page.waitForTimeout(5000)
  const boton = contenido(page).locator('[data-recorrido="cuestionario"]')
  await expect(boton).toBeEnabled({ timeout: 90_000 })
  console.log(`[eqd6 b7] botón de abajo «${await texto(boton)}»`)
  await boton.click()
  const dialogo = page.getByRole('dialog', { name: new RegExp(`^(${TEXTOS_SUELTOS.generarLaTarea}|${BANCO.armarLaTarea})$`) })
  await expect(dialogo).toBeVisible({ timeout: 30_000 })
  const seguir = dialogo.getByRole('button', { name: /^Revisar/ })
  console.log(`[eqd6 b7] en el diálogo: «${await texto(seguir)}»`)
  await seguir.click()
  await page.getByRole('button', { name: /^Listo: guardar|^Aprobar.*mandar/ }).first().click({ timeout: 90_000 })
  const confirmar = page.getByRole('alertdialog').getByRole('button', { name: /guardar|mandar/i }).last()
  const mandar = page.getByRole('dialog').filter({ hasText: e.nombreDelCurso })
  const despuesDeGuardar = page.getByRole('button', { name: /^(Mandar|Aprobar.*mandar|Mandarla)/ })
  await expect(confirmar.or(mandar).or(despuesDeGuardar).first()).toBeVisible({ timeout: 60_000 })
  if (await confirmar.isVisible()) {
    console.log(`[eqd6 b7] confirma «${await texto(confirmar)}»`)
    await confirmar.click()
  }
  await expect(mandar.or(despuesDeGuardar).first()).toBeVisible({ timeout: 60_000 })
  if (!(await mandar.isVisible())) {
    console.log(`[eqd6 b7] tras guardar: ${JSON.stringify(await despuesDeGuardar.allInnerTexts())}`)
    await despuesDeGuardar.first().click()
  }
  await expect(mandar).toBeVisible({ timeout: 60_000 })
  await page.waitForTimeout(2000)
  const marcados = await mandar.locator('input:checked, [aria-checked="true"], [aria-pressed="true"]').evaluateAll((l) => l.map((x) => ((x.closest('label') ?? x).textContent ?? '').trim().slice(0, 60)))
  const selects = await mandar.locator('select').evaluateAll((l) => l.map((x) => (x as HTMLSelectElement).selectedOptions[0]?.textContent))
  console.log(`[eqd6 b7] diálogo de mandar: elegidos ${JSON.stringify(marcados)} · selects ${JSON.stringify(selects)} · ${(await texto(mandar)).slice(0, 400)}`)
  expect.soft([...marcados, ...selects].join(' | '), 'llega elegido el curso de la tarea').toContain(e.nombreDelCurso)
  await page.keyboard.press('Escape')

  // 8 · «Revisá y aprobá» de una tarea guardada.
  for (const [ancho, alto] of [[390, 844], [768, 1024], [1024, 768], [1280, 800]]) {
    await page.setViewportSize({ width: ancho, height: alto })
    await ir(page, `/teacher/tareas/${t.quizId}/revisar`)
    const h1 = contenido(page).getByRole('heading', { level: 1, name: t.titulo })
    const rotulo = contenido(page).locator('[data-titulo-de-la-pantalla]')
    await expect(h1).toBeVisible({ timeout: 60_000 })
    await page.waitForTimeout(1500)
    const enfocado = await h1.evaluate((x) => x === document.activeElement)
    await h1.evaluate((x) => { (x as HTMLElement).blur(); (x as HTMLElement).focus({ focusVisible: true } as FocusOptions) })
    const o = await h1.evaluate((x) => { const s = getComputedStyle(x); const r = x.getBoundingClientRect(); return { estilo: s.outlineStyle, sobra: parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset), top: r.top, left: r.left } })
    const rr = (await rotulo.boundingBox())!
    const arriba = o.top - o.sobra - (rr.y + rr.height)
    const alLado = o.left - o.sobra - (rr.x + rr.width)
    console.log(`[eqd6 b8] ${ancho}: foco al entrar ${enfocado} · outline ${o.estilo} ${o.sobra}px · hueco arriba ${arriba.toFixed(1)} al lado ${alLado.toFixed(1)}`)
    expect.soft(o.estilo, 'el foco se ve').not.toBe('none')
    expect.soft(Math.max(arriba, alLado), `el contorno no pisa el rótulo a ${ancho}`).toBeGreaterThanOrEqual(0)
    if (ancho === 768) await page.screenshot({ path: `${carpetaDeCapturas('eqd')}/e6-revisa-768.png`, clip: { x: 0, y: 0, width: 768, height: 360 } })
  }
})
