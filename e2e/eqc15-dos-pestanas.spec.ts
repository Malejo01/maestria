/**
 * EQC15.1 · La misma tarea en dos pestañas del mismo celular: ninguna borra lo que hizo la otra, no se entrega dos veces
 * y, con una sola pestaña, ir a otra app y volver no cambia nada. Con cuenta, invitado y un diagnóstico. Sin IA: preguntas
 * numéricas y de opción múltiple, que el servidor corrige solo.
 *
 *   E2E_BASE=http://localhost:3400 npx playwright test e2e/eqc15-dos-pestanas.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { CUESTIONARIO_A_PANTALLA, CUESTIONARIO_EMPEZADO, DIAGNOSTICO, OTRA_PESTANA } from '../lib/textos'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

let sql: Sql
let suf = ''
let docentes: string[] = []
let alumnos: string[] = []
let contextos: BrowserContext[] = []
let errores: string[] = []

test.beforeEach(async () => {
  test.setTimeout(420_000)
  sql = await sqlDeStaging()
  suf = Date.now().toString(36)
  docentes = []
  alumnos = []
  contextos = []
  errores = []
})

test.afterEach(async () => {
  for (const c of contextos) await c.close().catch(() => {})
  for (const id of docentes) await borrarTodo(sql, id, alumnos)
})

async function contextoNuevo(browser: Browser) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(c)
  await sinPrimeraVez(c)
  await c.route('**/api/explain-error', (ruta) => ruta.abort())
  c.on('page', (p) => {
    p.on('pageerror', (error) => errores.push(error.message))
    p.on('console', (m) => {
      if (m.type() === 'error' && /hydrat|did not match|same key/i.test(m.text())) errores.push(m.text().slice(0, 200))
    })
  })
  return c
}

async function pedir<T>(page: Page, ruta: string, data: object): Promise<T> {
  const r = await page.request.post(ruta, { data, timeout: 90_000 })
  expect(r.ok(), `${ruta}: ${r.status()} ${await r.text()}`).toBe(true)
  return (await r.json()) as T
}

const temas = [{ id: 't1', name: 'Sumas' }]
const numerica = (n: number) => ({ id: `eqc15-n${n}-${suf}`, topic: 't1', topicName: 'Sumas', type: 'numeric', question: `¿Cuánto es ${n} + ${n}?`, correctAnswer: n * 2, tolerance: 0, explanation: 'Se suman.' })
const opcion = (n: number) => ({ id: `eqc15-o${n}-${suf}`, topic: 't1', topicName: 'Sumas', type: 'multiple_choice', question: `¿Cuánto es ${n} + ${n}?`, options: [`${n * 2}`, `${n * 2 + 1}`, `${n * 2 + 2}`, `${n * 2 + 3}`], correctAnswer: 0, explanation: 'Se suman.' })

