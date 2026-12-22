import { expect, test, type Page } from '@playwright/test'
import { ALUMNA, DOCENTE, entrarComo, sqlDeStaging, elegirYGenerar, guardarYSeguir, vigilarCuestionarios, borrarCuestionarios, reabrirLaPracticaDeHoy } from './ayudas'
import { CUESTIONARIO_A_PANTALLA, RESULTADOS } from '../lib/textos'
import { carpetaDeCapturas } from './capturas'

/**
 * Ronda T · F2 a F7: los tipos de pregunta "como en Moodle", respondidos por
 * una alumna de punta a punta. La práctica sale de una materia personal de
 * Sofía con el pase (de las pruebas de E2), con la IA simulada: la ruta de
 * generación devuelve las preguntas de cada prueba. Al final se mira que la
 * respuesta se guardó con su tipo (migración 042).
 */
async function practicarCon(page: Page, preguntas: Record<string, unknown>[]) {
  const sql = await sqlDeStaging()
  const [materia] = (await sql`
    SELECT id FROM teacher_programs
    WHERE user_id = 'stg-demo-sofia' AND personal = TRUE AND status = 'active' AND pase_hasta >= CURRENT_DATE
      -- Con el diagnóstico hecho: si no, no hay "Práctica de hoy" (U2 deja materias con pase sin diagnóstico).
      AND EXISTS (SELECT 1 FROM autodidacta_resultados r WHERE r.program_id = teacher_programs.id AND r.tipo = 'diagnostico')
    ORDER BY id DESC LIMIT 1
  `) as { id: number }[]
  expect(materia, 'Hace falta una materia personal de Sofía con el pase (la deja e2e/autodidacta-pase.spec.ts)').toBeTruthy()
  await reabrirLaPracticaDeHoy(materia.id) // CP5: otra corrida del mismo día pudo dejarla en «Listo por hoy»
  // Los datos de staging envejecen: con el examen ya pasado no hay plan ni «Práctica de hoy».
  await sql`UPDATE teacher_programs SET fecha_examen = CURRENT_DATE + 20 WHERE id = ${materia.id} AND (fecha_examen IS NULL OR fecha_examen < CURRENT_DATE + 7)`
  await page.route('**/api/generate-quiz', (ruta) => ruta.fulfill({ json: { questions: preguntas } }))
  await page.goto(`/autodidacta/${materia.id}`)
  await page.getByRole('button', { name: 'Práctica de hoy (10 preguntas)' }).click()
  return sql
}

async function verificarYSeguir(page: Page) {
  await page.getByRole('button', { name: /^Verificar/ }).click()
  await page.getByRole('button', { name: /^(Siguiente|Ver resultados)$/ }).click()
}

