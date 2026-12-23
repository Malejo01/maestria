import { expect, test } from '@playwright/test'
import { contenido, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, entrarDocente, PREFIJO } from './ar1-ayudas'
import { carpetaDeCapturas } from './capturas'

/**
 * BO5 · Del Banco a una tarea, de punta a punta con la IA simulada (USD 0):
 *
 *   Laura (docente de curso, 1280 × 800) y Mónica (particular, 390 × 844) tildan preguntas en el Banco, ven el contador,
 *   tocan «Armar tarea con estas (N)», responden para qué materia es (sin filtro de materia puesto), caen en Armar con
 *   las preguntas cargadas y los temas tildados, y al generar la IA sólo completa las que faltan.
 *
 * Docente nueva en cada corrida (`stg-bo5-…`, @staging.invalid), con su materia y una tarea guardada con 6 preguntas
 * escritas a mano; se borra con todo lo que creó. Capturas en docs/capturas/bo5/.
 *
 *   npx playwright test e2e/bo5-banco-a-tarea.spec.ts --workers=1      (con `npm run dev:staging`)
 */
const SUFIJO = Date.now().toString(36)
const TEMAS = [{ id: 't1', name: 'Fracciones equivalentes' }, { id: 't2', name: 'Suma de fracciones' }]
const pregunta = (n: number, tema: (typeof TEMAS)[number]) => ({
  id: `bo5-${n}`,
  type: 'multiple_choice',
  topic: tema.id,
  topicName: tema.name,
  question: `Pregunta ${n} del banco de prueba: ¿cuánto es ${n} + ${n}?`,
  options: [String(n * 2), String(n * 2 + 1), String(n * 2 + 2), String(n * 2 + 3)],
  correctAnswer: 0,
  explanation: `${n} + ${n} = ${n * 2}.`,
})

const PERSONAS = [
  { nombre: 'laura', modalidad: 'curso' as const, viewport: { width: 1280, height: 800 } },
  { nombre: 'monica', modalidad: 'particular' as const, viewport: { width: 390, height: 844 } },
]

