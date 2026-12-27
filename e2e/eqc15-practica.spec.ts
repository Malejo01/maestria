/**
 * EQC15.4 y 15.5 · «Repasar hoy» con dos preguntas que se llaman igual («q1») cuenta las dos; y empezar otra práctica con
 * una a medias primero la ofrece (sin pedir nada ni gastar cupo), desde los cuatro lugares. A 390 y con el dedo. Sin IA:
 * el pedido de generación se corta.
 *
 *   E2E_BASE=http://localhost:3400 npx playwright test e2e/eqc15-practica.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, idDelInvitado, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { armarBorrador, claveDeBorrador, serializarBorrador } from '../lib/borrador-cuestionario'
import { CUESTIONARIO_EMPEZADO as E, ERRORES_QUE_SE_REPITEN, MI_PROGRESO, PRACTICA_EXTRA, REPASO } from '../lib/textos'
import type { Answer, Question, QuizConfig } from '../lib/types'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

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
  for (const id of alumnos) {
    await sql`DELETE FROM student_misconceptions WHERE user_id = ${id}`
    await sql`DELETE FROM practicas_extra WHERE user_id = ${id}`
    await sql`DELETE FROM quiz_attempts WHERE user_id = ${id} AND assignment_id IS NULL`
    await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${id}`
    await sql`DELETE FROM teacher_programs WHERE user_id = ${id}`
  }
  for (const id of docentes) await borrarTodo(sql, id, alumnos)
  // 1b no tiene docente: a la alumna se la borra acá.
  for (const id of alumnos) await sql`DELETE FROM users WHERE id = ${id}`
})

async function contextoNuevo(browser: Browser) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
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

const temas = [{ id: 't1', name: 'Sumas' }, { id: 't2', name: 'Restas' }]
const pregunta = (texto: string, tema: 'Sumas' | 'Restas') => ({ id: 'q1', type: 'multiple_choice', topic: tema === 'Sumas' ? 't1' : 't2', topicName: tema, question: texto, options: ['la correcta', 'otra', 'ninguna', 'tampoco'], correctAnswer: 0, explanation: 'Así es.' })

async function curso(browser: Browser) {
  const docenteId = `eqc15-pr-${suf}`
  await crearDocente(sql, { id: docenteId, nombre: 'eqc15 Docente Prueba Practica', modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(docenteId)
  const page = await (await contextoNuevo(browser)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => { await b.click() })
  await entrarConId(page, docenteId)
  const materia = `eqc15 Matemática ${suf}`
  const { program } = await pedir<{ program: { id: number } }>(page, '/api/teacher/programs', {
    subjectName: materia,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: program.id, name: `eqc15 Curso ${suf}` })
  const tarea = async (titulo: string, preguntas: object[]) => {
    const { quiz } = await pedir<{ quiz: { id: number } }>(page, '/api/teacher/quizzes', {
      teacherProgramId: program.id, title: titulo, subjectName: materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: preguntas.length, questions: preguntas,
    })
    await pedir(page, `/api/teacher/classrooms/${classroom.id}/assignments`, { teacherQuizId: quiz.id, maxAttempts: null })
    const [fila] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${classroom.id} AND teacher_quiz_id = ${quiz.id}`) as { id: number }[]
    return fila.id
  }
  return { materia, programaId: program.id, grupoId: classroom.id, codigo: classroom.join_code, tarea }
}
type Curso = Awaited<ReturnType<typeof curso>>

async function ir(page: Page, ruta: string) {
  await page.goto(ruta, { timeout: 90_000 })
  await esperarHidratacion(page)
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
}

/** Alumna (con cuenta) o invitado, ya en el grupo. */
async function entrar(browser: Browser, c: Curso, quien: 'cuenta' | 'invitado') {
  const contexto = await contextoNuevo(browser)
  const page = await contexto.newPage()
  const nombre = `eqc15 ${quien} ${suf}`
  let id = `eqc15-al-${suf}`
  if (quien === 'cuenta') {
    await sql`INSERT INTO users (id, email, name, role, is_onboarded, nivel, grado, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, 'ALUMNO', true, 'Secundario', '3° año', NOW(), NOW())`
    alumnos.push(id)
    await entrarConId(page, id)
  }
  const r = await contexto.request.post('/api/classrooms/join', { data: { code: c.codigo, displayName: nombre }, timeout: 90_000 })
  expect(r.ok(), `unir: ${r.status()} ${await r.text()}`).toBe(true)
  if (quien === 'invitado') {
    await ir(page, '/aulas')
    id = await idDelInvitado(page)
    alumnos.push(id)
  }
  const pedidos: string[] = []
  page.on('request', (q) => {
    const ruta = new URL(q.url()).pathname
    if (q.method() === 'POST' && (ruta === '/api/generate-quiz' || ruta === '/api/student/practica-extra')) pedidos.push(ruta)
  })
  await contexto.route('**/api/generate-quiz', (ruta) => ruta.fulfill({ status: 503, json: { error: 'eqc15: sin IA en la prueba' } }))
  const errores: string[] = []
  page.on('pageerror', (e) => errores.push(e.message))
  return { id, contexto, page, pedidos, errores }
}
type Alumno = Awaited<ReturnType<typeof entrar>>