test('F2 · varias correctas: se marcan varias, se corrige todo o nada y se guarda con su tipo', async ({ page }) => {
  test.setTimeout(120_000)
  await entrarComo(page, ALUMNA)
  const base = { topic: 't1', topicName: 'Rasgos de la cultura', explanation: 'Se aprende, se comparte y es simbólica.' }
  const opciones = ['Se aprende', 'Es innata', 'Se comparte', 'Es individual', 'Es simbólica']
  const sql = await practicarCon(page, [
    { ...base, id: 'v1', type: 'multiple_response', question: '¿Cuáles son rasgos de la cultura? Marcá todas las que correspondan.', options: opciones, correctAnswers: [0, 2, 4] },
    { ...base, id: 'v2', type: 'multiple_response', question: '¿Cuáles NO son rasgos de la cultura? Marcá todas las que correspondan.', options: opciones, correctAnswers: [1, 3] },
  ])

  // La primera, bien: las tres correctas.
  await expect(page.getByText('Marcá todas las correctas.')).toBeVisible({ timeout: 30_000 })
  for (const nombre of ['Se aprende', 'Se comparte', 'Es simbólica']) await page.getByRole('checkbox', { name: nombre }).click()
  await expect(page.getByRole('checkbox', { name: 'Se comparte' })).toHaveAttribute('aria-checked', 'true')
  await verificarYSeguir(page)

  // La segunda, a medias: falta una, así que está mal (todo o nada).
  await page.getByRole('checkbox', { name: 'Es innata' }).click()
  await page.getByRole('button', { name: /^Verificar/ }).click()
  await expect(page.getByText('Era correcta y no la marcaste.')).toBeVisible()
  await page.getByRole('button', { name: /^(Siguiente|Ver resultados)$/ }).click()

  // Resultados: «1 de 2 bien» (BE2: la práctica sin nota no dice «correctas»), y en las incorrectas lo que marcó y lo correcto, en texto.
  await expect(page.getByText(RESULTADOS.practica.bien(1, 2))).toBeVisible({ timeout: 30_000 })
  // La barra de acciones fija tapa la tarjeta: el clic va directo.
  await page.getByText('Incorrectas', { exact: true }).dispatchEvent('click')
  await expect(page.getByText('B) Es innata · D) Es individual').first()).toBeVisible()

  // Guardada con su tipo y su payload.
  await expect
    .poll(async () => {
      const [fila] = (await sql`
        SELECT a.question_type, a.is_correct, a.answer_payload FROM quiz_answers a
        JOIN quiz_attempts t ON t.id = a.quiz_attempt_id
        WHERE t.user_id = 'stg-demo-sofia' AND a.question_id = 'v2'
        ORDER BY a.id DESC LIMIT 1
      `) as { question_type: string; is_correct: boolean; answer_payload: { selectedAnswers: number[] } }[]
      return fila ? { tipo: fila.question_type, bien: fila.is_correct, elegidas: fila.answer_payload.selectedAnswers } : null
    }, { timeout: 30_000 })
    .toEqual({ tipo: 'multiple_response', bien: false, elegidas: [1] })
})

test('F3 · emparejamiento: se elige la pareja de cada uno y se guarda con su tipo', async ({ page }) => {
  test.setTimeout(120_000)
  await entrarComo(page, ALUMNA)
  const pares = [
    { left: 'Geertz', right: 'Descripción densa' },
    { left: 'Lévi-Strauss', right: 'Estructuralismo' },
    { left: 'Malinowski', right: 'Observación participante' },
  ]
  const sql = await practicarCon(page, [
    { id: 'e1', type: 'matching', topic: 't1', topicName: 'Autores', question: 'Uní cada autor con su concepto.', pairs: pares, distractors: ['Evolucionismo'], explanation: 'Cada autor con lo suyo.' },
  ])
  await expect(page.getByText('Elegí la pareja de cada uno.')).toBeVisible({ timeout: 30_000 })
  // Sin elegir todas, no se puede verificar.
  await page.getByRole('combobox', { name: 'Pareja de: Geertz' }).selectOption('Descripción densa')
  await expect(page.getByRole('button', { name: /^Verificar/ })).toBeDisabled()
  await page.getByRole('combobox', { name: 'Pareja de: Lévi-Strauss' }).selectOption('Evolucionismo')
  await page.getByRole('combobox', { name: 'Pareja de: Malinowski' }).selectOption('Observación participante')
  await page.getByRole('button', { name: /^Verificar/ }).click()
  await expect(page.getByText('Correcta: Estructuralismo')).toBeVisible()
  await page.getByRole('button', { name: /^(Siguiente|Ver resultados)$/ }).click()
  await expect(page.getByText(RESULTADOS.practica.bien(0, 1))).toBeVisible({ timeout: 30_000 })

  await expect
    .poll(async () => {
      const [fila] = (await sql`
        SELECT a.question_type, a.answer_payload FROM quiz_answers a
        JOIN quiz_attempts t ON t.id = a.quiz_attempt_id
        WHERE t.user_id = 'stg-demo-sofia' AND a.question_id = 'e1'
        ORDER BY a.id DESC LIMIT 1
      `) as { question_type: string; answer_payload: { selectedRights: string[] } }[]
      return fila ? { tipo: fila.question_type, elegidas: fila.answer_payload.selectedRights } : null
    }, { timeout: 30_000 })
    .toEqual({ tipo: 'matching', elegidas: ['Descripción densa', 'Evolucionismo', 'Observación participante'] })
})

