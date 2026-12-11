import { expect, test } from '@playwright/test'
import { IA_REAL, MODO_PRACTICO, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, entrarDocente, PREFIJO, simularGeneracionConStream } from './ar1-ayudas'
import { guardarMedidas, segundos, vigilar } from './bp-ayudas'

/**
 * BP2 · Mónica (390 × 844), particular, con IA REAL: generar y mandar una tarea (1 generación de 5 preguntas, Haiku + verificador
 * Sonnet; unos USD 0,10) y de ahí el recorrido del encargo: Hoy → ficha → mandar a un alumno → [BO3: corregir una respuesta corta]
 * → Banco → tarea (BO5). Solo corre con `BP_IA_REAL=1`.
 *
 *   BP_IA_REAL=1 npx playwright test e2e/bp-monica.spec.ts --workers=1 --reporter=line
 *
 * DEPENDE de BO5 (casillas del Banco, «Armar tarea con estas (N)», URL a Armar): hasta que esté mergeada en la rama que sirve :3000,
 * el segundo test falla. El tramo de BO3 está como `test.fixme` hasta que BO3 esté mergeada.
 *
 * Datos: una docente `stg-bp-monica-<sufijo>` (plan pago, particular), su materia, un alumno y una tarea con 6 preguntas escritas
 * a mano para el Banco; todo se borra al final. Medidas: `docs/capturas/bp/monica/medidas.json`.
 */