// ── La práctica a medias ────────────────────────────────────────────────────────────────────────

const VIEJA = 'eqc15 pregunta vieja que ya respondí'
const PENDIENTE = 'eqc15 pregunta pendiente de la práctica vieja'

function aMedias(viewerId: string) {
  const p = (id: string, texto: string) => ({ ...pregunta(texto, 'Sumas'), id }) as unknown as Question
  const config = { subject: 'eqc15 Historia', subjectName: 'eqc15 Historia', topics: [], mode: 'practico', questionCount: 2 } as unknown as QuizConfig
  const respondida = { type: 'multiple_choice', questionId: 'a1', questionText: VIEJA, options: ['la correcta', 'otra'], selectedAnswer: 0, correctAnswer: 0, isCorrect: true, topic: 't1', topicName: 'Sumas' } as unknown as Answer
  const b = armarBorrador({ config, questions: [p('a1', VIEJA), p('a2', PENDIENTE)], answers: [respondida], currentIndex: 1, startedAt: new Date().toISOString() }, { ahora: new Date() })!
  return { clave: claveDeBorrador(viewerId, b.id), valor: serializarBorrador(b) }
}
const sembrar = (a: Alumno) => {
  const { clave, valor } = aMedias(a.id)
  return a.page.evaluate(([k, v]) => localStorage.setItem(k, v), [clave, valor])
}
const borrador = (a: Alumno) => a.page.evaluate((k) => localStorage.getItem(k), aMedias(a.id).clave)
const olvidar = (a: Alumno) => a.page.evaluate((k) => localStorage.removeItem(k), aMedias(a.id).clave)

const aviso = (page: Page) => page.getByRole('dialog', { name: E.titulo })
const boton = (donde: Locator | Page, name: string) => donde.getByRole('button', { name, exact: true })
const extras = async (a: Alumno) => ((await sql`SELECT COUNT(*)::int AS n FROM practicas_extra WHERE user_id = ${a.id}`) as { n: number }[])[0].n
const captura = (page: Page, nombre: string) => page.screenshot({ path: `${carpetaDeCapturas('eqc/verif-eqc15')}/practica-${nombre}.png` })

interface Lugar {
  nombre: string
  /** Deja en pantalla el botón que empieza la práctica. */
  llegar: () => Promise<void>
  /** El toque (o los toques) que la empiezan. */
  tocar: () => Promise<void>
  /** Qué pide al servidor al empezar (nada: se arma en el navegador). */
  pide: string[]
  /** Qué se ve cuando arrancó la elegida (solo si no hay pedido). */
  arranco?: (page: Page) => Locator
}