test('F4 · ordenamiento: se ordena con las flechas y se guarda con su tipo', async ({ page }) => {
  test.setTimeout(120_000)
  await entrarComo(page, ALUMNA)
  const items = ['Paleolítico', 'Neolítico', 'Edad de los metales']
  const sql = await practicarCon(page, [
    { id: 'o1', type: 'ordering', topic: 't1', topicName: 'Etapas', question: 'Ordená de la más antigua a la más reciente.', items, explanation: 'Primero la piedra tallada, después la pulida, después los metales.' },
  ])
  await expect(page.getByText('Ordená con las flechas.')).toBeVisible({ timeout: 30_000 })
  // Ordenarlo de verdad: mientras algún elemento no esté en su lugar, subirlo.
  for (let vuelta = 0; vuelta < 6; vuelta++) {
    const textos = await page.locator('[data-elemento-orden]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-elemento-orden'))))
    const lugar = textos.findIndex((indice, i) => indice !== i)
    if (lugar === -1) break
    const queVa = textos.indexOf(lugar)
    await page.getByRole('button', { name: `Subir: ${items[lugar]}` }).click()
    expect(queVa).toBeGreaterThan(lugar)
  }
  await page.getByRole('button', { name: /^Verificar/ }).click()
  await page.getByRole('button', { name: /^(Siguiente|Ver resultados)$/ }).click()
  await expect(page.getByText(RESULTADOS.practica.bien(1, 1))).toBeVisible({ timeout: 30_000 })

  await expect
    .poll(async () => {
      const [fila] = (await sql`
        SELECT a.question_type, a.is_correct, a.answer_payload FROM quiz_answers a
        JOIN quiz_attempts t ON t.id = a.quiz_attempt_id
        WHERE t.user_id = 'stg-demo-sofia' AND a.question_id = 'o1'
        ORDER BY a.id DESC LIMIT 1
      `) as { question_type: string; is_correct: boolean; answer_payload: { selectedOrder: number[] } }[]
      return fila ? { tipo: fila.question_type, bien: fila.is_correct, orden: fila.answer_payload.selectedOrder } : null
    }, { timeout: 30_000 })
    .toEqual({ tipo: 'ordering', bien: true, orden: [0, 1, 2] })
})