const VIEWPORT = { width: 390, height: 844 }
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-bp-monica-${SUFIJO}`
const MATERIA = `${PREFIJO} BP Geografía ${SUFIJO}`
const ALUMNO = `Julieta Prueba BP ${SUFIJO}`
const CANTIDAD = 5
const TEMAS = [{ id: 't1', name: 'Relieve de América' }, { id: 't2', name: 'Clima de América' }]

test.use({ viewport: VIEWPORT, video: { mode: 'on', size: VIEWPORT } })
test.skip(!IA_REAL, 'Con IA real: correr con BP_IA_REAL=1')

const preguntaDelBanco = (n: number, tema: (typeof TEMAS)[number]) => ({
  id: `bp-${n}`,
  type: 'multiple_choice',
  topic: tema.id,
  topicName: tema.name,
  question: `Pregunta ${n} del banco de prueba: ¿cuánto es ${n} + ${n}?`,
  options: [String(n * 2), String(n * 2 + 1), String(n * 2 + 2), String(n * 2 + 3)],
  correctAnswer: 0,
  explanation: `${n} + ${n} = ${n * 2}.`,
})

test.describe.configure({ mode: 'serial' })

test('BP · Mónica (390): Hoy → ficha → mandar a un alumno → Banco → tarea (IA real)', async ({ page }) => {
  test.setTimeout(900_000)
  const sql = await sqlDeStaging()
  const { consola, cincoXX } = vigilar(page)
  const medidas: Record<string, unknown> = { persona: 'Mónica', ancho: VIEWPORT.width, iaReal: true }
  const foto = (nombre: string) => page.screenshot({ path: `docs/capturas/bp/monica/${nombre}-390.png` })
  const t0 = Date.now()

  try {
    await crearDocente(sql, { id: DOCENTE_ID, nombre: 'Docente Prueba BP Mónica', modalidad: 'particular', planPago: true, nivelPlan: 3 })
    await simularGeneracionConStream(page) // con BP_IA_REAL=1 no hace nada: la generación es real
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    await entrarDocente(page, DOCENTE_ID)

    // Datos: su materia, y una tarea guardada con 6 preguntas a mano para el Banco (por la API, sin IA).
    const creada = await page.request.post('/api/teacher/programs', {
      data: {
        subjectName: MATERIA,
        units: [{ id: 'u1', name: 'Unidad 1: América física', topics: TEMAS }],
        pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '2do Año', complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Clases con mapas y casos reales.' },
        nivel: 'Secundario',
        grado: '2do Año',
        createdFrom: 'manual',
      },
    })
    expect(creada.ok(), await creada.text()).toBe(true)
    const programaId = ((await creada.json()) as { program: { id: number } }).program.id
    const preguntas = [1, 2, 3, 4, 5, 6].map((n) => preguntaDelBanco(n, TEMAS[n % 2]))
    const sembrada = await page.request.post('/api/teacher/quizzes', {
      data: { teacherProgramId: programaId, title: `${PREFIJO} BP Tarea del banco ${SUFIJO}`, subjectName: MATERIA, mode: 'practico', status: 'saved', selectedTopics: TEMAS, questionCount: preguntas.length, questions: preguntas },
    })
    expect(sembrada.ok(), await sembrada.text()).toBe(true)

    // ── 1 · Hoy: el panel, con los accesos grandes ──────────────────────────
    let t = Date.now()
    await page.goto('/teacher')
    await expect(page.locator('[data-accesos-grandes]')).toBeVisible({ timeout: 60_000 })
    medidas.segundosHastaHoy = segundos(t)
    await foto('01-hoy')

    // Su alumno.
    await page.locator('[data-accesos-grandes]').getByRole('link', { name: 'Agregar alumno' }).click()
    const agregar = page.getByRole('dialog')
    await agregar.getByRole('textbox', { name: 'Nombre y apellido' }).fill(ALUMNO)
    await agregar.getByRole('button', { name: 'Agregar alumno', exact: true }).click()
    await expect(agregar.locator('input[readonly]')).toHaveValue(/\/aula\/[A-Z0-9]+/, { timeout: 30_000 })
    await page.keyboard.press('Escape')

    // ── 2 · Una tarea con la IA real, para mandarla ─────────────────────────
    await page.goto('/teacher?seccion=materias')
    const tarjeta = page
      .locator('div')
      .filter({ has: page.getByText(MATERIA, { exact: true }) })
      .filter({ has: page.getByRole('button', { name: 'Crear cuestionario' }) })
      .last()
    await tarjeta.getByRole('button', { name: 'Crear cuestionario' }).click()
    await page.getByRole('button', { name: /Unidad 1:/ }).first().click()
    await page.getByRole('button', { name: /^Generar cuestionario/ }).click()
    await page.getByRole('radio', { name: MODO_PRACTICO }).click()
    await page.getByRole('spinbutton', { name: 'Cantidad de preguntas' }).fill(String(CANTIDAD))
    t = Date.now()
    await page.getByRole('button', { name: new RegExp(`^Generar ${CANTIDAD} preguntas`) }).click()
    await expect(page.getByRole('heading', { name: /^Revisá tu cuestionario/ })).toBeVisible({ timeout: 300_000 })
    const guardar = page.getByRole('button', { name: 'Listo: guardar' })
    await expect(guardar).toBeEnabled({ timeout: 300_000 })
    medidas.segundosDeLaGeneracion = segundos(t)
    await guardar.click()
    await foto('02-revisa-la-tarea')

    // ── 3 · Mandarla a su alumno: el link de WhatsApp ───────────────────────
    await page.getByRole('button', { name: 'Mandar la tarea', exact: true }).click({ timeout: 60_000 })
    const mandar = page.getByRole('dialog', { name: 'Mandar la tarea' })
    await expect(mandar).toBeVisible({ timeout: 30_000 })
    await mandar.getByRole('button', { name: 'Mandar la tarea' }).click()
    await expect(page.getByRole('heading', { name: /^La tarea ya está (en el grupo|para .+)\.$/ })).toBeVisible({ timeout: 60_000 })
    const lista = page.getByRole('dialog')
    const mensaje = await lista.getByRole('textbox', { name: 'Mensaje para WhatsApp' }).inputValue()
    expect(mensaje).toMatch(/\/aula\/[A-Z0-9]+/)
    await expect(lista.getByRole('link', { name: 'Abrir WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/\?text=/)
    await foto('03-mandada')
    await page.keyboard.press('Escape')

    // ── 4 · La ficha del alumno ─────────────────────────────────────────────
    t = Date.now()
    await page.goto('/teacher?seccion=alumnos&vista=alumnos')
    await page.getByText(ALUMNO).first().click()
    await page.waitForURL(/\/teacher\/alumnos\//, { timeout: 60_000 })
    await expect(page.getByRole('button', { name: 'Compartir informe' }).first()).toBeVisible({ timeout: 60_000 })
    medidas.segundosHastaLaFicha = segundos(t)
    await foto('04-ficha')

    medidas.segundosTotalesDeLaPrimeraParte = segundos(t0)
    medidas.erroresDeConsola = consola
    medidas.respuestas5xx = cincoXX
    guardarMedidas('monica', medidas)
    expect(cincoXX, 'respuestas 5xx').toEqual([])

    // ── 6 · Banco → tarea (BO5): casillas, contador, la materia y Armar con las preguntas cargadas ─────────
    await page.goto('/teacher/banco')
    await expect(page.getByRole('checkbox', { name: /^Elegir: Pregunta 1 del banco/ })).toBeVisible({ timeout: 60_000 })
    await expect(page.getByRole('button', { name: /^Armar tarea con estas/ })).toHaveCount(0)
    await page.getByRole('checkbox', { name: /^Elegir: Pregunta 1 del banco/ }).check()
    await page.getByRole('checkbox', { name: /^Elegir: Pregunta 2 del banco/ }).check()
    await expect(page.getByText('2 preguntas elegidas')).toBeVisible()
    const armar = page.getByRole('button', { name: 'Armar tarea con estas (2)' })
    await expect(armar).toBeVisible()
    expect((await armar.boundingBox())!.height, 'en el celular el botón mide 44 px o más').toBeGreaterThanOrEqual(43.5)
    await foto('05-banco-con-elegidas')
    await armar.click()
    const dialogo = page.getByRole('dialog')
    // Sin filtro de materia pregunta para cuál es; con una sola materia ya viene marcada.
    await expect(dialogo.getByText('¿Para qué materia es la tarea?')).toBeVisible()
    await expect(dialogo.getByLabel('Materia de la tarea')).toHaveValue(String(programaId))
    await dialogo.getByRole('button', { name: 'Armar la tarea' }).click()
    await page.waitForURL(/\/teacher\?.*armar=1/, { timeout: 60_000 })
    await expect(page.locator('[data-armar-con-banco] [data-sumar-del-banco]')).toHaveText('Del banco: 2 preguntas', { timeout: 60_000 })
    await expect(page.locator('[data-aviso-del-banco]')).toHaveText(/Cargamos 2 preguntas de tu banco/)
    await foto('06-armar-con-las-preguntas')
  } finally {
    await borrarTodo(sql, DOCENTE_ID)
  }
})

/**
 * BO3 · Corregir una respuesta corta que corrigió la IA. Falta que BO3 esté mergeada. Cuando lo esté:
 *   1. el alumno responde una respuesta corta de la tarea y la IA la corrige (real);
 *   2. «Hoy» avisa que hay respuestas para revisar (BM2a) y lleva a la tarea → «Respuestas para revisar»;
 *   3. en la respuesta se ve la corrección de la IA con su motivo, y Bien / Mal / Parcial con una nota opcional;
 *   4. al cambiarla, el intento, el informe y «Cómo le va en cada tema» se recalculan, y el alumno ve «Revisada por tu profe».
 * Los selectores se escriben contra el componente real de BO3 cuando esté.
 */
test.fixme('BP · Mónica (390): corregir una respuesta corta de la IA (BO3)', async () => {})