/** Las cuatro salidas del aviso y el arranque directo, para un lugar. */
async function probar(a: Alumno, quien: string, l: Lugar) {
  const { page, pedidos } = a
  const marca = `${l.nombre} (${quien})`
  const esperarPedidos = async (desde: number) => {
    if (l.pide.length === 0) await expect(l.arranco!(page), `${marca}: arranca`).toBeVisible({ timeout: 30_000 })
    else await expect.poll(() => pedidos.slice(desde), { message: `${marca}: pide`, timeout: 60_000 }).toEqual(l.pide)
    await page.waitForTimeout(1500)
  }
  const conAviso = async () => {
    await l.llegar()
    await sembrar(a)
    const guardado = await borrador(a)
    const antes = pedidos.length
    const cupo = await extras(a)
    await l.tocar()
    await expect(aviso(page), `${marca}: el aviso`).toBeVisible({ timeout: 30_000 })
    await page.waitForTimeout(1500)
    expect(pedidos.slice(antes), `${marca}: sin pedidos antes de elegir`).toEqual([])
    expect(await extras(a), `${marca}: sin cupo gastado antes de elegir`).toBe(cupo)
    return { guardado, antes, cupo }
  }

  // Sin nada a medias: un toque arranca.
  await l.llegar()
  await olvidar(a)
  let antes = pedidos.length
  await l.tocar()
  await esperarPedidos(antes)
  await expect(aviso(page), `${marca}: sin nada a medias no hay aviso`).toHaveCount(0)

  // Salir: no cambia nada.
  let m = await conAviso()
  await captura(page, `aviso-${l.nombre}-${quien}`)
  await sinViolacionesGraves(page, `aviso ${marca}`)
  await boton(aviso(page), E.salir).tap()
  await expect(aviso(page)).toHaveCount(0)
  await page.waitForTimeout(1500)
  expect(await borrador(a), `${marca}: «Salir» no toca lo guardado`).toBe(m.guardado)
  expect(pedidos.slice(m.antes), `${marca}: «Salir» no pide nada`).toEqual([])
  expect(await extras(a)).toBe(m.cupo)
  await expect(page.getByText(PENDIENTE)).toHaveCount(0)

  // Seguir: la de antes, en la pregunta donde estaba.
  m = await conAviso()
  await boton(aviso(page), E.seguir).tap()
  await expect(page.getByText(PENDIENTE), `${marca}: «Seguir» retoma la de antes`).toBeVisible({ timeout: 30_000 })
  expect(pedidos.slice(m.antes), `${marca}: «Seguir» no pide nada`).toEqual([])
  expect(await extras(a)).toBe(m.cupo)
  await olvidar(a)

  // Empezar de nuevo: la elegida.
  m = await conAviso()
  await boton(aviso(page), E.empezarDeNuevo).tap()
  await boton(page, E.confirmar.si).tap()
  await esperarPedidos(m.antes)
  await expect(page.getByText(PENDIENTE)).toHaveCount(0)
  // La descartada no queda (la elegida puede haber guardado la suya en el mismo lugar).
  expect((await borrador(a)) ?? '', `${marca}: la vieja se descarta`).not.toContain(PENDIENTE)
  await olvidar(a)
}

/** La tarea hecha en la pantalla: quedan los resultados puestos, con «Practicar otra vez». */
async function hastaLosResultados(a: Alumno, titulo: string, texto: string) {
  await ir(a.page, '/aulas')
  await contenido(a.page).getByRole('listitem').filter({ hasText: titulo }).first().getByRole('button', { name: /^(Empezar tarea|Hacer otro intento)/ }).tap({ timeout: 60_000 })
  await expect(a.page.getByText(texto)).toBeVisible({ timeout: 60_000 })
  await a.page.getByRole('radio', { name: /la correcta/ }).tap()
  await boton(a.page, 'Verificar').tap()
  await boton(a.page, 'Ver resultados').tap()
  await expect(a.page.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 60_000 })
  await expect(boton(a.page, PRACTICA_EXTRA.boton)).toBeVisible({ timeout: 60_000 })
}

// ── EQC15.5 ─────────────────────────────────────────────────────────────────────────────────────