test('F5 · huecos: seleccionar en cada hueco y arrastrar desde el banco, guardados con su tipo', async ({ page }) => {
  test.setTimeout(120_000)
  await entrarComo(page, ALUMNA)
  const comun = { topic: 't1', topicName: 'Mercado', explanation: 'Ley de la demanda.' }
  const texto = 'Si sube el [[1]], baja la [[2]] demandada; la curva de [[3]] tiene pendiente negativa.'
  const choices = ['precio', 'cantidad', 'demanda', 'oferta']
  const sql = await practicarCon(page, [
    { ...comun, id: 'h1', type: 'gapselect', question: 'Completá el texto.', text: texto, choices },
    { ...comun, id: 'h2', type: 'ddwtos', question: 'Poné cada palabra en su hueco.', text: texto, choices },
  ])

  // Seleccionar: bien.
  await expect(page.getByText('Elegí la palabra de cada hueco.')).toBeVisible({ timeout: 30_000 })
  await page.getByRole('combobox', { name: 'Hueco 1' }).selectOption({ label: 'precio' })
  await page.getByRole('combobox', { name: 'Hueco 2' }).selectOption({ label: 'cantidad' })
  await expect(page.getByRole('button', { name: /^Verificar/ })).toBeDisabled()
  await page.getByRole('combobox', { name: 'Hueco 3' }).selectOption({ label: 'demanda' })
  await verificarYSeguir(page)

  // Arrastrar (tocar la palabra y el hueco): uno mal.
  await expect(page.getByText('Tocá una palabra y después el hueco donde va.')).toBeVisible()
  for (const [palabra, hueco] of [['precio', 1], ['oferta', 2], ['demanda', 3]] as const) {
    await page.getByRole('button', { name: palabra, exact: true }).click()
    await page.getByRole('button', { name: `Hueco ${hueco}: vacío` }).click()
  }
  await page.getByRole('button', { name: /^Verificar/ }).click()
  await expect(page.getByText('Correctas, en orden: precio · cantidad · demanda')).toBeVisible()
  await page.getByRole('button', { name: /^(Siguiente|Ver resultados)$/ }).click()
  await expect(page.getByText(RESULTADOS.practica.bien(1, 2))).toBeVisible({ timeout: 30_000 })

  await expect
    .poll(async () => {
      const filas = (await sql`
        SELECT a.question_id, a.question_type, a.is_correct, a.answer_payload FROM quiz_answers a
        JOIN quiz_attempts t ON t.id = a.quiz_attempt_id
        WHERE t.user_id = 'stg-demo-sofia' AND a.question_id IN ('h1', 'h2')
        ORDER BY a.id DESC LIMIT 2
      `) as { question_id: string; question_type: string; is_correct: boolean; answer_payload: { selectedChoices: number[] } }[]
      return filas.map((f) => [f.question_id, f.question_type, f.is_correct, f.answer_payload.selectedChoices]).sort()
    }, { timeout: 30_000 })
    .toEqual([
      ['h1', 'gapselect', true, [0, 1, 2]],
      ['h2', 'ddwtos', false, [0, 3, 2]],
    ])
})

test('F6 · la palabra faltante: lo elegido aparece en la oración y se guarda con su tipo', async ({ page }) => {
  test.setTimeout(120_000)
  await entrarComo(page, ALUMNA)
  const sql = await practicarCon(page, [
    {
      id: 'p1',
      type: 'missing_word',
      topic: 't1',
      topicName: 'Cultura',
      question: 'Elegí la palabra que falta.',
      text: 'Juzgar otras culturas con los valores propios se llama [[1]].',
      options: ['etnocentrismo', 'relativismo', 'evolucionismo', 'difusionismo'],
      correctAnswer: 0,
      explanation: 'Es etnocentrismo.',
    },
  ])
  const oracion = page.locator('[data-oracion-con-hueco]')
  await expect(oracion).toBeVisible({ timeout: 30_000 })
  await page.getByRole('radio', { name: /etnocentrismo/ }).click()
  await expect(oracion).toContainText('se llama etnocentrismo')
  await verificarYSeguir(page)
  await expect(page.getByText(RESULTADOS.practica.bien(1, 1))).toBeVisible({ timeout: 30_000 })

  await expect
    .poll(async () => {
      const [fila] = (await sql`
        SELECT a.question_type, a.is_correct FROM quiz_answers a
        JOIN quiz_attempts t ON t.id = a.quiz_attempt_id
        WHERE t.user_id = 'stg-demo-sofia' AND a.question_id = 'p1'
        ORDER BY a.id DESC LIMIT 1
      `) as { question_type: string; is_correct: boolean }[]
      return fila ? [fila.question_type, fila.is_correct] : null
    }, { timeout: 30_000 })
    .toEqual(['missing_word', true])
})

