/**
 * EQE2.2 · Cambiar el nombre y borrar la cuenta, contra la base de verdad. El borrado corre solo sobre cuentas que crea este
 * archivo. Se cuentan las filas de los demás antes y después: a nadie más se le borra nada.
 *
 *   E2E_BASE=http://localhost:3410 npx playwright test e2e/eqe2-cuenta.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { BAJA_DE_CUENTA as T, DATOS_DE_LA_CUENTA as D } from '../lib/textos'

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
  for (const id of alumnos) await sql`DELETE FROM pagos WHERE user_id = ${id}`.catch(() => {})
  for (const id of docentes) await borrarTodo(sql, id, alumnos)
  for (const id of alumnos) await sql`DELETE FROM users WHERE id = ${id}`
})

async function contexto(browser: Browser, ancho = 390) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(c)
  await sinPrimeraVez(c)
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
}
const captura = (page: Page, nombre: string) => {
  const c = carpetaDeCapturas('eqc/verif-eqe2')
  mkdirSync(c, { recursive: true })
  return page.screenshot({ path: `${c}/${nombre}.png`, fullPage: true })
}
const sinDesborde = async (page: Page, donde: string) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), donde).toBeLessThanOrEqual(0)

const temas = [{ id: 't1', name: 'Sumas' }]

async function docenteConCurso(browser: Browser, apodo = 'doc') {
  const id = `eqe2-${apodo}-${suf}`
  await crearDocente(sql, { id, nombre: `eqe2 Docente ${apodo}`, modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(id)
  const page = await (await contexto(browser)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => { await b.click() })
  await entrarConId(page, id)
  const materia = `eqe2 Matemática ${apodo} ${suf}`
  const { program } = await pedir<{ program: { id: number } }>(page, '/api/teacher/programs', {
    subjectName: materia, units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario', grado: '1er Año', createdFrom: 'manual',
  })
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: program.id, name: `eqe2 Curso ${apodo} ${suf}` })
  const { quiz } = await pedir<{ quiz: { id: number } }>(page, '/api/teacher/quizzes', {
    teacherProgramId: program.id, title: `eqe2 Guía ${suf}`, subjectName: materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: 1,
    questions: [{ id: 'e1', topic: 't1', topicName: 'Sumas', question: '¿Cuánto es 5 + 5?', explanation: 'Se suman.', type: 'numeric', correctAnswer: 10 }],
  })
  await pedir(page, `/api/teacher/classrooms/${classroom.id}/assignments`, { teacherQuizId: quiz.id, maxAttempts: 2 })
  const [{ id: tarea }] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${classroom.id}`) as { id: number }[]
  return { id, page, codigo: classroom.join_code, cursoId: classroom.id, tarea, materia }
}
type Docente = Awaited<ReturnType<typeof docenteConCurso>>

async function alumnaConCuenta(browser: Browser, apodo: string) {
  const id = `eqe2-al-${apodo}-${suf}`
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${`eqe2 ${apodo}`}, 'ALUMNO', true, NOW(), NOW())`
  alumnos.push(id)
  const page = await (await contexto(browser)).newPage()
  await entrarConId(page, id)
  return { id, page, nombre: `eqe2 ${apodo}` }
}
async function entregar(a: { page: Page; nombre: string }, d: Docente) {
  await pedir(a.page, '/api/classrooms/join', { code: d.codigo, displayName: a.nombre })
  await pedir(a.page, '/api/quiz/save-result', {
    subject: d.materia, mode: 'practico', topics: ['Sumas'], totalQuestions: 1, correctAnswers: 0, ungradedAnswers: 0, score: 0, assignmentId: d.tarea,
    answers: [{ questionId: 'e1', type: 'numeric', seleccionServidor: { type: 'numeric', value: 10 } }],
  })
}
const cuantos = async (id: string) => {
  const [f] = (await sql`
    SELECT (SELECT COUNT(*) FROM users WHERE id = ${id})::int AS cuenta, (SELECT COUNT(*) FROM quiz_attempts WHERE user_id = ${id})::int AS intentos,
           (SELECT COUNT(*) FROM classroom_members WHERE user_id = ${id})::int AS cursos, (SELECT COUNT(*) FROM teacher_programs WHERE user_id = ${id})::int AS materias
  `) as { cuenta: number; intentos: number; cursos: number; materias: number }[]
  return f
}

async function borrarDesdeLaApp(page: Page, nombre: string) {
  await ir(page, '/cuenta')
  await contenido(page).getByRole('link', { name: new RegExp(T.titulo) }).click()
  await expect(contenido(page).getByRole('heading', { name: T.seBorra })).toBeVisible({ timeout: 60_000 })
  await sinDesborde(page, nombre)
  await sinViolacionesGraves(page, `qué se borra · ${nombre}`)
  await captura(page, `borrar-${nombre}-390`)
  const texto = await contenido(page).innerText()
  await contenido(page).getByRole('button', { name: T.abrir, exact: true }).click()
  const dialogo = page.getByRole('alertdialog')
  await expect(dialogo.getByRole('button', { name: T.dialogo.cancelar })).toBeFocused()
  // Sin la palabra no borra nada.
  await dialogo.getByRole('button', { name: T.dialogo.confirmar }).click()
  await expect(dialogo).toContainText(T.dialogo.falta('BORRAR'))
  await sinViolacionesGraves(page, `confirmar · ${nombre}`)
  await captura(page, `confirmar-${nombre}-390`)
  await dialogo.getByRole('textbox').fill('BORRAR')
  await dialogo.getByRole('button', { name: T.dialogo.confirmar }).click()
  await expect(page).toHaveURL(/\/cuenta-borrada/, { timeout: 90_000 })
  await expect(page.getByRole('heading', { name: T.borrada.titulo })).toBeVisible()
  return texto
}

test('a · el nombre: se ve en el menú y en la lista de la docente, y se respeta el que ella puso', async ({ browser }) => {
  const d = await docenteConCurso(browser)
  const otra = await docenteConCurso(browser, 'otra')
  const a = await alumnaConCuenta(browser, 'Ana')
  await pedir(a.page, '/api/classrooms/join', { code: d.codigo, displayName: a.nombre })
  await pedir(a.page, '/api/classrooms/join', { code: otra.codigo, displayName: a.nombre })
  await sql`UPDATE classroom_members SET display_name = 'eqe2 Anita la de 3°' WHERE user_id = ${a.id} AND classroom_id = ${otra.cursoId}`

  await ir(a.page, '/cuenta')
  const nombre = contenido(a.page).getByRole('textbox', { name: D.nombre })
  await expect(nombre).toHaveValue(a.nombre)
  await sinDesborde(a.page, 'cuenta del alumno')
  await sinViolacionesGraves(a.page, 'cuenta del alumno')
  await captura(a.page, 'cuenta-alumna-390')
  await nombre.fill('   ')
  await contenido(a.page).getByRole('button', { name: D.guardar }).click()
  await expect(contenido(a.page).getByText(D.guardado)).toHaveCount(0)
  await nombre.fill('  eqe2  Ana   Ruiz ')
  await contenido(a.page).getByRole('button', { name: D.guardar }).click()
  await expect(contenido(a.page).getByText(D.guardado)).toBeVisible({ timeout: 60_000 })
  await expect(nombre).toHaveValue('eqe2 Ana Ruiz')

  const copias = (await sql`SELECT classroom_id, display_name FROM classroom_members WHERE user_id = ${a.id}`) as { classroom_id: number; display_name: string }[]
  expect(Object.fromEntries(copias.map((c) => [c.classroom_id, c.display_name]))).toEqual({ [d.cursoId]: 'eqe2 Ana Ruiz', [otra.cursoId]: 'eqe2 Anita la de 3°' })
  await a.page.reload()
  await expect(contenido(a.page).getByRole('textbox', { name: D.nombre })).toHaveValue('eqe2 Ana Ruiz', { timeout: 60_000 })
  const sesion = (await (await a.page.request.get('/api/auth/session')).json()) as { user?: { name?: string } }
  expect(sesion.user?.name).toBe('eqe2 Ana Ruiz')
})

test('b · la alumna borra su cuenta: se va lo suyo, queda lo de los demás, y otra pestaña vieja no la recrea', async ({ browser }) => {
  const d = await docenteConCurso(browser)
  const a = await alumnaConCuenta(browser, 'Ana')
  const b = await alumnaConCuenta(browser, 'Bea')
  await entregar(a, d)
  await entregar(b, d)
  const deBea = await cuantos(b.id)
  const deLaDocente = await cuantos(d.id)

  // El mismo ingreso, abierto en otro aparato.
  const vieja = await (await contexto(browser)).newPage()
  await entrarConId(vieja, a.id)

  const texto = await borrarDesdeLaApp(a.page, 'alumna')
  expect(texto).toContain(T.tareasEntregadas(1))
  expect(texto).toContain(T.cursosDeAlumno(1))
  expect(await cuantos(a.id)).toEqual({ cuenta: 0, intentos: 0, cursos: 0, materias: 0 })
  expect(await cuantos(b.id)).toEqual(deBea)
  expect(await cuantos(d.id)).toEqual(deLaDocente)
  expect(((await (await a.page.request.get('/api/auth/session')).json()) as { user?: unknown } | null)?.user).toBeUndefined()

  const r = await vieja.request.post('/api/quiz/save-result', {
    data: { subject: 'eqe2', mode: 'practico', topics: ['Sumas'], totalQuestions: 1, correctAnswers: 1, ungradedAnswers: 0, score: 10, answers: [] },
  })
  expect(r.status()).toBe(401)
  await vieja.goto('/aulas', { timeout: 90_000 })
  await expect(vieja.locator('body')).not.toContainText('Application error')
  expect((await cuantos(a.id)).cuenta).toBe(0)
})

test('c · la docente borra su cuenta: sus cursos se van y la alumna conserva su intento', async ({ browser }) => {
  const d = await docenteConCurso(browser)
  const a = await alumnaConCuenta(browser, 'Ana')
  await entregar(a, d)
  const texto = await borrarDesdeLaApp(d.page, 'docente')
  expect(texto).toContain(T.materias(1))
  expect(texto).toContain(T.alumnos(1))
  expect(texto).toContain(T.notasDeAlumnos(1))
  expect(await cuantos(d.id)).toEqual({ cuenta: 0, intentos: 0, cursos: 0, materias: 0 })
  expect(await cuantos(a.id)).toEqual({ cuenta: 1, intentos: 1, cursos: 0, materias: 0 })
  const [intento] = (await sql`SELECT score, classroom_id, assignment_id FROM quiz_attempts WHERE user_id = ${a.id}`) as { score: string; classroom_id: number | null; assignment_id: number | null }[]
  expect([Number(intento.score), intento.classroom_id, intento.assignment_id]).toEqual([10, null, null])
  // Lo que ve la alumna después: Mi progreso conserva el intento con lo que tuvo bien (sin la nota: EQC1.9).
  await ir(a.page, '/history')
  await expect(contenido(a.page)).toContainText('1 de 1 bien', { timeout: 60_000 })
  await ir(a.page, '/aulas')
  await expect(a.page.locator('body')).not.toContainText('Application error')
})

test('d · los frenos: un pago reciente sin resolver y un pedido de otro sitio', async ({ browser }) => {
  const a = await alumnaConCuenta(browser, 'Ana')
  const otroSitio = await a.page.request.fetch('/api/cuenta/baja', { method: 'DELETE', data: { confirmacion: 'BORRAR' }, headers: { Origin: 'https://otro.invalid', 'Sec-Fetch-Site': 'cross-site' } })
  expect(otroSitio.status()).toBe(403)
  const sinPalabra = await a.page.request.fetch('/api/cuenta/baja', { method: 'DELETE', data: { confirmacion: 'si' }, headers: { Origin: BASE } })
  expect(sinPalabra.status()).toBe(400)

  await sql`INSERT INTO pagos (user_id, plan, forma, monto_lista, monto, estado) VALUES (${a.id}, 'pase_alumno', 'pase', 100, 100, 'pendiente')`
  await ir(a.page, '/cuenta/borrar')
  await expect(contenido(a.page)).toContainText(T.bloqueos.pago_pendiente, { timeout: 60_000 })
  await expect(contenido(a.page).getByRole('button', { name: T.abrir, exact: true })).toHaveCount(0)
  await captura(a.page, 'borrar-frenada-390')
  const r = await a.page.request.fetch('/api/cuenta/baja', { method: 'DELETE', data: { confirmacion: 'BORRAR' }, headers: { Origin: BASE } })
  expect(r.status()).toBe(409)
  expect(((await r.json()) as { codigo: string }).codigo).toBe('pago_pendiente')
  expect((await cuantos(a.id)).cuenta).toBe(1)
})
