import { expect, test, type Browser } from '@playwright/test'
import { entrarConId, IA_REAL, MODO_PRACTICO, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, entrarDocente, PREFIJO, simularGeneracionConStream, sinPrimeraVez } from './ar1-ayudas'
import { guardarGasto, guardarMedidas, segundos, vigilar } from './bp-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'

/**
 * BP2 · Mónica (390 × 844), particular, con IA REAL: generar y mandar una tarea (1 generación de 5 preguntas, Haiku + verificador
 * Sonnet; unos USD 0,10) y de ahí el recorrido del encargo: Hoy → ficha → mandar a un alumno → [BO3: corregir una respuesta corta]
 * → Banco → tarea (BO5). Solo corre con `BP_IA_REAL=1`.
 *
 *   BP_IA_REAL=1 npx playwright test e2e/bp-monica.spec.ts --workers=1 --reporter=line
 *
 * DEPENDE de BO5 (casillas del Banco, «Armar tarea con estas (N)», URL a Armar): hasta que esté mergeada en la rama que sirve :3000,
 * el primer test falla. El segundo (BO3) depende de las pantallas de `bo/bo3-cortas-revisadas` y de la migración 070 (sin ella la
 * corrección de la IA se ve «sin motivo», pero el recorrido anda). La corrección de la IA se siembra por SQL: no gasta IA.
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
  const foto = (nombre: string) => page.screenshot({ path: carpetaDeCapturas(`bp/monica/${nombre}-390.png`) })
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
    // BO4 · El primer toque sobre otro tipo reemplaza al de defecto (Opción múltiple); el segundo suma; el tercero quita. Termina como empezó.
    await page.getByRole('button', { name: 'Cambiar', exact: true }).click()
    const tipo = (nombre: RegExp) => page.getByRole('button', { name: nombre })
    await tipo(/Verdadero o falso/).click()
    await expect(tipo(/Verdadero o falso/)).toHaveAttribute('aria-pressed', 'true')
    await expect(tipo(/Opción múltiple/)).toHaveAttribute('aria-pressed', 'false')
    await expect(page.locator('[data-aviso-de-reemplazo]')).toContainText(/Elegiste Verdadero o falso\. Sacamos Opción múltiple/)
    await foto('02a-tipos-primer-toque')
    await tipo(/Opción múltiple/).click()
    await expect(tipo(/Opción múltiple/)).toHaveAttribute('aria-pressed', 'true')
    await expect(tipo(/Verdadero o falso/)).toHaveAttribute('aria-pressed', 'true')
    await tipo(/Verdadero o falso/).click()
    await expect(tipo(/Verdadero o falso/)).toHaveAttribute('aria-pressed', 'false')
    await page.getByRole('button', { name: 'Listo', exact: true }).click()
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
    // El alumno todavía no entró: la ficha no ofrece «Compartir informe» (no hay nada que informar); alcanza con ver el título y «Mandarle una tarea».
    await expect(page.getByRole('button', { name: 'Mandarle una tarea que ya tengo' }).first()).toBeVisible({ timeout: 60_000 })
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
    // LS426b · El gasto sale de ai_usage_log ANTES de borrar a la docente (el log cae con ella): docs/capturas/bp/monica/gasto.json.
    medidas.gasto = await guardarGasto(sql, 'monica', `stg-bp-monica-${SUFIJO}`, DOCENTE_ID)
    guardarMedidas('monica', medidas)
    await borrarTodo(sql, DOCENTE_ID)
  }
})

/**
 * BO3 · Corregir una respuesta corta que la IA dio por mala (390 px). Datos: una docente `stg-bp-monica-bo3-<sufijo>`, su materia, su
 * grupo, una tarea con una respuesta corta y una alumna con cuenta (ingreso de desarrollo) con su intento sembrado por SQL (con lo que «dijo la IA» en el
 * payload: lo que se prueba es la pantalla de la docente y lo que ve el alumno, no la corrección de la IA).
 *   1. «Hoy» avisa «1 respuesta corta para revisar.» y lleva a Corregir respuestas;
 *   2. la tarjeta muestra lo que escribió el alumno, lo que dijo la IA y su motivo; la docente elige Parcial y deja una nota;
 *   3. «Listo: el intento de … quedó en 10 sobre 10.» y el intento queda recalculado (base);
 *   4. el alumno ve «Revisada por tu profe: Parcial» y la nota en su historial.
 */