test('F7 · calculada: el alumno ve números (no comodines), responde con coma y se guarda con su tipo', async ({ page }) => {
  test.setTimeout(120_000)
  await entrarComo(page, ALUMNA)
  // Como sale de la generación: ya con los valores sorteados.
  const sql = await practicarCon(page, [
    {
      id: 'k1',
      type: 'calculated',
      topic: 't1',
      topicName: 'Precios',
      question: 'Un bien cuesta 250 pesos y sube un 12 %. ¿Cuánto cuesta ahora?',
      plantilla: 'Un bien cuesta {p} pesos y sube un {x} %. ¿Cuánto cuesta ahora?',
      formula: '{p} * (1 + {x} / 100)',
      variables: [
        { name: 'p', min: 100, max: 500, decimals: 0 },
        { name: 'x', min: 5, max: 20, decimals: 0 },
      ],
      valores: { p: 250, x: 12 },
      correctAnswer: 280,
      tolerance: 0.01,
      explanation: '250 × 1,12 = 280.',
    },
  ])
  await expect(page.getByRole('heading', { name: /cuesta 250 pesos y sube un 12 %/ })).toBeVisible({ timeout: 30_000 })
  // 279,5 está dentro del 1 %.
  // COM9b: el cuestionario es una capa (role=dialog) encima de la página; «Otra cantidad» de atrás sigue en el árbol, inerte.
  await page.getByRole('dialog', { name: CUESTIONARIO_A_PANTALLA.etiqueta }).getByRole('textbox').first().fill('279,5')
  await verificarYSeguir(page)
  await expect(page.getByText(RESULTADOS.practica.bien(1, 1))).toBeVisible({ timeout: 30_000 })

  await expect
    .poll(async () => {
      const [fila] = (await sql`
        SELECT a.question_type, a.is_correct, a.answer_payload FROM quiz_answers a
        JOIN quiz_attempts t ON t.id = a.quiz_attempt_id
        WHERE t.user_id = 'stg-demo-sofia' AND a.question_id = 'k1'
        ORDER BY a.id DESC LIMIT 1
      `) as { question_type: string; is_correct: boolean; answer_payload: { selectedValue: number; correctAnswer: number } }[]
      return fila ? [fila.question_type, fila.is_correct, fila.answer_payload.selectedValue, fila.answer_payload.correctAnswer] : null
    }, { timeout: 30_000 })
    .toEqual(['calculated', true, 279.5, 280])
})

test.afterEach(async ({ page }) => {
  await borrarCuestionarios(page)
})

test('F8 · el docente elige un tipo de "Más tipos (como en Moodle)" y la generación lo pide', async ({ page }) => {
  test.setTimeout(120_000)
  vigilarCuestionarios(page)
  await entrarComo(page, DOCENTE)
  let pedido: { questionTypes?: string[] } | null = null
  await page.route('**/api/generate-quiz', async (ruta) => {
    pedido = ruta.request().postDataJSON()
    const cantidad = Number((pedido as { questionCount?: number } | null)?.questionCount) || 5
    await ruta.fulfill({
      json: {
        questions: Array.from({ length: cantidad }, (_, i) => (
          {
            id: `m${i + 1}`,
            type: 'matching',
            topic: 't1',
            topicName: 'Tema',
            question: 'Uní cada concepto con su definición.',
            pairs: [
              { left: 'Clima', right: 'Condiciones de largo plazo' },
              { left: 'Tiempo', right: 'Condiciones de un momento' },
              { left: 'Relieve', right: 'Formas de la superficie' },
            ],
            explanation: '',
          }
        )),
      },
    })
  })
  await page.goto('/teacher?seccion=materias')
  await page.getByRole('button', { name: 'Crear cuestionario' }).first().click()
  await page.getByRole('button', { name: /Unidad 1/ }).first().click()
  await page.getByRole('button', { name: /^Generar cuestionario/ }).click()
  await page.getByRole('button', { name: 'Cambiar', exact: true }).click() // AM4: el formato queda plegado
  const grupo = page.getByRole('button', { name: /Más tipos \(como en Moodle\)/ })
  await expect(grupo).toBeVisible()
  await grupo.click()
  await page.getByRole('button', { name: /Emparejamiento/ }).click()
  await expect(page.getByRole('button', { name: /Emparejamiento/ })).toHaveAttribute('aria-pressed', 'true')
  await elegirYGenerar(page, 5)
  // AM5: se revisa lo que llegó y se guarda; «Probarlo yo» arranca el cuestionario.
  await guardarYSeguir(page, 'Probarlo yo')
  await expect.poll(() => JSON.stringify(pedido?.questionTypes ?? null), { timeout: 30_000 }).toContain('matching')
  // Y la pregunta de emparejamiento se responde como tal.
  await expect(page.getByText('Elegí la pareja de cada uno.')).toBeVisible({ timeout: 30_000 })
})