test('1 · «Repasar hoy» general con dos preguntas «q1»: cuenta las dos y quedan dos respuestas; no suma a «A reforzar»', async ({ browser }) => {
  const c = await curso(browser)
  const dos = [
    { titulo: `eqc15 Guía A ${suf}`, texto: 'eqc15 pregunta A, de Sumas', tema: 'Sumas' as const },
    { titulo: `eqc15 Guía B ${suf}`, texto: 'eqc15 pregunta B, de Restas', tema: 'Restas' as const },
  ]
  const tareas: number[] = []
  for (const t of dos) tareas.push(await c.tarea(t.titulo, [pregunta(t.texto, t.tema)]))
  const a = await entrar(browser, c, 'cuenta')
  // Las dos tareas, hechas mal hace tres días y ya vencidas.
  for (let i = 0; i < dos.length; i++) {
    const [f] = (await sql`
      INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
      VALUES (${a.id}, ${c.materia}, 'practico', ARRAY[${dos[i].tema}], 1, 0, 1, 0, false, NOW() - interval '3 days', ${c.grupoId}, ${tareas[i]})
      RETURNING id
    `) as { id: number }[]
    await sql`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name, created_at)
      VALUES (${f.id}, 0, 'q1', ${dos[i].texto}, 'multiple_choice', ${JSON.stringify(['la correcta', 'otra', 'ninguna', 'tampoco'])}::jsonb, 1, 0, ${JSON.stringify({ selectedIndex: 1 })}::jsonb, false, 'Así es.', ${dos[i].tema}, NOW() - interval '3 days')
    `
    await sql`UPDATE classroom_assignments SET due_at = NOW() - interval '1 day' WHERE id = ${tareas[i]}`
  }
  const sembrados = ((await sql`SELECT id FROM quiz_attempts WHERE user_id = ${a.id}`) as { id: number }[]).map((f) => f.id)

  await ir(a.page, '/aulas')
  await expect(contenido(a.page).getByText(REPASO.detalle(2))).toBeVisible({ timeout: 90_000 })
  await boton(a.page, REPASO.empezar).tap()
  let mal = ''
  for (let i = 0; i < 2; i++) {
    await expect(a.page.getByText(new RegExp(`^${i + 1}/2$`))).toBeVisible({ timeout: 60_000 })
    const esA = await a.page.getByText(dos[0].texto).isVisible()
    const esta = dos[esA ? 0 : 1]
    await expect(a.page.getByText(esta.texto)).toBeVisible()
    await expect(a.page.getByRole('radio', { checked: true }), 'la segunda no nace respondida').toHaveCount(0)
    // La primera que sale, bien; la segunda, mal.
    await a.page.getByRole('radio', { name: i === 0 ? /la correcta/ : /ninguna/ }).tap()
    if (i === 1) mal = esta.tema
    await boton(a.page, 'Verificar').tap()
    await a.page.getByRole('button', { name: /^(Siguiente|Ver resultados)$/ }).tap()
  }
  await expect(a.page.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 60_000 })
  await captura(a.page, 'repaso-resultados')
  const [nuevo] = (await sql`SELECT id, total_questions, correct_answers FROM quiz_attempts WHERE user_id = ${a.id} AND NOT (id = ANY(${sembrados}))`) as { id: number; total_questions: number; correct_answers: number }[]
  expect(nuevo).toMatchObject({ total_questions: 2, correct_answers: 1 })
  const respuestas = (await sql`SELECT question_text, is_correct FROM quiz_answers WHERE quiz_attempt_id = ${nuevo.id}`) as { question_text: string; is_correct: boolean }[]
  expect(respuestas.map((r) => r.question_text).sort()).toEqual(dos.map((d) => d.texto))
  expect(respuestas.map((r) => r.is_correct).sort()).toEqual([false, true])
  // El repaso general mezcla materias y no suma a «A reforzar» (lib/store.ts, EQC1.3): el de una materia sí, ver 1b.
  await ir(a.page, '/history')
  await expect(contenido(a.page).getByRole('tab', { name: MI_PROGRESO.pestanas.reforzar(0), exact: true })).toBeVisible({ timeout: 90_000 })
  expect(a.errores).toEqual([])
})

