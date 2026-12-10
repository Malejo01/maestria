import { expect, test, type Page } from '@playwright/test'
import { contestarPreguntaDelArchivo, preguntasSimuladas, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, entrarDocente, guardarVideo, PREFIJO, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion } from './az-ayudas'

/**
 * AR1 · Martín, profe de nivel superior, en la compu (1280 × 800), de punta a punta
 * con la IA simulada (USD 0):
 *
 *   1. sube el temario en PDF (la lectura del archivo está simulada: devuelve dos unidades)
 *   2. arma un diagnóstico integral para su curso (la generación, que corre en el servidor, se
 *      simula en el navegador: el spec guarda en la base las preguntas que la IA habría devuelto)
 *   3. revisa y aprueba: recién ahí le llega a los alumnos
 *   4. una alumna lo rinde en otro contexto de navegador; Martín la ve «rindiendo ahora» en vivo
 *   5. ella termina; Martín cierra el diagnóstico
 *   6. ella ve «lo que ya tenés bien / lo que conviene reforzar», sin nota
 *   7. «Practicar lo que me falta»: la práctica de lo que flojea (generación simulada)
 *
 * [BLOQUEADO EN EL CI DE GITHUB salvo que exista DATABASE_URL_STAGING_CI] Necesita `npm run dev:staging`:
 *
 *   npx playwright test e2e/ar1-martin.spec.ts
 *
 * Docente nuevo en cada corrida (`stg-ar1-martin-…`, @staging.invalid) con plan pago; se borra con
 * todo lo que creó. Video en docs/capturas/ar1/martin.webm.
 */
