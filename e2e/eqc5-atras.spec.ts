/**
 * EQC5.1 · El botón «atrás» del teléfono con el cuestionario abierto, a 390x844.
 *
 * «Atrás» en las preguntas pregunta si salís (y no se pierde lo respondido), en los resultados vuelve a Mis tareas, y con la capa
 * cerrada vuelve a la pantalla anterior de verdad, sin un «atrás» de más. Sin IA. Datos `eqc-` en staging; se borran por id.
 * `goBack()` no reproduce que Chrome saltee entradas agregadas sin un toque: eso se prueba en un Android real.
 *
 *   E2E_BASE=http://localhost:3400 npx playwright test e2e/eqc5-atras.spec.ts
 */
import { expect, test, type Page } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

const suf = Date.now().toString(36)
const docenteId = `eqc-atras-docente-${suf}`
const alumnoId = `eqc-atras-alumna-${suf}`
const materia = `eqc-atras Fracciones ${suf}`
let sql: Sql
let programaId: number | null = null
let codigo = ''

const preguntas = [1, 2].map((n) => ({
  id: `eqc-atras-q${n}-${suf}`,
  type: 'multiple_choice',
  topic: 't1',
  topicName: 'Fracciones',
  question: `Pregunta ${n}: ¿cuánto es la mitad de ${n * 2}?`,
  options: [String(n), String(n + 1), String(n + 2), String(n + 3)],
  correctAnswer: 0,
  explanation: 'La mitad es dividir por dos.',
}))

test.describe('EQC5.1 · «atrás» en el cuestionario', () => {
  test.beforeAll(async ({ browser }) => {
    test.setTimeout(600_000)
    sql = await sqlDeStaging()
    await crearDocente(sql, { id: docenteId, nombre: 'eqc-atras Docente Prueba', modalidad: 'curso', planPago: true })
    const contexto = await browser.newContext({ baseURL: BASE })
    const page = await contexto.newPage()
    await page.goto('/', { timeout: 120_000 })
    await entrarConId(page, docenteId)
    const temas = [{ id: 't1', name: 'Fracciones' }]
    const ok = async <T>(url: string, data: unknown) => {
      const res = await page.request.post(url, { data, timeout: 90_000 })
      expect(res.ok(), await res.text()).toBe(true)
      return (await res.json()) as T
    }
    const programa = await ok<{ program: { id: number } }>('/api/teacher/programs', {
      subjectName: materia,
      units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
      pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
      nivel: 'Secundario',
      grado: '1er Año',
      createdFrom: 'manual',
    })
    programaId = programa.program.id
    const aula = await ok<{ classroom: { id: number; join_code: string } }>('/api/teacher/classrooms', { teacherProgramId: programaId, name: `eqc-atras Grupo ${suf}` })
    codigo = aula.classroom.join_code
    const quiz = await ok<{ quiz: { id: number } }>('/api/teacher/quizzes', {
      teacherProgramId: programaId, title: `eqc-atras Tarea ${suf}`, subjectName: materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: preguntas.length, questions: preguntas,
    })
    await ok(`/api/teacher/classrooms/${aula.classroom.id}/assignments`, { teacherQuizId: quiz.quiz.id, maxAttempts: 3 })
    await contexto.close()
    await sql`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at) VALUES (${alumnoId}, ${`${alumnoId}@staging.invalid`}, 'eqc-atras Alumna Prueba', 'ALUMNO', true, NOW(), NOW())`
  })

  test.afterAll(async () => {
    if (!sql) return
    await sql`DELETE FROM student_misconceptions WHERE user_id = ${alumnoId}`
    await sql`DELETE FROM quiz_attempts WHERE user_id = ${alumnoId}`
    if (programaId) await sql`DELETE FROM teacher_programs WHERE id = ${programaId} AND user_id = ${docenteId}`
    await sql`DELETE FROM users WHERE id = ${alumnoId}`
    await sql`DELETE FROM users WHERE id = ${docenteId}`
  })

  const capa = (page: Page) => page.locator('[data-capa-del-cuestionario]') // fuera de #contenido: la capa
  const salida = (page: Page) => page.getByRole('dialog', { name: '¿Salís del cuestionario?' })
  const opciones = (page: Page) => capa(page).locator('main [role="radio"]')

  async function empezar(page: Page) {
    const boton = page.getByRole('listitem').filter({ hasText: materia }).first().getByRole('button', { name: /Empezar tarea|Seguir la tarea/ })
    await expect(boton).toBeVisible({ timeout: 90_000 })
    await boton.tap()
    await expect(capa(page)).toBeVisible({ timeout: 90_000 })
  }

  test('en las preguntas se queda, en los resultados vuelve a Mis tareas y después a la pantalla anterior', async ({ browser }) => {
    test.setTimeout(600_000)
    const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'es-AR' })
    await sinPrimeraVez(contexto)
    const page = await contexto.newPage()
    await page.goto('/', { timeout: 120_000 })
    await entrarConId(page, alumnoId)
    expect((await page.request.post('/api/classrooms/join', { data: { code: codigo } })).ok()).toBe(true)

    // La pantalla anterior, y Mis tareas navegando dentro de la app.
    const irAMisTareas = async () => {
      await page.getByRole('link', { name: 'Mis tareas' }).filter({ visible: true }).first().tap()
      await expect(page).toHaveURL(/\/aulas/, { timeout: 90_000 })
    }
    await page.goto('/history', { timeout: 120_000 })
    await irAMisTareas()

    // Salir por el diálogo: después, un solo «atrás» lleva a la pantalla anterior.
    await empezar(page)
    await capa(page).getByRole('button', { name: 'Salir del cuestionario' }).tap()
    await salida(page).getByRole('button', { name: 'Salir', exact: true }).tap()
    await expect(capa(page)).toBeHidden()
    await page.goBack()
    await expect(page).toHaveURL(/\/history/)
    await irAMisTareas()

    await empezar(page)
    await opciones(page).nth(0).tap()
    await page.goBack()
    await expect(salida(page)).toBeVisible()
    await page.goBack()
    await expect(salida(page)).toBeHidden()
    await expect(opciones(page).nth(0)).toHaveAttribute('aria-checked', 'true')
    await page.goBack()
    await expect(salida(page)).toBeVisible()
    await page.getByRole('button', { name: 'Seguir respondiendo' }).tap()
    await expect(page).toHaveURL(/\/aulas/)

    await page.getByRole('button', { name: 'Verificar' }).tap()
    await page.getByRole('button', { name: /Siguiente/ }).tap()
    await opciones(page).nth(0).tap()
    await page.getByRole('button', { name: 'Verificar' }).tap()
    await page.getByRole('button', { name: /Ver resultados/ }).tap()
    await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible({ timeout: 90_000 })

    await page.goBack()
    await expect(capa(page)).toBeHidden({ timeout: 30_000 })
    await expect(page).toHaveURL(/\/aulas/)

    await page.goBack()
    await expect(page).toHaveURL(/\/history/)
    await contexto.close()
  })
})