test('1b · el repaso de una materia propia, con dos «q1»: cuenta las dos y la mal llega a «A reforzar»', async ({ browser }) => {
  const contexto = await contextoNuevo(browser)
  const page = await contexto.newPage()
  const id = `eqc15-al-${suf}`
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, nivel, grado, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${`eqc15 Sola ${suf}`}, 'ALUMNO', true, 'Secundario', '3° año', NOW(), NOW())`
  alumnos.push(id)
  await entrarConId(page, id)
  const materia = `eqc15 Economía ${suf}`
  const dia = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10)
  const creada = await pedir<{ id: number }>(page, '/api/autodidacta/materias', { nombre: materia, fechaExamen: dia, unidades: [{ name: 'Unidad 1', topics: [{ name: 'Sumas' }, { name: 'Restas' }] }] })
  const dos = [{ texto: 'eqc15 pregunta A, de Sumas', tema: 'Sumas' }, { texto: 'eqc15 pregunta B, de Restas', tema: 'Restas' }]
  const sembrados: number[] = []
  for (const d of dos) {
    const [f] = (await sql`
      INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, materia_personal_id)
      VALUES (${id}, ${materia}, 'practico', ARRAY[${d.tema}], 1, 0, 1, 0, false, NOW() - interval '3 days', ${creada.id})
      RETURNING id
    `) as { id: number }[]
    sembrados.push(f.id)
    await sql`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name, created_at)
      VALUES (${f.id}, 0, 'q1', ${d.texto}, 'multiple_choice', ${JSON.stringify(['la correcta', 'otra', 'ninguna', 'tampoco'])}::jsonb, 1, 0, ${JSON.stringify({ selectedIndex: 1 })}::jsonb, false, 'Así es.', ${d.tema}, NOW() - interval '3 days')
    `
  }
  // La materia muestra el repaso cuando ya se practicó algo en ella.
  await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema) VALUES (${id}, ${creada.id}, 'practica', '[]'::jsonb)`
  await ir(page, `/autodidacta/${creada.id}`)
  await expect(contenido(page).getByText(REPASO.detalle(2))).toBeVisible({ timeout: 90_000 })
  await boton(page, REPASO.empezar).tap()
  let mal = ''
  for (let i = 0; i < 2; i++) {
    await expect(page.getByText(new RegExp(`^${i + 1}/2$`))).toBeVisible({ timeout: 60_000 })
    const esA = await page.getByText(dos[0].texto).isVisible()
    await expect(page.getByRole('radio', { checked: true }), 'la segunda no nace respondida').toHaveCount(0)
    await page.getByRole('radio', { name: i === 0 ? /la correcta/ : /ninguna/ }).tap()
    if (i === 1) mal = dos[esA ? 0 : 1].tema
    await boton(page, 'Verificar').tap()
    await page.getByRole('button', { name: /^(Siguiente|Ver resultados)$/ }).tap()
  }
  await expect(page.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 60_000 })
  const [nuevo] = (await sql`SELECT id, total_questions, correct_answers FROM quiz_attempts WHERE user_id = ${id} AND NOT (id = ANY(${sembrados}))`) as { id: number; total_questions: number; correct_answers: number }[]
  expect(nuevo).toMatchObject({ total_questions: 2, correct_answers: 1 })
  expect((await sql`SELECT COUNT(*)::int AS n FROM quiz_answers WHERE quiz_attempt_id = ${nuevo.id}`)[0]).toMatchObject({ n: 2 })
  await ir(page, '/history')
  await contenido(page).getByRole('tab', { name: MI_PROGRESO.pestanas.reforzar(1), exact: true }).tap({ timeout: 90_000 })
  await expect
    .poll(async () => ((await sql`SELECT topic_name FROM student_misconceptions WHERE user_id = ${id}`) as { topic_name: string }[]).map((f) => f.topic_name), { timeout: 30_000 })
    .toEqual([mal])
  await captura(page, 'repaso-a-reforzar')
})

// ── EQC15.4 ─────────────────────────────────────────────────────────────────────────────────────

function lugarDeResultados(a: Alumno, titulo: string, texto: string): Lugar {
  return {
    nombre: 'resultados',
    llegar: () => hastaLosResultados(a, titulo, texto),
    tocar: () => boton(a.page, PRACTICA_EXTRA.boton).tap(),
    pide: ['/api/student/practica-extra', '/api/generate-quiz'],
  }
}

/** Un tema flojo en Mi progreso, de una práctica suelta o (el invitado) de la tarea del grupo. */
function lugarDeMiProgreso(a: Alumno, tema: string, conPestanas: boolean): Lugar {
  return {
    nombre: 'mi-progreso',
    llegar: async () => {
      await ir(a.page, '/history')
      if (conPestanas) await contenido(a.page).getByRole('tab', { name: MI_PROGRESO.pestanas.temas, exact: true }).tap({ timeout: 90_000 })
      await expect(contenido(a.page).getByRole('listitem').filter({ hasText: tema }).getByRole('button', { name: /practicar/i }).first()).toBeVisible({ timeout: 90_000 })
    },
    tocar: () => contenido(a.page).getByRole('listitem').filter({ hasText: tema }).getByRole('button', { name: /practicar/i }).first().tap(),
    pide: ['/api/generate-quiz'],
  }
}

