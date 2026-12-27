/**
 * EQC2.2 · Tocar «Empezar tarea» antes de que la página responda: se ve que lo recibió y la tarea se abre sola, una vez.
 *
 * El JavaScript se retiene hasta después del toque. No usa IA. Datos `eqc-t-`; el afterAll borra por id lo que creó.
 *
 *   E2E_BASE=http://localhost:3400 npx playwright test e2e/eqc2-toque-temprano.spec.ts
 */
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'

const RECIBIDO = 'Ya lo tenemos. Se abre apenas termine de cargar la página.'
const suf = Date.now().toString(36)
const docenteId = `eqc-t-doc-${suf}`
const alumnaId = `eqc-t-alu-${suf}`
let programaId: number | null = null

const PREGUNTAS = [1, 2, 3].map((n) => ({
  id: `eqc-t-q${n}-${suf}`,
  topic: 't1',
  topicName: 'Fracciones',
  type: 'multiple_choice',
  question: `¿Cuánto es ${n} + ${n}?`,
  options: [`${n * 2}`, `${n * 2 + 1}`, `${n * 2 + 2}`, `${n * 2 + 3}`],
  correctAnswer: 0,
  explanation: 'Se suman.',
}))

test.beforeAll(async ({ browser }) => {
  const sql = await sqlDeStaging()
  await crearDocente(sql, { id: docenteId, nombre: 'eqc-t Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 3 })
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at) VALUES (${alumnaId}, ${`${alumnaId}@staging.invalid`}, 'eqc-t Alumna Prueba', 'ALUMNO', true, NOW(), NOW())`
  const contexto = await browser.newContext({ baseURL: BASE })
  const page = await contexto.newPage()
  await entrarConId(page, docenteId)
  const temas = [{ id: 't1', name: 'Fracciones' }]
  const pedir = async (ruta: string, data: object) => {
    const r = await page.request.post(ruta, { data, timeout: 90_000 })
    expect(r.ok(), `${ruta}: ${await r.text()}`).toBe(true)
    return r.json()
  }
  programaId = (await pedir('/api/teacher/programs', {
    subjectName: `eqc-t Matemática ${suf}`,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })).program.id
  const { classroom } = await pedir('/api/teacher/classrooms', { teacherProgramId: programaId, name: `eqc-t Grupo ${suf}` })
  const { quiz } = await pedir('/api/teacher/quizzes', {
    teacherProgramId: programaId, title: `eqc-t Tarea ${suf}`, subjectName: `eqc-t Matemática ${suf}`, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: PREGUNTAS.length, questions: PREGUNTAS,
  })
  await pedir(`/api/teacher/classrooms/${classroom.id}/assignments`, { teacherQuizId: quiz.id, maxAttempts: null })
  await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status, joined_at, updated_at) VALUES (${classroom.id}, ${alumnaId}, 'eqc-t Alumna Prueba', true, 'active', NOW(), NOW())`
  await contexto.close()
})

test.afterAll(async () => {
  const sql = await sqlDeStaging()
  await sql`DELETE FROM student_misconceptions WHERE user_id = ${alumnaId}`
  await sql`DELETE FROM quiz_attempts WHERE user_id = ${alumnaId}`
  if (programaId) await sql`DELETE FROM teacher_programs WHERE id = ${programaId} AND user_id = ${docenteId}`
  await sql`DELETE FROM users WHERE id IN (${alumnaId}, ${docenteId})`
})

/** Abre Mis tareas sin JavaScript, hace el toque, suelta el JavaScript y devuelve cuántas veces se pidió la tarea. */
async function tocarAntes(
  browser: Browser,
  tocar: (page: Page, boton: Locator) => Promise<void>,
  { primeraVez = false, despues }: { primeraVez?: boolean; despues?: (page: Page) => Promise<void> } = {},
) {
  const contexto = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, baseURL: BASE, locale: 'es-AR' })
  try {
    // `primeraVez`: como quien entra por primera vez, con la guía de bienvenida.
    if (!primeraVez) await sinPrimeraVez(contexto)
    const page = await contexto.newPage()
    const avisos: string[] = []
    page.on('console', (m) => {
      if (/hydrat/i.test(m.text())) avisos.push(m.text())
    })
    await entrarConId(page, alumnaId)
    // Una primera visita para que el servidor de desarrollo ya la tenga compilada.
    await page.goto('/aulas', { timeout: 90_000 })
    // Con la guía abierta el fondo está oculto para el árbol de accesibilidad: se espera la guía.
    await expect(primeraVez ? page.locator('[data-primera-vez]') : page.getByRole('button', { name: 'Empezar tarea' })).toBeVisible({ timeout: 60_000 }) // fuera de #contenido: la guía de primera vez

    let soltar!: () => void
    const retenido = new Promise<void>((ya) => (soltar = ya))
    await page.route('**/_next/static/**/*.js*', async (ruta) => {
      await retenido
      await ruta.continue()
    })
    let pedidos = 0
    page.on('request', (r) => {
      if (/\/api\/student\/assignments\/\d+$/.test(new URL(r.url()).pathname)) pedidos++
    })
    await page.goto('/aulas', { waitUntil: 'commit' })
    const boton = page.getByRole('button', { name: 'Empezar tarea' })
    await expect(boton).toBeVisible()
    await expect(page.getByText(RECIBIDO)).toBeHidden()

    await tocar(page, boton)
    await expect(page.getByText(RECIBIDO)).toBeVisible()
    soltar()

    await expect(page.getByRole('radio').first()).toBeVisible({ timeout: 60_000 })
    await expect(page.getByText(RECIBIDO)).toHaveCount(0)
    await page.waitForTimeout(2000)
    expect(avisos).toEqual([])
    await despues?.(page)
    return pedidos
  } finally {
    await contexto.close()
  }
}

test('dos toques impacientes antes de tiempo terminan en la primera pregunta, una sola vez', async ({ browser }) => {
  test.setTimeout(180_000)
  const pedidos = await tocarAntes(browser, async (page, boton) => {
    await boton.tap()
    // Con el foco en el aviso, un lector de pantalla lo lee. El segundo toque lo devuelve al botón; el aviso sigue a la vista.
    await expect(page.getByText(RECIBIDO)).toBeFocused()
    await boton.tap()
  })
  expect(pedidos).toBe(1)
})

test('con teclado (Enter) vale igual', async ({ browser }) => {
  test.setTimeout(180_000)
  const pedidos = await tocarAntes(browser, async (page, boton) => {
    await boton.focus()
    await page.keyboard.press('Enter')
  })
  expect(pedidos).toBe(1)
})

test('quien entra por primera vez y toca antes de tiempo responde la pregunta, y la guía aparece al salir', async ({ browser }) => {
  test.setTimeout(180_000)
  const pedidos = await tocarAntes(browser, async (_page, boton) => void (await boton.tap()), {
    primeraVez: true,
    despues: async (page) => {
      await expect(page.locator('[data-primera-vez]')).toHaveCount(0) // fuera de #contenido: la guía de primera vez
      // La guía tapada dejaba el <body> sin eventos: el toque en la opción no llegaba.
      await page.getByRole('radio').first().tap()
      await expect(page.getByRole('radio').first()).toHaveAttribute('aria-checked', 'true')
      await page.getByRole('button', { name: 'Salir del cuestionario' }).tap()
      await page.getByRole('dialog').getByRole('button', { name: 'Salir', exact: true }).tap()
      await expect(page.locator('[data-primera-vez]')).toBeVisible() // fuera de #contenido: la guía de primera vez
    },
  })
  expect(pedidos).toBe(1)
})