test('U1 · si un tipo pedido no se puede, el docente ve por qué', async ({ page }, info) => {
  test.setTimeout(120_000)
  vigilarCuestionarios(page)
  await entrarComo(page, DOCENTE)
  await page.route('**/api/generate-quiz', async (ruta) => {
    const pedido = ruta.request().postDataJSON() as { questionCount?: number }
    const cantidad = Number(pedido?.questionCount) || 5
    const preguntas = Array.from({ length: cantidad }, (_, i) => ({
          id: `m${i + 1}`,
          type: 'matching',
          topic: 't1',
          topicName: 'Tema',
          question: `Uní cada concepto con su definición (${i + 1}).`,
          pairs: [
            { left: 'Clima', right: 'Condiciones de largo plazo' },
            { left: 'Tiempo', right: 'Condiciones de un momento' },
            { left: 'Relieve', right: 'Formas de la superficie' },
          ],
          explanation: '',
        }))
    // AM1: por el stream, el aviso de tipos es una línea más.
    if ((ruta.request().headers()['accept'] ?? '').includes('application/x-ndjson')) {
      const lineas = [
        { tipo: 'inicio', total: cantidad },
        ...preguntas.map((pregunta, indice) => ({ tipo: 'pregunta', id: pregunta.id, indice, pregunta })),
        { tipo: 'aviso', mensaje: 'No armamos preguntas de tipo calculada porque esta unidad no tiene cálculos.' },
        { tipo: 'fin', recibidas: cantidad, faltan: 0 },
      ]
      await ruta.fulfill({ status: 200, contentType: 'application/x-ndjson', body: lineas.map((l) => JSON.stringify(l) + '\n').join('') })
      return
    }
    await ruta.fulfill({
      json: {
        questions: preguntas,
        avisosDeTipos: [{ tipo: 'calculated', motivo: 'sin-calculos' }],
      },
    })
  })
  await page.goto('/teacher?seccion=materias')
  await page.getByRole('button', { name: 'Crear cuestionario' }).first().click()
  await page.getByRole('button', { name: /Unidad 1/ }).first().click()
  await page.getByRole('button', { name: /^Generar cuestionario/ }).click()
  await page.getByRole('button', { name: 'Cambiar', exact: true }).click() // AM4: el formato queda plegado
  await page.getByRole('button', { name: /Más tipos \(como en Moodle\)/ }).click()
  await page.getByRole('button', { name: /Emparejamiento/ }).click()
  await page.getByRole('button', { name: /Calculada/ }).click()
  await elegirYGenerar(page, 5)
  // AM5: el aviso llega con la generación y se lee en «Revisá tu cuestionario», antes de guardar.
  const aviso = page.getByText('No armamos preguntas de tipo calculada porque esta unidad no tiene cálculos.').first()
  await expect(aviso).toBeVisible({ timeout: 30_000 })
  await page.screenshot({ path: carpetaDeCapturas(`ronda-u/u1/aviso-${info.project.name}-1280.png`) })
  await page.setViewportSize({ width: 390, height: 800 })
  await expect(aviso).toBeVisible()
  await page.screenshot({ path: carpetaDeCapturas(`ronda-u/u1/aviso-${info.project.name}-390.png`) })
})