test('2 · cuenta: con una práctica a medias, los cuatro lugares la ofrecen antes; sin ella, un toque', async ({ browser }) => {
  const c = await curso(browser)
  const titulo = `eqc15 Guía ${suf}`
  const texto = 'eqc15 pregunta de la guía'
  await c.tarea(titulo, [pregunta(texto, 'Sumas')])
  const a = await entrar(browser, c, 'cuenta')
  // Una práctica suelta con todo mal (Mi progreso), un tema «A reforzar» y algo viejo para repasar.
  const [f] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at)
    VALUES (${a.id}, 'eqc15 Suelta', 'practico', ARRAY['Potencias'], 3, 0, 3, 0, false, NOW() - interval '3 days')
    RETURNING id
  `) as { id: number }[]
  for (let i = 0; i < 3; i++) {
    await sql`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name, created_at)
      VALUES (${f.id}, ${i}, ${`eqc15-s${i}`}, ${`eqc15 repaso ${i + 1}`}, 'multiple_choice', ${JSON.stringify(['la correcta', 'otra'])}::jsonb, 1, 0, ${JSON.stringify({ selectedIndex: 1 })}::jsonb, false, 'Así es.', 'Potencias', NOW() - interval '3 days')
    `
  }
  await sql`INSERT INTO student_misconceptions (user_id, subject, topic_id, topic_name, misconception_type, tip) VALUES (${a.id}, 'eqc15 Suelta', 'potencias', 'Potencias', 'confunde base y exponente', 'Repasá.')`

  const lugares: Lugar[] = [
    lugarDeMiProgreso(a, 'Potencias', true),
    {
      nombre: 'repasar-hoy',
      llegar: async () => {
        await ir(a.page, '/aulas')
        await expect(boton(a.page, REPASO.empezar)).toBeVisible({ timeout: 90_000 })
      },
      tocar: () => boton(a.page, REPASO.empezar).tap(),
      pide: [],
      arranco: (page) => page.getByText(/eqc15 repaso \d/),
    },
    {
      nombre: 'a-reforzar',
      llegar: async () => {
        await ir(a.page, '/history')
        await contenido(a.page).getByRole('tab', { name: MI_PROGRESO.pestanas.reforzar(1), exact: true }).tap({ timeout: 90_000 })
        await expect(contenido(a.page).getByRole('tabpanel').getByRole('button', { name: /^Ver/ }).first()).toBeVisible({ timeout: 60_000 })
      },
      tocar: async () => {
        await contenido(a.page).getByRole('tabpanel').getByRole('button', { name: /^Ver/ }).first().tap()
        await a.page.getByRole('dialog').getByRole('button', { name: ERRORES_QUE_SE_REPITEN.entrenar }).first().tap()
      },
      pide: ['/api/generate-quiz'],
    },
    lugarDeResultados(a, titulo, texto),
  ]
  for (const l of lugares) await test.step(l.nombre, () => probar(a, 'cuenta', l))
  expect(a.errores).toEqual([])
})

test('3 · invitado: resultados de una tarea y Mi progreso ofrecen la práctica a medias', async ({ browser }) => {
  const c = await curso(browser)
  const titulo = `eqc15 Guía ${suf}`
  const texto = 'eqc15 pregunta de la guía'
  const asignacion = await c.tarea(titulo, [pregunta(texto, 'Sumas')])
  const a = await entrar(browser, c, 'invitado')
  const [f] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
    VALUES (${a.id}, ${c.materia}, 'practico', ARRAY['Sumas'], 1, 0, 1, 0, false, NOW() - interval '1 hour', ${c.grupoId}, ${asignacion})
    RETURNING id
  `) as { id: number }[]
  await sql`
    INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name)
    VALUES (${f.id}, 0, 'q1', ${texto}, 'multiple_choice', ${JSON.stringify(['la correcta', 'otra'])}::jsonb, 1, 0, ${JSON.stringify({ selectedIndex: 1 })}::jsonb, false, 'Así es.', 'Sumas')
  `
  await test.step('mi-progreso', () => probar(a, 'invitado', lugarDeMiProgreso(a, 'Sumas', false)))
  await test.step('resultados', () => probar(a, 'invitado', lugarDeResultados(a, titulo, texto)))
  expect(a.errores).toEqual([])
})