const VIEWPORT = { width: 1280, height: 800 }
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-ar1-martin-${SUFIJO}`
const MATERIA = `${PREFIJO} Análisis Matemático ${SUFIJO}`
const CURSO = `${PREFIJO} Comisión A ${SUFIJO}`
const BASE = process.env.E2E_BASE ?? 'http://localhost:3000'

const ALUMNA = 'Lucía Prueba AR1'
const OTROS = ['Mariano Prueba AR1', 'Nadia Prueba AR1']
/** El tema que la alumna acierta y el que falla: la práctica tiene que ser sólo del segundo. */
const TEMA_BIEN = 'Límites'
const TEMA_FLOJO = 'Derivadas'

test.use({ viewport: VIEWPORT, video: { mode: 'on', size: VIEWPORT } })
test.afterEach(async ({ page }) => {
  await guardarVideo(page, 'martin')
})

/** La lectura del programa, simulada: dos unidades de dos temas, en el formato de progreso (ndjson) de la ruta. */
async function simularLecturaDePrograma(page: Page) {
  await page.route('**/api/teacher/programs/extract', async (ruta) => {
    const resultado = {
      sourceFileName: 'programa-analisis.pdf',
      sourceMimeType: 'application/pdf',
      sourceFileSizeBytes: 1024,
      units: [
        { id: 'u1', name: 'Unidad 1: Límites y continuidad', topics: [{ id: 't1', name: TEMA_BIEN }, { id: 't2', name: 'Continuidad' }] },
        { id: 'u2', name: 'Unidad 2: Cálculo diferencial', topics: [{ id: 't3', name: TEMA_FLOJO }, { id: 't4', name: 'Regla de la cadena' }] },
      ],
      extractionMethod: 'ai',
      extractionConfidence: 0.9,
      lowConfidence: false,
      summary: { unitCount: 2, topicCount: 4 },
      nivelSugerido: { nivel: 'Superior', grado: '1er Año' },
    }
    await ruta.fulfill({
      status: 200,
      contentType: 'application/x-ndjson',
      body: [{ etapa: 'leyendo' }, { etapa: 'leido' }, { etapa: 'ordenando' }, { etapa: 'listo', resultado }]
        .map((linea) => `${JSON.stringify(linea)}\n`)
        .join(''),
    })
  })
}

/** El total de preguntas, del contador «1/8» del cuestionario que se está rindiendo. */
async function totalDePreguntas(pagina: Page): Promise<number> {
  const contador = pagina.getByText(/^1\/\d+$/)
  await expect(contador).toBeVisible({ timeout: 30_000 })
  return Number(((await contador.innerText()).match(/\/(\d+)/) ?? [])[1])
}

/**
 * Responde la pregunta `numero` del diagnóstico: la primera opción si es del tema que acierta y la
 * segunda si es del que falla (el enunciado empieza con el nombre del tema). Un diagnóstico no
 * muestra si acertó: va directo a «Siguiente» o «Terminar».
 */
async function responderDelDiagnostico(pagina: Page, numero: number, total: number) {
  await expect(pagina.getByText(new RegExp(`^${numero}/${total}$`))).toBeVisible({ timeout: 30_000 })
  const flojo = await pagina.getByText(new RegExp(`${TEMA_FLOJO} \\(\\d+\\)`)).first().isVisible().catch(() => false)
  await pagina.getByRole('radio').nth(flojo ? 1 : 0).click()
  const boton = pagina.getByRole('button', { name: /^(Siguiente|Terminar)/ }).first()
  await expect(boton).toBeEnabled({ timeout: 15_000 })
  await boton.click()
}

test('AR1 · Martín: temario, diagnóstico, seguimiento en vivo, cierre, resultado y práctica', async ({ page, browser }) => {
  test.setTimeout(600_000)
  const sql = await sqlDeStaging()
  let generacionesDelDiagnostico = 0
  const pedidosDeLaPractica: { topics?: { id?: string; name?: string }[]; questionCount?: number }[] = []

  try {
    await crearDocente(sql, { id: DOCENTE_ID, nombre: 'Docente Prueba AR1 Martín', modalidad: 'curso', planPago: true, nivelPlan: 3 })
    await simularLecturaDePrograma(page)
    await entrarDocente(page, DOCENTE_ID)

    // ── 1 · El temario, desde un PDF ────────────────────────────────────────
    await page.goto('/teacher?seccion=materias')
    await page.locator('[data-recorrido="temario"]').first().click()
    const wizard = page.getByRole('dialog', { name: 'Crear materia' })
    await expect(wizard).toBeVisible()
    // Paso 1 · nivel y año: Superior (el año se escribe a mano si el plan oficial no lo trae).
    await wizard.getByRole('button', { name: /Nivel Superior/ }).click()
    const anio = wizard.getByRole('textbox', { name: 'Año o grado' })
    if (await anio.isVisible({ timeout: 5_000 }).catch(() => false)) await anio.fill('1er Año')
    else await wizard.getByRole('button', { name: /^1er/ }).first().click()
    await wizard.getByRole('button', { name: 'Continuar' }).click()
    // Paso 2 · el nombre de la materia.
    await wizard.getByRole('textbox', { name: 'Nombre de la materia' }).fill(MATERIA)
    await wizard.getByRole('button', { name: 'Continuar' }).click()
    // Paso 3 · el temario, desde un archivo.
    // AS4: si aparece la pregunta del archivo, «Sí, subirlo».
    await contestarPreguntaDelArchivo(wizard, 'archivo')
    if (!(await wizard.locator('#program-file').count())) {
      await wizard.getByRole('button', { name: /Agregar temas personalizados/ }).click().catch(() => undefined)
      await wizard.getByRole('button', { name: /Importar desde un archivo/ }).click()
    }
    // El archivo va con un nombre ficticio; la lectura está simulada (el contenido no importa).
    await wizard.locator('#program-file').setInputFiles({ name: 'programa-analisis.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% programa ficticio AR1\n%%EOF') })
    await wizard.getByRole('button', { name: 'Leer el archivo' }).click()
    await expect(wizard.getByText(/^Listo: 2 unidades?/)).toBeVisible({ timeout: 30_000 })
    for (let i = 0; i < 6; i++) {
      const crear = wizard.getByRole('button', { name: 'Crear materia' })
      if (await crear.isVisible().catch(() => false)) {
        const carrera = wizard.getByRole('textbox', { name: /Carrera/ })
        if ((await carrera.isVisible().catch(() => false)) && !(await carrera.inputValue())) await carrera.fill('Licenciatura en Matemática')
        const metodologia = wizard.getByRole('textbox', { name: 'Tu metodología de enseñanza' })
        if (await metodologia.isVisible().catch(() => false)) await metodologia.fill('Clases teóricas y guías de ejercicios.')
        await crear.click()
        break
      }
      const nombreTarde = wizard.getByRole('textbox', { name: 'Nombre de la materia' })
      if ((await nombreTarde.isVisible().catch(() => false)) && !(await nombreTarde.inputValue())) await nombreTarde.fill(MATERIA)
      await wizard.getByRole('button', { name: 'Continuar' }).click()
      await page.waitForTimeout(500)
    }
    await expect(wizard).toBeHidden({ timeout: 60_000 })
    await expect(page.getByText(MATERIA, { exact: true }).first()).toBeVisible({ timeout: 30_000 })

    // Su curso y sus alumnos (por la API: no es lo que se prueba acá).
    const programas = (await (await page.request.get('/api/teacher/programs')).json()) as { programs: { id: number; subject_name?: string; subjectName?: string }[] }
    const programa = programas.programs.find((p) => (p.subjectName ?? p.subject_name) === MATERIA)
    expect(programa, 'la materia recién creada').toBeTruthy()
    const aula = await page.request.post('/api/teacher/classrooms', { data: { teacherProgramId: programa!.id, name: CURSO } })
    expect(aula.ok(), await aula.text()).toBe(true)
    const { id: grupoId, join_code: codigo } = ((await aula.json()) as { classroom: { id: number; join_code: string } }).classroom

    // ── 2 · Armar el diagnóstico (la generación del servidor, simulada) ──────
    await page.route('**/api/teacher/diagnosticos/*/cuestionarios', async (ruta) => {
      generacionesDelDiagnostico++
      const diagnosticoId = Number(new URL(ruta.request().url()).pathname.split('/')[4])
      const pedido = ruta.request().postDataJSON() as { unidadId: string | null; temas: { id: string; preguntas: number }[] }
      const [d] = (await sql`SELECT teacher_program_id FROM diagnosticos WHERE id = ${diagnosticoId} AND teacher_id = ${DOCENTE_ID}`) as { teacher_program_id: number }[]
      const [p] = (await sql`SELECT subject_name, units FROM teacher_programs WHERE id = ${d.teacher_program_id}`) as { subject_name: string; units: unknown }[]
      const unidades = (typeof p.units === 'string' ? JSON.parse(p.units) : p.units) as { id: string; topics: { id: string; name: string }[] }[]
      const nombreDe = (id: string) => unidades.flatMap((u) => u.topics).find((t) => t.id === id)?.name ?? id
      const preguntas = pedido.temas.flatMap((tema) =>
        preguntasSimuladas(tema.preguntas).map((q, k) => ({
          ...q,
          id: `diag-${tema.id}-${k + 1}`,
          topic: tema.id,
          topicName: nombreDe(tema.id),
          question: `${nombreDe(tema.id)} (${k + 1}): ¿cuánto es ${k + 2} + ${k + 2}?`,
        })),
      )
      const temas = pedido.temas.map((t) => ({ id: t.id, name: nombreDe(t.id) }))
      const titulo = `Diagnóstico integral · ${p.subject_name}`
      const [q] = (await sql`
        INSERT INTO teacher_quizzes (
          user_id, teacher_program_id, title, subject_name, mode, status, selected_topics,
          question_count, questions, pedagogy_context, tipo, diagnostico_id, unidad_id, created_at, updated_at
        ) VALUES (
          ${DOCENTE_ID}, ${d.teacher_program_id}, ${titulo}, ${p.subject_name}, 'practico', 'pending_share',
          ${JSON.stringify(temas)}, ${preguntas.length}, ${JSON.stringify(preguntas)}, NULL,
          'diagnostico', ${diagnosticoId}, ${pedido.unidadId}, NOW(), NOW()
        ) RETURNING id
      `) as { id: number }[]
      await ruta.fulfill({ json: { quizId: Number(q.id), preguntas: preguntas.length, descartadas: 0 } })
    })

    // Los otros dos alumnos entran al curso por el link (por la API) antes de que llegue el diagnóstico.
    for (const otro of OTROS) {
      const res = await fetch(`${BASE}/api/classrooms/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: codigo, displayName: otro }),
      })
      expect(res.ok, `${otro}: ${res.status} ${await res.text()}`).toBe(true)
    }

    await page.goto(`/teacher/grupos/${grupoId}?pestaña=diagnosticos`)
    await page.getByRole('button', { name: 'Armar diagnóstico', exact: true }).first().click()
    const armar = page.getByRole('dialog', { name: 'Armar diagnóstico' })
    await armar.getByRole('radio', { name: /Integral/ }).check()
    await armar.getByRole('button', { name: 'Generar', exact: true }).click()
    await expect(armar.getByText(/^Listo\. Quedaron armados/)).toBeVisible({ timeout: 60_000 })
    expect(generacionesDelDiagnostico, 'el integral es un solo cuestionario').toBe(1)
    await armar.getByRole('button', { name: 'Cerrar', exact: true }).click()
    await expect(armar).toBeHidden()

    // ── 3 · Revisar y aprobar: hasta ahí no le llega a nadie ─────────────────
    await expect(page.getByText(/sin aprobar: todavía no le llegó a nadie/)).toBeVisible({ timeout: 30_000 })
    await page.getByRole('button', { name: /^Revisá y aprobá/ }).first().click()
    const revisar = page.getByRole('dialog').filter({ hasText: 'Leé las preguntas' })
    await expect(revisar).toBeVisible({ timeout: 30_000 })
    await revisar.getByRole('button', { name: /Aprobar todas y mandar/ }).click()
    // Sin haber revisado ninguna, la app pregunta si las aprueba igual.
    await revisar.getByRole('button', { name: /^Aprobar las \d+ y mandar/ }).click()
    await expect(page.getByRole('button', { name: /^Cerrar diagnóstico/ }).first()).toBeVisible({ timeout: 60_000 })

    // ── 4 · Lucía lo rinde en otro contexto; Martín la ve «rindiendo ahora» ──
    const contextoAlumna = await browser.newContext({ viewport: { width: 390, height: 844 } })
    await sinPrimeraVez(contextoAlumna)
    try {
      const alumna = await contextoAlumna.newPage()
      const unido = await contextoAlumna.request.post('/api/classrooms/join', { data: { code: codigo, displayName: ALUMNA } })
      expect(unido.ok(), await unido.text()).toBe(true)
      await alumna.goto('/aulas')
        await esperarHidratacion(alumna)
      await alumna.getByRole('button', { name: /^Empezar el diagnóstico/ }).first().click()
      await alumna.getByRole('button', { name: /^Empezar$/ }).click({ timeout: 5_000 }).catch(() => undefined)
      const total = await totalDePreguntas(alumna)
      // Responde la primera (sin verla corregida) y se queda en la segunda.
      await responderDelDiagnostico(alumna, 1, total)
      await expect(alumna.getByText(new RegExp(`^2/${total}$`))).toBeVisible({ timeout: 30_000 })

      await page.goto(`/teacher/grupos/${grupoId}?pestaña=tareas`)
      const rindiendo = page.getByRole('button', { name: /^1 rindiendo ahora/ })
      await expect(rindiendo).toBeVisible({ timeout: 60_000 })
      // LS66: la lista en vivo se pide al abrirla (y se sondea cada pocos segundos); con el servidor cargado tarda.
      // Se espera la respuesta 200 de ese pedido, que se escucha ANTES del click para no perderla.
      const listaEnVivo = page.waitForResponse((r) => /\/api\/teacher\/classrooms\/\d+\/assignments\/\d+\/en-vivo/.test(r.url()) && r.status() === 200, { timeout: 60_000 })
      await rindiendo.click()
      await listaEnVivo
      const enVivo = page.locator('[data-en-vivo]')
      await expect(enVivo).toBeVisible({ timeout: 30_000 })
      await expect(enVivo.getByText('1 alumno rindiendo ahora')).toBeVisible({ timeout: 30_000 })
      const fila = enVivo.getByRole('listitem').filter({ hasText: ALUMNA })
      await expect(fila).toBeVisible()
      await expect(fila.getByText('Rindiendo')).toBeVisible()
      await expect(fila.getByRole('button', { name: /^Pregunta 1: respondida/ })).toBeVisible()
      await expect(fila.getByRole('button', { name: 'Pregunta 2: la tiene abierta' })).toBeVisible({ timeout: 30_000 })

      // ── 5 · Lucía termina; Martín cierra el diagnóstico ───────────────────
      for (let i = 2; i <= total; i++) await responderDelDiagnostico(alumna, i, total)
      await expect(alumna.getByText('Listo, gracias')).toBeVisible({ timeout: 60_000 })
      await expect(alumna.getByText('Cuando tu profe lo cierre, vas a ver cómo te fue.')).toBeVisible()

      await page.goto(`/teacher/grupos/${grupoId}?pestaña=diagnosticos`)
      await page.getByRole('button', { name: 'Cerrar diagnóstico', exact: true }).first().click()
      await page.getByRole('button', { name: 'Sí, cerrarlo' }).click()
      await expect(page.getByText('Cerrado', { exact: true }).first()).toBeVisible({ timeout: 60_000 })

      // ── 6 · Lucía ve «bien / a reforzar», sin nota ────────────────────────
      await alumna.route('**/api/generate-quiz', async (ruta) => {
        const pedido = ruta.request().postDataJSON() as { topics?: { id?: string; name?: string }[]; questionCount?: number }
        pedidosDeLaPractica.push(pedido)
        await ruta.fulfill({ json: { questions: preguntasSimuladas(Number(pedido.questionCount) || 3) } })
      })
      await alumna.goto('/aulas')
      const resultado = alumna.locator('[data-resultado-diagnostico]')
      await expect(resultado).toBeVisible({ timeout: 60_000 })
      await expect(resultado.getByText('Cómo te fue en el diagnóstico')).toBeVisible()
      await expect(resultado.getByText('Lo que ya tenés bien')).toBeVisible()
      await expect(resultado.getByText('Lo que conviene reforzar')).toBeVisible()
      await expect(resultado.getByRole('listitem').filter({ hasText: TEMA_BIEN })).toContainText('Bien')
      await expect(resultado.getByRole('listitem').filter({ hasText: TEMA_FLOJO })).toContainText('A reforzar')
      // Sin nota ni porcentaje: «No es una nota: es por dónde seguir».
      await expect(resultado.getByText('No es una nota: es por dónde seguir.')).toBeVisible()
      const textoDelResultado = await resultado.innerText()
      expect(textoDelResultado, 'ni un número: ni nota ni porcentaje').not.toMatch(/\d/)

      // ── 7 · «Practicar lo que me falta»: sólo lo que flojea ───────────────
      await resultado.getByRole('button', { name: 'Practicar lo que me falta' }).click()
      await expect(alumna.getByText(/^1\/\d+$/)).toBeVisible({ timeout: 60_000 })
      expect(pedidosDeLaPractica).toHaveLength(1)
      const temasPedidos = JSON.stringify(pedidosDeLaPractica[0].topics ?? [])
      expect(temasPedidos).toContain(TEMA_FLOJO)
      expect(temasPedidos).not.toContain(TEMA_BIEN)
    } finally {
      await contextoAlumna.close()
    }
  } finally {
    await borrarTodo(sql, DOCENTE_ID)
  }
})