const DOCENTE_BO3 = `stg-bp-monica-bo3-${SUFIJO}`
const MATERIA_BO3 = `${PREFIJO} BP Historia ${SUFIJO}`
const CURSO_BO3 = `${PREFIJO} BP 2.º A ${SUFIJO}`
const NOMBRE_BO3 = 'Julieta Prueba BP'
const NOTA_BO3 = 'Casi: te faltó nombrar el año.'

/**
 * La alumna de BO3 entra con CUENTA (ingreso de desarrollo de staging) y se une al aula con el código. Con una sesión de invitado
 * no vería su historial: la pantalla «Mi progreso» del invitado solo trae «Por tema» (BE2), así que «Revisada por tu profe» no le llega.
 */
async function alumnoConSesion(browser: Browser, sql: Awaited<ReturnType<typeof sqlDeStaging>>, codigo: string) {
  const id = `stg-bp-monica-bo3-alumna-${SUFIJO}`
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${id}, ${`${id}@staging.invalid`}, ${NOMBRE_BO3}, 'ALUMNO', true, NOW(), NOW())
  `
  const contexto = await browser.newContext({ viewport: VIEWPORT, baseURL: BASE })
  await sinPrimeraVez(contexto)
  const pagina = await contexto.newPage()
  await entrarConId(pagina, id)
  const unido = await contexto.request.post('/api/classrooms/join', { data: { code: codigo } })
  expect(unido.ok(), await unido.text()).toBe(true)
  await pagina.close()
  return { contexto, id }
}

test('BP · Mónica (390): corregir una respuesta corta de la IA (BO3)', async ({ page, browser }) => {
  test.setTimeout(300_000)
  const sql = await sqlDeStaging()
  const { consola, cincoXX } = vigilar(page)
  const medidas: Record<string, unknown> = { persona: 'Mónica', tramo: 'BO3', ancho: VIEWPORT.width }
  const foto = (nombre: string) => page.screenshot({ path: carpetaDeCapturas(`bp/monica/${nombre}-390.png`) })
  let alumno: Awaited<ReturnType<typeof alumnoConSesion>> | null = null

  try {
    await crearDocente(sql, { id: DOCENTE_BO3, nombre: 'Docente Prueba BP Mónica', modalidad: 'particular', planPago: true, nivelPlan: 3 })
    await entrarDocente(page, DOCENTE_BO3)

    const materia = await page.request.post('/api/teacher/programs', {
      data: {
        subjectName: MATERIA_BO3,
        units: [{ id: 'u1', name: 'Unidad 1: Independencia', topics: [{ id: 't1', name: 'Revolución de Mayo' }] }],
        pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '2do Año', complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Clases con fuentes y casos.' },
        nivel: 'Secundario',
        grado: '2do Año',
        createdFrom: 'manual',
      },
    })
    expect(materia.ok(), await materia.text()).toBe(true)
    const programaId = ((await materia.json()) as { program: { id: number } }).program.id
    const consigna = `${PREFIJO} BP: ¿En qué año fue la Revolución de Mayo?`
    const tarea = await page.request.post('/api/teacher/quizzes', {
      data: {
        teacherProgramId: programaId,
        title: `${PREFIJO} BP Tarea corta ${SUFIJO}`,
        subjectName: MATERIA_BO3,
        mode: 'teorico',
        status: 'saved',
        selectedTopics: [{ id: 't1', name: 'Revolución de Mayo' }],
        questionCount: 1,
        questions: [{ id: 'bp-corta-1', type: 'short_answer', topic: 't1', topicName: 'Revolución de Mayo', question: consigna, acceptedAnswers: ['1810'], explanation: 'Fue en 1810.' }],
      },
    })
    expect(tarea.ok(), await tarea.text()).toBe(true)
    const aula = await page.request.post('/api/teacher/classrooms', { data: { teacherProgramId: programaId, name: CURSO_BO3 } })
    expect(aula.ok(), await aula.text()).toBe(true)
    const { id: grupoId, join_code: codigo } = ((await aula.json()) as { classroom: { id: number; join_code: string } }).classroom
    alumno = await alumnoConSesion(browser, sql, codigo)
    const [quiz] = (await sql`SELECT id FROM teacher_quizzes WHERE user_id = ${DOCENTE_BO3} ORDER BY id DESC LIMIT 1`) as { id: number }[]
    const asignada = await page.request.post(`/api/teacher/classrooms/${grupoId}/assignments`, { data: { teacherQuizId: quiz.id } })
    expect(asignada.ok(), await asignada.text()).toBe(true)
    const asignacionId = ((await asignada.json()) as { assignment: { id: number } }).assignment.id

    // El intento del alumno: respondió «En 1816», la IA la dio por mala con su motivo.
    const [intento] = (await sql`
      INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
      VALUES (${alumno.id}, ${MATERIA_BO3}, 'teorico', ARRAY['Revolución de Mayo'], 1, 0, 1, 0, false, NOW() - INTERVAL '1 hour', ${grupoId}, ${asignacionId})
      RETURNING id
    `) as { id: number }[]
    const payload = { selectedText: 'En 1816', acceptedAnswers: ['1810'], correccionIa: { isCorrect: false, feedback: 'Dijiste 1816, que es la Independencia; la Revolución de Mayo fue en 1810.' } }
    await sql`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name, created_at)
      VALUES (${intento.id}, 0, 'bp-corta-1', ${consigna}, 'short_answer', ${[]}, NULL, NULL, ${JSON.stringify(payload)}::jsonb, false, 'Fue en 1810.', 'Revolución de Mayo', NOW() - INTERVAL '1 hour')
    `

    // ── 1 · Hoy avisa y lleva a Corregir respuestas ─────────────────────────
    await page.goto('/teacher')
    await expect(page.getByText('1 respuesta corta para revisar.')).toBeVisible({ timeout: 60_000 })
    await foto('07-hoy-avisa-cortas')
    await page.getByRole('link', { name: 'Revisar la respuesta corta que corrigió la IA' }).or(page.getByRole('button', { name: 'Revisar la respuesta corta que corrigió la IA' })).first().click()
    await page.waitForURL(/\/teacher\/correcciones/, { timeout: 60_000 })

    // ── 2 · La tarjeta: lo que escribió, lo que dijo la IA y su motivo ──────
    await expect(page.getByRole('heading', { name: 'Respuestas cortas para revisar' })).toBeVisible({ timeout: 60_000 })
    const tarjeta = page.locator('[data-corta]').first()
    await expect(tarjeta).toContainText(NOMBRE_BO3)
    await expect(tarjeta).toContainText('En 1816')
    await expect(tarjeta).toContainText('La dio por mala')
    await expect(tarjeta).toContainText('la Revolución de Mayo fue en 1810')
    await expect(page.getByText('1 espera tu revisión')).toBeVisible()
    await foto('08-corregir-cortas')
    // LS-BO3 · Lo mismo a 1280, con la tarjeta ya cargada (no el cartel de carga).
    await page.setViewportSize({ width: 1280, height: 800 })
    await expect(tarjeta).toContainText('la Revolución de Mayo fue en 1810')
    await page.screenshot({ path: carpetaDeCapturas('bp/monica/08-corregir-cortas-1280.png') })
    await page.setViewportSize({ width: VIEWPORT.width, height: VIEWPORT.height })
    await tarjeta.getByRole('radio', { name: /^Parcial/ }).check()
    await tarjeta.getByRole('textbox', { name: /Nota para el alumno/ }).fill(NOTA_BO3)
    await tarjeta.getByRole('button', { name: 'Guardar revisión' }).click()
    // CE3 · El aviso cuelga de la sección (la tarjeta pasa a «Ya revisadas», plegada).
    await expect(page.locator('[data-aviso-de-revision]')).toHaveText(`Listo: el intento de ${NOMBRE_BO3} quedó en 10 sobre 10.`, { timeout: 30_000 })
    await foto('09-cortas-revisada')
    await page.setViewportSize({ width: 1280, height: 800 })
    await expect(page.locator('[data-aviso-de-revision]')).toBeVisible()
    await page.screenshot({ path: carpetaDeCapturas('bp/monica/09-cortas-revisada-1280.png') })
    await page.setViewportSize({ width: VIEWPORT.width, height: VIEWPORT.height })

    // ── 3 · El intento quedó recalculado ────────────────────────────────────
    const [despues] = (await sql`SELECT correct_answers, incorrect_answers, score FROM quiz_attempts WHERE id = ${intento.id}`) as { correct_answers: number; incorrect_answers: number; score: string }[]
    expect(Number(despues.correct_answers)).toBe(1)
    expect(Number(despues.incorrect_answers)).toBe(0)
    expect(Number(despues.score)).toBe(10)
    // Sin doble corrección: una sola respuesta, una sola fila de intento, y lo corregido suma lo que tiene la tarea.
    const [filas] = (await sql`SELECT (SELECT COUNT(*)::int FROM quiz_answers WHERE quiz_attempt_id = ${intento.id}) AS respuestas, (SELECT COUNT(*)::int FROM quiz_attempts WHERE assignment_id = ${asignacionId}) AS intentos, (SELECT is_correct FROM quiz_answers WHERE quiz_attempt_id = ${intento.id} LIMIT 1) AS esta_bien`) as { respuestas: number; intentos: number; esta_bien: boolean | null }[]
    expect(filas.respuestas, 'una sola respuesta corregida').toBe(1)
    expect(filas.intentos, 'un solo intento de la tarea').toBe(1)
    expect(filas.esta_bien, 'la revisión de la docente es la que cuenta').toBe(true)
    expect(Number(despues.correct_answers) + Number(despues.incorrect_answers), 'lo corregido suma las preguntas').toBe(1)
    medidas.notaDespuesDeLaRevision = { correctas: Number(despues.correct_answers), incorrectas: Number(despues.incorrect_answers), nota: Number(despues.score), respuestas: filas.respuestas, intentos: filas.intentos }

    // ── 4 · El alumno ve «Revisada por tu profe» ────────────────────────────
    const suya = await alumno.contexto.newPage()
    await suya.goto('/history')
    await suya.locator(`[data-intento="${intento.id}"]`).click({ timeout: 60_000 })
    const marca = suya.locator('[data-revisada-por-tu-profe]')
    await expect(marca).toContainText('Revisada por tu profe: Parcial', { timeout: 30_000 })
    await expect(marca).toContainText(NOTA_BO3)
    await suya.screenshot({ path: carpetaDeCapturas('bp/monica/10-alumno-revisada-390.png') })

    medidas.erroresDeConsola = consola
    medidas.respuestas5xx = cincoXX
    guardarMedidas('monica-bo3', medidas)
    expect(cincoXX, 'respuestas 5xx').toEqual([])
  } finally {
    await alumno?.contexto.close().catch(() => {})
    // LS426b · Igual que arriba: el gasto de BO3 (docente `stg-bp-monica-bo3-…` y su alumno), antes de borrar. Va a docs/capturas/bp/monica-bo3/gasto.json.
    medidas.gasto = await guardarGasto(sql, 'monica-bo3', `stg-bp-monica-bo3-${SUFIJO}`, DOCENTE_BO3)
    guardarMedidas('monica-bo3', medidas)
    await borrarTodo(sql, DOCENTE_BO3, alumno ? [alumno.id] : [])
  }
})