/** Docente de curso con una tarea (o un diagnóstico) de tres preguntas, y un alumno ya en el grupo. */
async function escenario(browser: Browser, { cuenta, diagnostico = false }: { cuenta: boolean; diagnostico?: boolean }) {
  const docenteId = `eqc15-doc-${suf}`
  await crearDocente(sql, { id: docenteId, nombre: 'eqc15 Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(docenteId)
  const docente = await (await contextoNuevo(browser)).newPage()
  await entrarConId(docente, docenteId)
  const materia = `eqc15 Matemática ${suf}`
  const { program } = await pedir<{ program: { id: number } }>(docente, '/api/teacher/programs', {
    subjectName: materia,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(docente, '/api/teacher/classrooms', { teacherProgramId: program.id, name: `eqc15 Curso ${suf}` })
  const titulo = `eqc15 ${diagnostico ? 'Diagnóstico' : 'Guía'} ${suf}`
  const preguntas = diagnostico ? [1, 2, 3].map(opcion) : [1, 2, 3].map(numerica)
  const { quiz } = await pedir<{ quiz: { id: number } }>(docente, '/api/teacher/quizzes', {
    teacherProgramId: program.id, title: titulo, subjectName: materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: 3, questions: preguntas,
  })
  await pedir(docente, `/api/teacher/classrooms/${classroom.id}/assignments`, { teacherQuizId: quiz.id, maxAttempts: 2 })
  const [fila] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${classroom.id} AND teacher_quiz_id = ${quiz.id}`) as { id: number }[]
  if (diagnostico) {
    const [d] = (await sql`INSERT INTO diagnosticos (teacher_id, classroom_id, teacher_program_id, modo) VALUES (${docenteId}, ${classroom.id}, ${program.id}, 'integral') RETURNING id`) as { id: number }[]
    await sql`UPDATE teacher_quizzes SET tipo = 'diagnostico', diagnostico_id = ${d.id} WHERE id = ${quiz.id}`
  }

  const contexto = await contextoNuevo(browser)
  const nombre = `eqc15 ${cuenta ? 'Cuenta' : 'Invitado'} ${suf}`
  let id = ''
  const primera = await contexto.newPage()
  if (cuenta) {
    id = `eqc15-al-${suf}`
    await sql`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, 'ALUMNO', true, NOW(), NOW())`
    alumnos.push(id)
    await entrarConId(primera, id)
  }
  const r = await contexto.request.post('/api/classrooms/join', { data: { code: classroom.join_code, displayName: nombre }, timeout: 90_000 })
  expect(r.ok(), `unir: ${r.status()} ${await r.text()}`).toBe(true)
  if (!cuenta) {
    id = ((await (await contexto.request.get('/api/student/viewer', { timeout: 90_000 })).json()) as { id: string }).id
    alumnos.push(id)
  }
  await primera.close()
  return { contexto, alumnoId: id, titulo, tareaId: fila.id }
}
type Escenario = Awaited<ReturnType<typeof escenario>>

const capa = (page: Page) => page.getByRole('dialog', { name: CUESTIONARIO_A_PANTALLA.etiqueta })
const campo = (page: Page) => capa(page).getByRole('textbox')
const enLa = (page: Page, n: number) => capa(page).getByText(`${n}/3`, { exact: true })
const boton = (page: Page, name: string | RegExp) => capa(page).getByRole('button', { name, exact: typeof name === 'string' })
const pantalla = (page: Page, titulo: string) => page.getByRole('heading', { name: titulo })
const captura = (page: Page, nombre: string) => page.screenshot({ path: `${carpetaDeCapturas('eqc/verif-eqc15')}/${nombre}.png` })

async function misTareas(page: Page) {
  await page.goto('/aulas', { timeout: 90_000 })
  await esperarHidratacion(page)
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
}
const tarjeta = (page: Page, e: Escenario) => contenido(page).getByRole('listitem').filter({ hasText: e.titulo }).first()

/** Una pestaña con la tarea abierta: en la primera pregunta, o en la pantalla de retomar si ya había algo guardado. */
async function abrir(e: Escenario) {
  const page = await e.contexto.newPage()
  await abrirEn(page, e)
  return page
}
async function abrirEn(page: Page, e: Escenario) {
  await misTareas(page)
  await tarjeta(page, e).getByRole('button', { name: /^(Empezar tarea|Seguir la tarea|Empezar el diagnóstico|Seguir el diagnóstico)(:|$)/ }).click({ timeout: 90_000 })
  await expect(capa(page)).toBeVisible({ timeout: 90_000 })
}

async function seguirDondeEstaba(page: Page) {
  await boton(page, CUESTIONARIO_EMPEZADO.seguir).click({ timeout: 60_000 })
}

/** Numérica n (1 a 3): escribe la correcta y verifica, sin pasar a la siguiente. */
async function verificar(page: Page, n: number) {
  await expect(enLa(page, n)).toBeVisible({ timeout: 30_000 })
  await campo(page).fill(String(n * 2))
  await boton(page, 'Verificar').click()
  await expect(boton(page, /^(Siguiente|Ver resultados)$/)).toBeVisible({ timeout: 45_000 })
}
const siguiente = (page: Page) => boton(page, 'Siguiente').click()

/** «Ver resultados» y que quede guardado en la base. */
async function entregar(page: Page, e: Escenario) {
  await boton(page, 'Ver resultados').click()
  await expect.poll(() => intentos(e), { timeout: 60_000 }).toHaveLength(1)
  await expect(page.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 60_000 })
}

const intentos = async (e: Escenario) =>
  (await sql`SELECT a.id, a.correct_answers, a.total_questions, (SELECT COUNT(*)::int FROM quiz_answers r WHERE r.quiz_attempt_id = a.id) AS respuestas
             FROM quiz_attempts a WHERE a.user_id = ${e.alumnoId} AND a.assignment_id = ${e.tareaId}`) as { id: number; correct_answers: number; total_questions: number; respuestas: number }[]

/** Cuántas respuestas hay en el borrador de esta tarea, en este celular. */
const enElBorrador = (page: Page, e: Escenario) =>
  page.evaluate((tarea) => {
    for (const [clave, valor] of Object.entries(localStorage)) {
      if (!clave.includes(tarea) || clave.includes('entregada') || clave.includes('reinicio')) continue
      try {
        const b = JSON.parse(valor as string) as { answers?: unknown[] }
        if (b.answers) return b.answers.length
      } catch {
        // No es el borrador.
      }
    }
    return 0
  }, `tarea-${e.tareaId}`)

/** Ir a otra app y volver. */
async function irYVolver(page: Page) {
  for (const estado of ['hidden', 'visible']) {
    await page.evaluate((v) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v })
      document.dispatchEvent(new Event('visibilitychange'))
    }, estado)
    await page.waitForTimeout(400)
  }
}

for (const cuenta of [true, false]) {
  const quien = cuenta ? 'con cuenta' : 'invitado'

  test(`a · ${quien}: responden la 1 en A; B avisa, pasa a la 2 y lo que escribe ahí no se pierde`, async ({ browser }) => {
    const e = await escenario(browser, { cuenta })
    const a = await abrir(e)
    const b = await abrir(e)
    await expect(enLa(b, 1)).toBeVisible()

    await verificar(a, 1)
    await expect(capa(b).getByText(OTRA_PESTANA.sumadas), 'B avisa').toBeVisible({ timeout: 30_000 })
    await expect(enLa(b, 2)).toBeVisible()
    await captura(b, `dos-pestanas-sumadas-${cuenta ? 'cuenta' : 'invitado'}`)
    await sinViolacionesGraves(b, `aviso de la otra pestaña ${quien}`)

    await campo(b).fill('7')
    await siguiente(a) // A guarda otra vez: a B no le llega nada nuevo.
    await irYVolver(b)
    await expect(enLa(b, 2), 'B sigue en la 2').toBeVisible()
    await expect(campo(b), 'conserva lo escrito').toHaveValue('7')

    // B responde la 2 y A se entera.
    await verificar(b, 2)
    await expect(capa(a).getByText(OTRA_PESTANA.sumadas)).toBeVisible({ timeout: 30_000 })
    await expect(enLa(a, 3)).toBeVisible()
    expect(await enElBorrador(a, e), 'las dos guardadas').toBe(2)
    expect(await intentos(e)).toHaveLength(0)
    expect(errores).toEqual([])
  })

  test(`b · ${quien}: recargar A después de responder en B: «Seguir» trae las de las dos`, async ({ browser }) => {
    const e = await escenario(browser, { cuenta })
    const a = await abrir(e)
    await verificar(a, 1)
    await siguiente(a)
    const b = await abrir(e)
    await seguirDondeEstaba(b)
    await verificar(b, 2)

    await a.reload({ timeout: 90_000 })
    await abrirEn(a, e)
    await expect(capa(a)).toContainText('2 de 3', { timeout: 30_000 })
    await seguirDondeEstaba(a)
    await verificar(a, 3)
    await entregar(a, e)
    const [fila] = await intentos(e)
    expect(fila).toMatchObject({ correct_answers: 3, total_questions: 3, respuestas: 3 })
    await expect(pantalla(b, OTRA_PESTANA.entregada.titulo)).toBeVisible({ timeout: 30_000 })
    expect(errores).toEqual([])
  })

  test(`c · ${quien}: entregada en A: B lo dice, no deja seguir y queda un solo intento`, async ({ browser }) => {
    const e = await escenario(browser, { cuenta })
    const a = await abrir(e)
    const b = await abrir(e)
    for (const n of [1, 2, 3]) {
      await verificar(a, n)
      if (n < 3) await siguiente(a)
    }
    await entregar(a, e)
    await expect(pantalla(b, OTRA_PESTANA.entregada.titulo)).toBeVisible({ timeout: 30_000 })
    await expect(pantalla(b, OTRA_PESTANA.entregada.titulo), 'el foco va al título').toBeFocused()
    await expect(campo(b)).toHaveCount(0)
    await expect(boton(b, /^(Verificar|Ver resultados)$/)).toHaveCount(0)
    await captura(b, `dos-pestanas-entregada-${cuenta ? 'cuenta' : 'invitado'}`)
    await sinViolacionesGraves(b, `ya la entregaste ${quien}`)
    await b.getByRole('button', { name: CUESTIONARIO_EMPEZADO.volverAMisTareas, exact: true }).click()
    await expect(tarjeta(b, e)).toBeVisible({ timeout: 60_000 })
    await expect(tarjeta(b, e).getByRole('button', { name: /^Seguir/ })).toHaveCount(0)
    await misTareas(b)
    await expect(tarjeta(b, e).getByRole('button', { name: /^Seguir/ })).toHaveCount(0)
    expect(await intentos(e)).toHaveLength(1)
    expect(await enElBorrador(b, e), 'no quedó un borrador resucitado').toBe(0)
    expect(errores).toEqual([])
  })

  test(`d · ${quien}: todo respondido en A sin entregar: B ofrece ver los resultados, y sale un solo intento`, async ({ browser }) => {
    const e = await escenario(browser, { cuenta })
    const a = await abrir(e)
    const b = await abrir(e)
    for (const n of [1, 2, 3]) {
      await verificar(a, n)
      if (n < 3) await siguiente(a)
    }
    await expect(pantalla(b, OTRA_PESTANA.todas.titulo)).toBeVisible({ timeout: 30_000 })
    await captura(b, `dos-pestanas-todas-${cuenta ? 'cuenta' : 'invitado'}`)
    await sinViolacionesGraves(b, `todo respondido en la otra ${quien}`)
    await irYVolver(b)
    expect(await intentos(e), 'no entrega sola').toHaveLength(0)
    await b.getByRole('button', { name: OTRA_PESTANA.todas.ver, exact: true }).click()
    await expect.poll(() => intentos(e), { timeout: 60_000 }).toHaveLength(1)
    const [fila] = await intentos(e)
    expect(fila).toMatchObject({ correct_answers: 3, total_questions: 3, respuestas: 3 })
    // A estaba en «Ver resultados»: ya no puede volver a entregar.
    await expect(pantalla(a, OTRA_PESTANA.entregada.titulo)).toBeVisible({ timeout: 30_000 })
    await a.waitForTimeout(3000)
    expect(await intentos(e)).toHaveLength(1)
    expect(errores).toEqual([])
  })

  test(`e · ${quien}, una sola pestaña: ir a otra app y volver no cambia nada, y se entrega normal`, async ({ browser }) => {
    const e = await escenario(browser, { cuenta })
    const page = await abrir(e)
    const sinRastroDeOtra = async (cuando: string) => {
      for (const texto of [OTRA_PESTANA.sumadas, OTRA_PESTANA.todas.titulo, OTRA_PESTANA.entregada.titulo]) await expect(page.getByText(texto), cuando).toHaveCount(0)
    }
    // A medio escribir.
    await campo(page).fill('2')
    await irYVolver(page)
    await expect(campo(page)).toHaveValue('2')
    await verificar(page, 1)
    await irYVolver(page)
    await expect(enLa(page, 1)).toBeVisible()
    await sinRastroDeOtra('verificada')

    // «Tenés un cuestionario empezado».
    await misTareas(page)
    await abrirEn(page, e)
    const empezarDeNuevo = boton(page, CUESTIONARIO_EMPEZADO.empezarDeNuevo)
    await expect(empezarDeNuevo).toBeVisible({ timeout: 30_000 })
    const antes = await capa(page).innerText()
    await irYVolver(page)
    await irYVolver(page)
    expect(await capa(page).innerText(), 'todo sigue igual').toBe(antes)
    await expect(empezarDeNuevo).toBeVisible()
    await captura(page, `una-pestana-retomar-${cuenta ? 'cuenta' : 'invitado'}`)
    await sinRastroDeOtra('retomar')

    await seguirDondeEstaba(page)
    if (await boton(page, 'Siguiente').isVisible()) await siguiente(page)
    await verificar(page, 2)
    await siguiente(page)
    await irYVolver(page)
    await verificar(page, 3)
    await irYVolver(page)
    await entregar(page, e)
    await irYVolver(page)
    await sinRastroDeOtra('resultados')
    const filas = await intentos(e)
    expect(filas).toHaveLength(1)
    expect(filas[0]).toMatchObject({ correct_answers: 3, total_questions: 3, respuestas: 3 })
    expect(errores).toEqual([])
  })

  test(`f · ${quien}, diagnóstico: lo de A llega a B, y entregado en A no se entrega dos veces`, async ({ browser }) => {
    const e = await escenario(browser, { cuenta, diagnostico: true })
    const empezar = async (page: Page) => {
      await capa(page).getByRole('button', { name: DIAGNOSTICO.alumno.empezar, exact: true }).click({ timeout: 60_000 })
      await expect(enLa(page, 1)).toBeVisible()
    }
    const a = await abrir(e)
    const b = await abrir(e)
    await empezar(a)
    await empezar(b)
    const responder = async (page: Page, ultima: boolean) => {
      await capa(page).getByRole('radio').first().click()
      await boton(page, ultima ? 'Terminar' : 'Siguiente').click()
    }
    await responder(a, false)
    await expect(capa(b).getByText(OTRA_PESTANA.sumadas)).toBeVisible({ timeout: 30_000 })
    await expect(enLa(b, 2)).toBeVisible()
    await capa(b).getByRole('radio').first().click()
    await irYVolver(b)
    await expect(capa(b).getByRole('radio').first(), 'lo elegido en B sigue').toBeChecked()

    await expect(enLa(a, 2)).toBeVisible()
    await responder(a, false)
    await expect(enLa(a, 3)).toBeVisible()
    await responder(a, true)
    await expect.poll(() => intentos(e), { timeout: 60_000 }).toHaveLength(1)
    await expect(pantalla(b, OTRA_PESTANA.entregada.titulo)).toBeVisible({ timeout: 30_000 })
    await b.waitForTimeout(3000)
    const filas = await intentos(e)
    expect(filas).toHaveLength(1)
    expect(filas[0]).toMatchObject({ total_questions: 3, respuestas: 3 })
    expect(errores).toEqual([])
  })
}
