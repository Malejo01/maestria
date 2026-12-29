/**
 * EQE3 · Los pendientes chicos que dejó el equipo A: la barra de «Me preparo solo» antes de la primera materia, los anchos de
 * Practicar en tableta y la consigna larga que se pliega desde el pie.
 *
 *   E2E_BASE=http://localhost:3410 npx playwright test e2e/eqe3-pendientes.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion } from './az-ayudas'
import { BASE } from './base'
import { NAVEGACION } from '../lib/textos'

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

async function alumnaNueva(browser: Browser, apodo: string) {
  const id = `eqe3-al-${apodo}-${suf}`
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, nivel, grado, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${`eqe3 ${apodo}`}, 'ALUMNO', true, 'Secundario', '1er Año', NOW(), NOW())`
  alumnos.push(id)
  const page = await (await contexto(browser)).newPage()
  await entrarConId(page, id)
  return { id, page }
}

test('a · sin materias, la barra ya dice «Mis materias» en «Me preparo solo»', async ({ browser }) => {
  const { page, id } = await alumnaNueva(browser, 'sola')
  await page.goto('/practicar', { timeout: 90_000 })
  await esperarHidratacion(page)
  await page.reload()
  await page.goto('/autodidacta', { timeout: 90_000 })
  await esperarHidratacion(page)
  const activa = page.locator('nav a[aria-current="page"]:visible').first()
  await expect(activa).toContainText(NAVEGACION.alumno.materias, { timeout: 60_000 })
  await sql`DELETE FROM users WHERE id = ${id}`
})

test('b · Practicar en tableta: los bloques comparten el ancho, y la consigna larga se pliega desde el pie', async ({ browser }) => {
  const docenteId = `eqe3-doc-${suf}`
  await crearDocente(sql, { id: docenteId, nombre: 'eqe3 Docente', modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(docenteId)
  const page = await (await contexto(browser)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => { await b.click() })
  await entrarConId(page, docenteId)
  const materia = `eqe3 Lengua ${suf}`
  const { program } = await pedir<{ program: { id: number } }>(page, '/api/teacher/programs', {
    subjectName: materia, units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario', grado: '1er Año', createdFrom: 'manual',
  })
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: program.id, name: `eqe3 Curso ${suf}` })
  const larga = Array.from({ length: 12 }, (_, i) => `eqe3 Renglón ${i + 1}: leé el texto y explicá con tus palabras qué pasa.`).join('\n')
  const { quiz } = await pedir<{ quiz: { id: number } }>(page, '/api/teacher/quizzes', {
    teacherProgramId: program.id, title: `eqe3 Guía ${suf}`, subjectName: materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: 1,
    questions: [{ id: 'l1', topic: 't1', topicName: 'Sumas', question: larga, explanation: 'Se mira.', type: 'essay', rubrica: [{ criterio: 'Explica' }, { criterio: 'Da un ejemplo' }] }],
  })
  await pedir(page, `/api/teacher/classrooms/${classroom.id}/assignments`, { teacherQuizId: quiz.id, maxAttempts: 1 })
  const [{ id: tarea }] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${classroom.id}`) as { id: number }[]
  const a = await alumnaNueva(browser, 'ana')
  await pedir(a.page, '/api/classrooms/join', { code: classroom.join_code, displayName: 'eqe3 Ana' })
  await pedir(a.page, '/api/quiz/save-result', {
    subject: materia, mode: 'practico', topics: ['Sumas'], totalQuestions: 1, correctAnswers: 0, ungradedAnswers: 1, score: 0, assignmentId: tarea,
    answers: [{ questionId: 'l1', type: 'essay', seleccionServidor: { type: 'essay', value: 'Porque sí, y doy un ejemplo.' } }],
  })

  await page.goto('/teacher/correcciones', { timeout: 90_000 })
  await esperarHidratacion(page)
  const detalle = contenido(page).locator('details', { hasText: 'eqe3 Renglón 12' }).first()
  await detalle.locator('summary').click({ timeout: 60_000 })
  const alPie = detalle.getByRole('button')
  await alPie.click()
  await expect(detalle).not.toHaveAttribute('open', /.*/)
  await expect(detalle.locator('summary')).toBeFocused()

  for (const ancho of [768, 1024]) {
    await a.page.setViewportSize({ width: ancho, height: 1024 })
    await a.page.goto('/practicar', { timeout: 90_000 })
    await esperarHidratacion(a.page)
    await expect(a.page.locator('[data-seccion="temas-de-tu-profe"]')).toBeVisible({ timeout: 60_000 })
    const anchos = await a.page.evaluate(() => [...document.querySelectorAll('#contenido [class*="max-w-"][class*="mx-auto"]')].filter((e) => e.getBoundingClientRect().height > 0 && !e.querySelector('[class*="max-w-"][class*="mx-auto"]')).map((e) => Math.round(e.getBoundingClientRect().width)))
    console.log(`[eqe3 b] ${ancho}: ${JSON.stringify(anchos)}`)
    expect(new Set(anchos.filter((x) => x > 400)).size, `anchos a ${ancho}`).toBe(1)
  }
})