for (const persona of PERSONAS) {
  test(`BO5 · ${persona.nombre} (${persona.viewport.width} px): del Banco a una tarea`, async ({ page }) => {
    test.setTimeout(240_000)
    const sql = await sqlDeStaging()
    const docenteId = `stg-bo5-${persona.nombre}-${SUFIJO}`
    const materia = `${PREFIJO} BO5 Matemática ${persona.nombre} ${SUFIJO}`
    await page.setViewportSize(persona.viewport)
    const captura = (nombre: string) => page.screenshot({ path: carpetaDeCapturas(`bo5/${persona.nombre}-${nombre}.png`) })
    try {
      await crearDocente(sql, { id: docenteId, nombre: `Docente Prueba BO5 ${persona.nombre}`, modalidad: persona.modalidad, planPago: true, nivelPlan: 3 })
      await entrarDocente(page, docenteId)

      // Datos: una materia y una tarea guardada con 6 preguntas (por la API, sin IA).
      const creada = await page.request.post('/api/teacher/programs', {
        data: {
          subjectName: materia,
          units: [{ id: 'u1', name: 'Unidad 1: Fracciones', topics: TEMAS }],
          pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '3er Año', complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Clases con ejemplos y práctica guiada.' },
          nivel: 'Secundario',
          grado: '3er Año',
          createdFrom: 'manual',
        },
      })
      expect(creada.ok(), await creada.text()).toBe(true)
      const programaId = ((await creada.json()) as { program: { id: number } }).program.id
      const preguntas = [1, 2, 3, 4, 5, 6].map((n) => pregunta(n, TEMAS[n % 2]))
      const quiz = await page.request.post('/api/teacher/quizzes', {
        data: { teacherProgramId: programaId, title: `${PREFIJO} Tarea del banco ${SUFIJO}`, subjectName: materia, mode: 'practico', status: 'saved', selectedTopics: TEMAS, questionCount: preguntas.length, questions: preguntas },
      })
      expect(quiz.ok(), await quiz.text()).toBe(true)

      // El Banco: casillas, contador y botón.
      await page.goto('/teacher/banco')
      await expect(contenido(page).locator('[data-pregunta-del-banco]')).toHaveCount(6, { timeout: 60_000 })
      await expect(page.getByRole('button', { name: /^Armar tarea con estas/ })).toHaveCount(0)
      await page.getByRole('checkbox', { name: /^Elegir: Pregunta 1 del banco/ }).check()
      await page.getByRole('checkbox', { name: /^Elegir: Pregunta 2 del banco/ }).check()
      await expect(page.getByText('2 preguntas elegidas')).toBeVisible()
      const armar = page.getByRole('button', { name: 'Armar tarea con estas (2)' })
      await expect(armar).toBeVisible()
      // En el celular, los botones de la barra miden 44 px o más.
      expect((await armar.boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
      await captura('1-banco-con-elegidas')

      // Sin filtro de materia: pregunta para qué materia es (con la única materia ya marcada).
      await armar.click()
      const dialogo = page.getByRole('dialog')
      await expect(dialogo.getByText('¿Para qué materia es la tarea?')).toBeVisible()
      await expect(dialogo.getByLabel(/^Materia de la tarea/)).toHaveValue(String(programaId))
      await captura('2-pregunta-la-materia')
      await dialogo.getByRole('button', { name: 'Armar la tarea' }).click()

      // Armar: las preguntas ya están cargadas y los temas tildados.
      await page.waitForURL(/\/teacher\?.*armar=1/, { timeout: 60_000 })
      expect(new URL(page.url()).searchParams.getAll('preguntas')).toHaveLength(2)
      await expect(contenido(page).locator('[data-armar-con-banco] [data-sumar-del-banco]')).toHaveText('Del banco: 2 preguntas', { timeout: 60_000 })
      await expect(contenido(page).locator('[data-aviso-del-banco]')).toHaveText(/Cargamos 2 preguntas de tu banco/)
      await captura('3-armar-con-las-preguntas')

      // Generar más: la IA (simulada) sólo completa las que faltan y no repite las del banco.
      let pedido: { questionCount?: number; previousQuestions?: { question: string }[] } | null = null
      await page.route('**/api/generate-quiz', async (ruta) => {
        pedido = ruta.request().postDataJSON()
        const cantidad = Number(pedido?.questionCount) || 1
        await ruta.fulfill({
          json: { questions: Array.from({ length: cantidad }, (_, i) => ({ id: `n${i + 1}`, type: 'multiple_choice', topic: 't1', topicName: TEMAS[0].name, question: `Pregunta nueva de la IA ${i + 1}`, options: ['a', 'b', 'c', 'd'], correctAnswer: 0, explanation: '' })) },
        })
      })
      await page.getByRole('button', { name: /^Generar cuestionario/ }).click()
      await page.getByRole('radio', { name: /^(Ejercicios|Examen práctico|Práctico:)/ }).first().click()
      // La cantidad arranca en 5 (el mínimo, ya que se cargaron 2): 3 las arma la IA.
      await expect(page.getByRole('spinbutton', { name: 'Cantidad de preguntas' })).toHaveValue('5')
      await page.getByRole('button', { name: /^Generar \d+ preguntas?/ }).click()
      await expect(page.getByRole('heading', { name: /^Revisá tu cuestionario/ })).toBeVisible({ timeout: 120_000 })
      await expect.poll(() => (pedido as { questionCount?: number } | null)?.questionCount ?? null, { timeout: 30_000 }).toBe(3)
      expect((pedido as { previousQuestions?: unknown[] } | null)?.previousQuestions).toHaveLength(2)
      await expect(page.getByText('Pregunta 1 del banco de prueba').first()).toBeVisible({ timeout: 30_000 })
      await captura('4-revision')
    } finally {
      await borrarTodo(sql, docenteId)
    }
  })
}

/** Con el filtro de materia puesto no pregunta nada: va directo a Armar. */
test('BO5 · con la materia filtrada en el Banco, va directo a Armar', async ({ page }) => {
  test.setTimeout(180_000)
  const sql = await sqlDeStaging()
  const docenteId = `stg-bo5-filtro-${SUFIJO}`
  const materia = `${PREFIJO} BO5 Filtro ${SUFIJO}`
  await page.setViewportSize({ width: 1280, height: 800 })
  try {
    await crearDocente(sql, { id: docenteId, nombre: 'Docente Prueba BO5 filtro', modalidad: 'curso', planPago: true, nivelPlan: 3 })
    await entrarDocente(page, docenteId)
    const creada = await page.request.post('/api/teacher/programs', {
      data: {
        subjectName: materia,
        units: [{ id: 'u1', name: 'Unidad 1', topics: TEMAS }],
        pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '3er Año', complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Clases con ejemplos y práctica guiada.' },
        nivel: 'Secundario',
        grado: '3er Año',
        createdFrom: 'manual',
      },
    })
    const programaId = ((await creada.json()) as { program: { id: number } }).program.id
    const preguntas = [1, 2, 3].map((n) => pregunta(n, TEMAS[0]))
    await page.request.post('/api/teacher/quizzes', {
      data: { teacherProgramId: programaId, title: `${PREFIJO} BO5 Tarea ${SUFIJO}`, subjectName: materia, mode: 'practico', status: 'saved', selectedTopics: TEMAS, questionCount: 3, questions: preguntas },
    })
    await page.goto('/teacher/banco')
    await expect(contenido(page).locator('[data-pregunta-del-banco]')).toHaveCount(3, { timeout: 60_000 })
    await page.getByRole('combobox', { name: /^Materia/ }).selectOption(String(programaId))
    await page.getByRole('checkbox', { name: /^Elegir: Pregunta 3 del banco/ }).check()
    await page.getByRole('button', { name: 'Armar tarea con estas (1)' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.waitForURL(/\/teacher\?.*materia=\d+.*armar=1|\/teacher\?.*armar=1.*materia=\d+/, { timeout: 60_000 })
    await expect(contenido(page).locator('[data-armar-con-banco] [data-sumar-del-banco]')).toHaveText('Del banco: 1 pregunta', { timeout: 60_000 })
  } finally {
    await borrarTodo(sql, docenteId)
  }
})
