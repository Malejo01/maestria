import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { abrirElPracticar, contenido, cobroDelPedido, entrarConId, marca, reabrirLaPracticaDeHoy, sqlDeStaging } from './ayudas'
import AxeBuilder from '@axe-core/playwright'
import { AUTODIDACTA, AUTODIDACTA_PROGRESO, MENSAJE_DE_PROGRESO, PREPARAR, TRABAJO_PRACTICO } from '../lib/textos'
import { BASE } from './base'

/**
 * BI6 · El recorrido de Agus, de punta a punta, en el celular (390 × 844), con TODA la IA simulada (USD 0).
 *
 * Agus tiene 20 años, cursa 2.º año de un profesorado de primaria y rinde «Didáctica de la Matemática».
 * Nunca usó MaestrIA: entra con un link que le pasó su profe.
 *
 *   1. /preparar?codigo=…  (sin sesión): la página corta, «Entrá con Google» con el código en la vuelta
 *   2. entrada: con cuenta, /preparar la manda a /autodidacta con el código; declara que es mayor de 18
 *   3. sube el programa (qa-fixtures/programas-terciario/didactica-de-la-matematica.pdf; la lectura, simulada)
 *   4. la materia con su pase: «Tu instituto te regala el pase de esta materia» y «Activar mi pase»
 *   5. diagnóstico y «Elegí qué practicar»: la Unidad 2, 5 preguntas, cuestionario
 *   6. trabajo práctico de la Unidad 1: armar, responder, entregar, devolución por niveles y sin nota
 *   7. «Practicar este tema» en un tema flojo: 5 preguntas de ese tema y «Flojo» → «Regular»
 *   8. BK3 · la semana del final (examen a pocos días): «Te faltan N días: hoy, simulacro de 20 minutos» y el simulacro corto
 *   9. BK3 · el día después del examen: «¿Cómo te fue?» y «Aprobé» archiva la materia
 *
 * BK4: al terminar una práctica, el mensaje «Lo que se movió con tu práctica» (sin porcentaje ni nota).
 * BK2: el trabajo práctico es de OTRO tipo que el variado («Comentario de un texto o fuente», simulado).
 *
 * SIMULADO con `page.route` (las respuestas son ficticias):
 *   - `/api/curriculum/parse-program`        la lectura del programa (las 4 unidades y sus temas, tomados del .md del fixture)
 *   - `/api/generate-quiz`                   preguntas ficticias de los temas pedidos
 *   - `POST /api/autodidacta/<id>/trabajo-practico`  `generar` (consignas + firma ficticia) y `corregir` (devolución con niveles)
 *   - `/api/pagos/resumen` y `/api/pagos/checkout`   un código que cubre el 100 %: el e2e no depende de un código en staging
 *
 * GUARDA DE GASTO: una ruta de IA que no tenga su simulación NO llega al servidor (se aborta) y el test falla.
 *
 * LÍMITES: (a) `/api/autodidacta/<id>/trabajo-practico` está simulada, así que el servidor no corre `guardarResultado`
 * ni `registrarUso`: el spec guarda el resultado del TP por `/api/autodidacta/<id>/resultados` (la misma función)
 * para que el progreso por tema se mueva como lo movería la ruta real. (b) Ídem `registrarUso` de `generate-quiz`: la
 * cuenta de «2 prácticas gratis» no corre acá (la cubren autodidacta-pase.spec y los tests de la ruta). (c) El ingreso con
 * Google no se prueba: se entra por `/sign-in/dev` con un alumno nuevo.
 *
 * Datos: un alumno `stg-bi6-agus-<sufijo>` y su materia «E2E · Didáctica de la Matemática <fecha>», que se borran al final.
 *
 *   npx playwright test e2e/bi6-agus.spec.ts --reporter=line
 */
const VIEWPORT = { width: 390, height: 844 }
const SUFIJO = Date.now().toString(36)
const AGUS_ID = `stg-bi6-agus-${SUFIJO}`
const MATERIA = `E2E · Didáctica de la Matemática ${marca()}`
const CODIGO = 'INSTITUTO-BI6'
const PDF = 'qa-fixtures/programas-terciario/didactica-de-la-matematica.pdf'
const MD = 'qa-fixtures/programas-terciario/didactica-de-la-matematica.md'
/** La fecha de hoy en la Argentina (la base corre en UTC: de noche, `CURRENT_DATE` ya es mañana y el examen de «ayer» sería el de hoy). */
const HOY_AR = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })

test.use({ viewport: VIEWPORT, locale: 'es-AR' })

/** Las rutas con un modelo detrás. Si se pide una sin simular, se aborta y el test falla. */
const RUTAS_DE_IA = [
  '**/api/generate-quiz',
  '**/api/curriculum/parse-program',
  '**/api/autodidacta/*/trabajo-practico',
  '**/api/quiz/pista',
  '**/api/quiz/grade-short-answer',
  '**/api/quiz/revancha',
  '**/api/explain-error',
  '**/api/ayuda/como-hago',
  '**/api/teacher/**',
]

interface Unidad {
  name: string
  topics: { name: string }[]
}

/** Las unidades y temas del programa ficticio, leídas del .md que dio origen al PDF (así la simulación nunca se desvía del fixture). */
function unidadesDelFixture(): Unidad[] {
  const unidades: Unidad[] = []
  let actual: Unidad | null = null
  let enContenidos = false
  for (const linea of readFileSync(MD, 'utf8').split(/\r?\n/)) {
    if (/^## /.test(linea)) enContenidos = /^## Contenidos/.test(linea)
    if (!enContenidos) continue
    const u = linea.match(/^### (Unidad \d+: .+)$/)
    if (u) {
      actual = { name: u[1].trim(), topics: [] }
      unidades.push(actual)
    } else if (/^Bibliograf/i.test(linea)) actual = null
    else if (actual && /^- /.test(linea)) actual.topics.push({ name: linea.slice(2).trim() })
  }
  return unidades
}

/** Las preguntas ficticias de los temas pedidos: la correcta es siempre «Respuesta correcta» (se elige por su texto, sin depender del orden). */
function preguntasDeLosTemas(temas: { id: string; name: string }[], cantidad: number) {
  return Array.from({ length: cantidad }, (_, i) => {
    const t = temas[i % temas.length]
    return {
      id: `bi6-${i + 1}`,
      type: 'multiple_choice',
      topic: t.id,
      topicName: t.name,
      question: `Pregunta ${i + 1}: sobre «${t.name}». ¿Cuál es la respuesta correcta?`,
      options: ['Respuesta correcta', 'Respuesta errada uno', 'Respuesta errada dos', 'Respuesta errada tres'],
      correctAnswer: 0,
      explanation: 'Es la respuesta correcta.',
    }
  })
}

/** BK2: con un tipo de trabajo elegido, todas las consignas son de ese tipo (el comentario lleva su fragmento ficticio). */
const CONSIGNAS_FICTICIAS = (temas: string[], tipoDeTrabajo?: string) =>
  temas.map((tema, i) => ({
    id: `c${i + 1}`,
    tema,
    tipo: tipoDeTrabajo ?? (['explicar', 'justificar', 'caso'] as const)[i],
    enunciado: `${tipoDeTrabajo === 'comentario' ? 'Fragmento: un texto ficticio sobre el tema. ' : ''}Consigna ficticia ${i + 1}: explicá con tus palabras «${tema}» y dá un ejemplo de aula.`,
    guia: 'Guía ficticia: debería nombrar el concepto y dar un ejemplo.',
    criterios: ['Nombra el concepto con precisión', 'Da un ejemplo de aula'],
  }))

interface Simulaciones {
  /** Pedidos de `/api/generate-quiz` (cuerpo). */
  generaciones: { topics: { id: string; name: string }[]; questionCount: number; autodidactaTipo?: string }[]
  tp: { generar: number; corregir: number; tipos: (string | undefined)[] }
  checkout: { plan?: string; materia?: number; codigo?: string }[]
  /** Pedidos a una ruta de IA que NO estaba simulada (deben ser 0). */
  sinSimular: string[]
  /** Pedidos a `/api/autodidacta/<id>/trabajo-practico` mientras no hay materia. */
  materiaId: number
}

/** Registra la guarda y todas las simulaciones en la página. Lo último registrado gana: la guarda va primero. */
async function simularTodo(page: Page, unidades: Unidad[]): Promise<Simulaciones> {
  const sim: Simulaciones = { generaciones: [], tp: { generar: 0, corregir: 0, tipos: [] }, checkout: [], sinSimular: [], materiaId: 0 }

  // La guarda: lo que no tenga simulación propia cae acá, se anota y NO llega al servidor.
  for (const patron of RUTAS_DE_IA) {
    await page.route(patron, async (ruta) => {
      sim.sinSimular.push(`${ruta.request().method()} ${new URL(ruta.request().url()).pathname}`)
      await ruta.abort('blockedbyclient')
    })
  }

  await page.route('**/api/curriculum/parse-program', (ruta) =>
    ruta.fulfill({ json: { units: unidades, area: 'matematica', areaConfianza: 0.9, extractionMethod: 'ai' } }),
  )

  await page.route('**/api/generate-quiz', async (ruta) => {
    const pedido = ruta.request().postDataJSON() as { topics?: { id: string; name: string }[]; questionCount?: number; autodidactaTipo?: string; teacherProgramId?: number }
    const topics = pedido.topics ?? []
    const cantidad = Number(pedido.questionCount) || 5
    sim.generaciones.push({ topics, questionCount: cantidad, autodidactaTipo: pedido.autodidactaTipo })
    const cobro = await cobroDelPedido(pedido, { userId: AGUS_ID }) // CS2: el diagnóstico trae el cobro firmado (CQ1)
    await ruta.fulfill({ json: { questions: preguntasDeLosTemas(topics.length ? topics : [{ id: 'x', name: 'Tema' }], cantidad), ...(cobro ? { cobro } : {}) } })
  })

  await page.route('**/api/autodidacta/*/trabajo-practico', async (ruta) => {
    const pedido = ruta.request().postDataJSON() as { accion?: string; temas?: string[]; tipoDeTrabajo?: string; consignas?: { id: string; tema: string }[]; respuestas?: { consignaId: string; texto: string }[]; firma?: string; emitidoEn?: number }
    if (ruta.request().method() !== 'POST') return ruta.abort('blockedbyclient')
    if (pedido.accion === 'generar') {
      sim.tp.generar++
      sim.tp.tipos.push(pedido.tipoDeTrabajo)
      // Tres consignas, sobre los tres primeros temas pedidos (en el orden de «los flojos primero»).
      const temas = (pedido.temas ?? []).slice(0, 3)
      await ruta.fulfill({ json: { consignas: CONSIGNAS_FICTICIAS(temas, pedido.tipoDeTrabajo), firma: 'firma-ficticia-bi6', emitidoEn: Date.now() } })
      return
    }
    if (pedido.accion === 'corregir') {
      sim.tp.corregir++
      // Lo mínimo que el servidor real exigiría: la firma, las consignas y una respuesta por consigna.
      if (pedido.firma !== 'firma-ficticia-bi6' || typeof pedido.emitidoEn !== 'number' || (pedido.respuestas ?? []).length !== pedido.consignas?.length) {
        await ruta.fulfill({ status: 400, json: { error: TRABAJO_PRACTICO.pedidoInvalido } })
        return
      }
      const niveles = ['inicial', 'logrado', 'en_proceso'] as const
      const correcciones = pedido.consignas!.map((c, i) => ({
        consignaId: c.id,
        tema: c.tema,
        nivel: niveles[i],
        bien: `Bien ficticio ${i + 1}: nombraste el concepto.`,
        falto: `Faltó ficticio ${i + 1}: un ejemplo de aula.`,
        sugerencia: `Sugerencia ficticia ${i + 1}: sumá un ejemplo.`,
      }))
      // Lo que haría el servidor real al corregir: guardar el resultado con el peso del TP (Logrado 2/2, En proceso 1/2, Inicial 0/2).
      const puntos = { logrado: 2, en_proceso: 1, inicial: 0 } as const
      const porTema = correcciones.map((c) => ({ tema: c.tema, correctas: puntos[c.nivel], total: 2 }))
      const guardado = await page.request.post(`/api/autodidacta/${sim.materiaId}/resultados`, { data: { tipo: 'practica', porTema, nota: null } })
      if (!guardado.ok()) {
        await ruta.fulfill({ status: 500, json: { error: 'no se pudo guardar el resultado del TP en el spec' } })
        return
      }
      await ruta.fulfill({ json: { correcciones, porTema } })
      return
    }
    await ruta.fulfill({ status: 400, json: { error: TRABAJO_PRACTICO.pedidoInvalido } })
  })

  // El código del instituto cubre el 100 % del pase: se activa sin Mercado Pago.
  await page.route('**/api/pagos/resumen', (ruta) =>
    ruta.fulfill({ json: { cobro: null, codigo: { texto: CODIGO, ok: true, porcentaje: 100 }, conCheckout: false, manual: null, canje: true } }),
  )
  await page.route('**/api/pagos/checkout', async (ruta) => {
    sim.checkout.push(ruta.request().postDataJSON() as { plan?: string; materia?: number; codigo?: string })
    await ruta.fulfill({ json: { url: `/autodidacta/${sim.materiaId}?pase=bi6`, pago: 0, canje: true } })
  })
  return sim
}

/** axe (WCAG 2.1 A y AA y buenas prácticas): cero violaciones serias o críticas, sin excepciones. */
async function sinViolacionesGraves(page: Page, etiqueta: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).exclude('nextjs-portal').analyze()
  const graves = violations.filter((v) => ['critical', 'serious'].includes(String(v.impact)))
  const detalle = (v: (typeof violations)[number]) => `${v.impact} · ${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} → ${n.html.slice(0, 120)}`).slice(0, 4).join(' | ')}`
  expect(graves.map(detalle), `${etiqueta} a ${page.viewportSize()?.width} px: violaciones serias o críticas`).toEqual([])
}

/** La pregunta que está en pantalla (distinta de la anterior) y su tema. */
async function preguntaNueva(page: Page, anterior: string): Promise<{ texto: string; tema: string }> {
  const lugar = page.getByText(/Pregunta \d+: sobre «/).first()
  await expect.poll(async () => (await lugar.innerText().catch(() => '')) !== anterior, { timeout: 20_000, message: 'la pregunta siguiente no apareció' }).toBe(true)
  const texto = await lugar.innerText()
  return { texto, tema: texto.match(/«([^»]+)»/)?.[1] ?? '' }
}

/** Con devolución al final (diagnóstico, simulacro): elige y pasa. `acertar` decide por tema. */
async function responderAlFinal(page: Page, cuantas: number, acertar: (tema: string) => boolean) {
  let anterior = ''
  for (let i = 0; i < cuantas; i++) {
    const { texto, tema } = await preguntaNueva(page, anterior)
    anterior = texto
    await page.getByRole('radio', { name: acertar(tema) ? /Respuesta correcta/ : /Respuesta errada uno/ }).click()
    await page.getByRole('button', { name: i === cuantas - 1 ? 'Terminar' : 'Siguiente', exact: true }).click()
  }
}

/** Con devolución en cada pregunta (práctica): elige, verifica y sigue. */
async function responderConDevolucion(page: Page, cuantas: number, acertar: (tema: string) => boolean) {
  let anterior = ''
  for (let i = 0; i < cuantas; i++) {
    const { texto, tema } = await preguntaNueva(page, anterior)
    anterior = texto
    await page.getByRole('radio', { name: acertar(tema) ? /Respuesta correcta/ : /Respuesta errada uno/ }).click()
    await page.getByRole('button', { name: /^(Verificar|Siguiente|Terminar)/ }).first().click()
    await page.getByRole('button', { name: /^(Siguiente|Ver resultados)$/ }).click({ timeout: 10_000 })
  }
}

/** BK4: el mensaje de «qué se movió» está en pantalla, con un botón de lo que conviene, y no lleva porcentaje ni nota. */
async function mensajeDeProgresoSinNota(page: Page) {
  const mensaje = page.locator('[data-mensaje-de-progreso]')
  await expect(mensaje.getByRole('heading', { name: MENSAJE_DE_PROGRESO.titulo })).toBeVisible({ timeout: 30_000 })
  await expect(mensaje.getByText(MENSAJE_DE_PROGRESO.queConviene).or(mensaje.getByText(MENSAJE_DE_PROGRESO.poco))).toBeVisible()
  await expect(mensaje.getByRole('button')).toHaveCount(1)
  expect(await mensaje.innerText(), 'el mensaje de progreso no lleva porcentaje ni nota').not.toMatch(/%|\bnota\b|\b\d+\s*\/\s*10\b|racha/i)
}

test('BI6 · Agus: del link con código al progreso, con el trabajo práctico y «Practicar este tema» (IA simulada)', async ({ browser }) => {
  test.setTimeout(300_000)
  const sql = await sqlDeStaging()
  const unidades = unidadesDelFixture()
  expect(unidades.length, 'el fixture tiene 4 unidades').toBe(4)
  const todosLosTemas = unidades.flatMap((u) => u.topics.map((t) => t.name))
  expect(todosLosTemas.length).toBeGreaterThanOrEqual(16)

  // Agus: una alumna nueva con cuenta (rol ALUMNO ya elegido), sin materias y sin la declaración de mayor de 18.
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${AGUS_ID}, ${`${AGUS_ID}@staging.invalid`}, 'Agus Prueba BI6', 'ALUMNO', true, NOW(), NOW())
  `
  const contexto = await browser.newContext({ baseURL: BASE, viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  const page = await contexto.newPage()
  const medidas: Record<string, number | string> = {}
  const t0 = Date.now()

  try {
    const sim = await simularTodo(page, unidades)

    // ── 1 · El link con código, sin sesión ──────────────────────────────────
    await page.goto(`/preparar?codigo=${CODIGO}`)
    await expect(page.getByRole('heading', { level: 1, name: PREPARAR.titulo })).toBeVisible()
    for (const linea of PREPARAR.lineas) await expect(page.getByText(linea)).toBeVisible()
    await expect(page.getByText(PREPARAR.mayores)).toBeVisible()
    await expect(page.getByText(PREPARAR.conCodigo(CODIGO))).toBeVisible()
    const entrar = page.getByRole('link', { name: PREPARAR.entrar })
    await expect(entrar).toBeVisible()
    const caja = await entrar.boundingBox()
    expect(caja && caja.y + caja.height, '«Entrá con Google» se ve sin scroll').toBeLessThanOrEqual(VIEWPORT.height)
    const href = decodeURIComponent((await entrar.getAttribute('href')) ?? '')
    expect(href).toContain('/sign-in?rol=alumno')
    expect(href).toContain(`/preparar?codigo=${CODIGO}`)
    await sinViolacionesGraves(page, 'página del link (/preparar)')

    // ── 2 · La entrada: con cuenta (por /sign-in/dev, sin Google), el link la lleva al programa ─
    await entrarConId(page, AGUS_ID)
    await page.goto(`/preparar?codigo=${CODIGO}`)
    await page.waitForURL(/\/autodidacta\?codigo=INSTITUTO-BI6/, { timeout: 60_000 })
    await expect(page.getByRole('heading', { name: AUTODIDACTA.titulo, level: 1 })).toBeVisible({ timeout: 30_000 })
    // BO2: ya no se declara la edad al entrar; la declaración se pide al pagar el pase.
    await expect(page.getByRole('checkbox')).toHaveCount(0)
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem('maestria:codigo-del-link')), { message: 'el código queda en la pestaña' }).toBe(CODIGO)

    // ── 3 · Sube el programa (PDF ficticio; la lectura, simulada) ───────────
    await expect(page.getByText(AUTODIDACTA.programa)).toBeVisible({ timeout: 30_000 })
    await page.locator('input[type="file"]').setInputFiles(PDF)
    await expect(page.getByText(AUTODIDACTA.temasLeidos(unidades.length, todosLosTemas.length))).toBeVisible({ timeout: 30_000 })
    await page.getByLabel(AUTODIDACTA.nombre, { exact: true }).fill(MATERIA)
    await page.getByLabel(AUTODIDACTA.fechaExamen, { exact: true }).fill(new Date(Date.now() + 25 * 86_400_000).toISOString().slice(0, 10))
    await page.getByRole('button', { name: AUTODIDACTA.crear }).click()

    // ── 4 · La materia, con su pase ─────────────────────────────────────────
    await expect(page.getByRole('heading', { name: MATERIA, level: 1 })).toBeVisible({ timeout: 30_000 })
    const materiaId = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
    expect(materiaId).toBeGreaterThan(0)
    sim.materiaId = materiaId
    const regalo = page.getByText(AUTODIDACTA.codigoDelInstituto.regalado)
    await expect(regalo).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('[data-codigo-del-link="regalo"]')).toBeVisible()
    await expect(page.getByText(/Con el pase tenés simulacros/)).toBeVisible()
    await sinViolacionesGraves(page, 'la materia con el pase del instituto')
    await page.getByRole('button', { name: AUTODIDACTA.codigoDelInstituto.activar }).click()
    await page.waitForURL(/pase=bi6/, { timeout: 30_000 })
    expect(sim.checkout, 'un solo pedido de activación, con el código del link').toHaveLength(1)
    expect(sim.checkout[0]).toMatchObject({ plan: 'pase_alumno', materia: materiaId, codigo: CODIGO })
    // El webhook / el canje real dejarían el pase vigente; el spec lo anota como lo haría el servidor.
    await sql`UPDATE teacher_programs SET pase_hasta = ${HOY_AR}::date + 40 WHERE id = ${materiaId} AND user_id = ${AGUS_ID} AND personal = TRUE`
    // Una navegación nueva y no `reload()`, como en autodidacta.spec.ts:77: la app todavía navega después de `pase=bi6` y el reload sale ERR_ABORTED.
    // Lo que se afirma sale del servidor (`acceso.pase`), no del `?pase=` de la URL.
    await page.goto(`/autodidacta/${materiaId}`)
    await expect(contenido(page).getByText(/Tenés el pase de esta materia hasta el/)).toBeVisible({ timeout: 30_000 })

    // BK7: sin grupo y con una materia, «Mis tareas» (/aulas) la lleva a «Mis materias».
    await page.goto('/aulas')
    await page.waitForURL(/\/autodidacta(\?|$)/, { timeout: 60_000 })
    await page.goto(`/autodidacta/${materiaId}`)
    await expect(page.getByRole('heading', { name: MATERIA, level: 1 })).toBeVisible({ timeout: 30_000 })

    // ── 5 · Diagnóstico (para tener qué practicar) y «Elegí qué practicar» ─
    // El diagnóstico es de una pregunta por tema, entre 5 y 20 (y sólo de los 20 primeros temas).
    const preguntasDelDiagnostico = Math.min(20, Math.max(5, todosLosTemas.length))
    const tDiag = Date.now()
    await page.getByRole('button', { name: AUTODIDACTA.hacerDiagnostico }).click()
    await expect(page.getByRole('radio').first()).toBeVisible({ timeout: 30_000 })
    medidas.segundosHastaLaPrimeraPregunta = Math.round((Date.now() - tDiag) / 100) / 10
    expect(sim.generaciones[0]).toMatchObject({ autodidactaTipo: 'diagnostico', questionCount: preguntasDelDiagnostico })
    // Agus falla el primer tema de la Unidad 1 y el primero de la Unidad 2: ésos quedan flojos, el resto «sin datos».
    const flojoU1 = unidades[0].topics[0].name
    const flojoU2 = unidades[1].topics[0].name
    await responderConDevolucion(page, preguntasDelDiagnostico, (tema) => tema !== flojoU1 && tema !== flojoU2)
    await page.getByRole('link', { name: AUTODIDACTA.verMiPlan }).click()

    await expect(page.getByRole('heading', { name: AUTODIDACTA_PROGRESO.titulo })).toBeVisible({ timeout: 30_000 })
    const flojos = page.getByRole('heading', { name: AUTODIDACTA.loQueReforzar }).locator('..')
    await expect(flojos.getByText(flojoU1)).toBeVisible()
    await expect(flojos.getByText(flojoU2)).toBeVisible()
    await expect(page.locator(`[data-tema="${flojoU1}"]`)).toHaveAttribute('data-nivel', 'flojo')
    await sinViolacionesGraves(page, 'la materia con el progreso por unidad')

    // «Elegí qué practicar»: la Unidad 2, 5 preguntas, cuestionario.
    const practicar = page.locator('[data-practicar-a-medida]')
    await abrirElPracticar(page)
    await practicar.scrollIntoViewIfNeeded()
    // L30: con resultados el título visible es el del plegado.
    await expect(contenido(page).locator('[data-practicar-plegado] > summary').getByText(AUTODIDACTA.practicar.titulo, { exact: true })).toBeVisible()
    await practicar.getByRole('checkbox', { name: /^Unidad 2\b/ }).check()
    await practicar.getByRole('button', { name: AUTODIDACTA.practicar.cuantas(5), exact: true }).click()
    await expect(practicar.getByRole('button', { name: AUTODIDACTA.practicar.cuestionario, exact: true })).toHaveAttribute('aria-pressed', 'true')
    await practicar.getByRole('button', { name: /^Empezar/ }).click()
    await expect(page.getByRole('radio').first()).toBeVisible({ timeout: 30_000 })
    const deLaUnidad2 = new Set(unidades[1].topics.map((t) => t.name))
    const practica = sim.generaciones.at(-1)!
    expect(practica.questionCount).toBe(5)
    expect(practica.autodidactaTipo).toBe('practica')
    expect(practica.topics.every((t) => deLaUnidad2.has(t.name)), 'los 5 temas son de la Unidad 2').toBe(true)
    expect(practica.topics[0].name, 'el flojo va primero').toBe(flojoU2)
    await responderConDevolucion(page, 5, () => true)
    // BK4: el mensaje de progreso, en la pantalla de resultados de la práctica (no en el diagnóstico).
    await mensajeDeProgresoSinNota(page)
    await page.getByRole('link', { name: AUTODIDACTA.volverAMiPlan }).click()
    await expect(page.locator('[data-que-cambio]').getByText(AUTODIDACTA_PROGRESO.queCambioTitulo)).toBeVisible({ timeout: 30_000 })

    // ── 6 · Trabajo práctico de la Unidad 1 ─────────────────────────────────
    const bloque = page.locator('[data-practicar-a-medida]')
    await abrirElPracticar(page)
    await bloque.scrollIntoViewIfNeeded()
    // La Unidad 2 quedó tildada de antes (la pantalla se recargó: arranca limpia); se elige sólo la 1.
    await bloque.getByRole('checkbox', { name: /^Unidad 1\b/ }).check()
    await bloque.getByRole('button', { name: AUTODIDACTA.practicar.trabajoPractico, exact: true }).click()
    // BK2: se elige un tipo que no es el variado: «Comentario de un texto o fuente».
    await expect(bloque.getByText(AUTODIDACTA.practicar.tipoDeTrabajoLegend)).toBeVisible()
    await bloque.getByRole('button', { name: new RegExp(`^${TRABAJO_PRACTICO.tipos.comentario.nombre}`) }).click()
    await expect(bloque.getByText(TRABAJO_PRACTICO.tipos.comentario.detalle)).toBeVisible()
    await expect(bloque.getByRole('button', { name: AUTODIDACTA.practicar.empezarTP })).toBeVisible()
    await bloque.getByRole('button', { name: AUTODIDACTA.practicar.empezarTP }).click()
    await expect(page.getByRole('heading', { name: TRABAJO_PRACTICO.titulo, level: 1 })).toBeVisible({ timeout: 30_000 })
    expect(sim.tp.generar, 'las consignas se arman una sola vez').toBe(1)
    expect(sim.tp.tipos, 'el pedido lleva el tipo elegido').toEqual(['comentario'])
    await expect(page.getByText(TRABAJO_PRACTICO.intro(3))).toBeVisible()
    // El flojo de la Unidad 1 va primero entre los temas pedidos.
    const consigna1 = page.getByText(/^Consigna 1 de 3 · /)
    await expect(consigna1).toContainText(flojoU1)
    const entregar = page.getByRole('button', { name: TRABAJO_PRACTICO.entregar })
    // BW5: sin escribir no se entrega: el botón avisa qué consignas faltan y el servidor no se llama.
    await entregar.click()
    await expect(page.getByText(TRABAJO_PRACTICO.faltanConsignas([1, 2, 3])), 'sin escribir no se puede entregar').toBeVisible()
    expect(sim.tp.corregir, 'entregar incompleto no llama al servidor').toBe(0)
    // Se llena una consigna por vez (solo se ve una).
    for (let i = 1; i <= 3; i++) {
      await page.getByRole('button', { name: new RegExp(`^Consigna ${i}:`) }).click() // BW5: tras avisar, las que faltan quedan marcadas «Falta»
      await page.getByRole('textbox', { name: new RegExp(`^Consigna ${i} de 3`) }).fill(`Respuesta ficticia ${i}: el número se usa para contar, ordenar y medir en situaciones de aula.`)
    }
    await entregar.click()
    await expect(page.getByRole('heading', { name: TRABAJO_PRACTICO.devolucionTitulo })).toBeVisible({ timeout: 30_000 })
    expect(sim.tp.corregir).toBe(1)
    const devolucion = page.locator('section[aria-labelledby="tp-devolucion"]')
    await expect(devolucion.getByText(TRABAJO_PRACTICO.nivelDe(TRABAJO_PRACTICO.nivel.inicial))).toBeVisible()
    await expect(devolucion.getByText(TRABAJO_PRACTICO.nivelDe(TRABAJO_PRACTICO.nivel.logrado))).toBeVisible()
    await expect(devolucion.getByText(TRABAJO_PRACTICO.nivelDe(TRABAJO_PRACTICO.nivel.en_proceso))).toBeVisible()
    await expect(devolucion.getByText(TRABAJO_PRACTICO.fragmentoInventado).first(), 'el comentario aclara que el fragmento no es una cita real').toBeVisible()
    await expect(devolucion.getByText(TRABAJO_PRACTICO.bien, { exact: false }).first()).toBeVisible()
    await expect(devolucion.getByText(TRABAJO_PRACTICO.falto, { exact: false }).first()).toBeVisible()
    await expect(devolucion.getByText(TRABAJO_PRACTICO.sugerencia, { exact: false }).first()).toBeVisible()
    // Sin nota numérica.
    const textoDeLaDevolucion = await devolucion.innerText()
    expect(textoDeLaDevolucion, 'la devolución no lleva nota').not.toMatch(/\bnota\s*:?\s*\d|\b\d+(?:[.,]\d+)?\s*\/\s*10\b|\b\d+\s*puntos?\b/i)
    await sinViolacionesGraves(page, 'la devolución del trabajo práctico')
    // BK4: el trabajo práctico también cuenta como práctica: el mensaje de progreso aparece bajo la devolución.
    await mensajeDeProgresoSinNota(page)
    await page.getByRole('button', { name: TRABAJO_PRACTICO.volver }).click()

    // El TP movió el progreso: el Logrado quedó «Bien»; el Inicial, «Flojo».
    const [, temaLogrado, temaEnProceso] = unidades[0].topics.map((t) => t.name)
    void temaEnProceso
    await expect(page.locator(`[data-tema="${temaLogrado}"]`)).toHaveAttribute('data-nivel', /bien|regular/, { timeout: 30_000 })
    await expect(page.locator(`[data-tema="${flojoU1}"]`)).toHaveAttribute('data-nivel', 'flojo')
    // Y al volver del TP también se ve «Qué cambió con tu práctica».
    await expect(page.locator('[data-que-cambio]').getByText(AUTODIDACTA_PROGRESO.queCambioTitulo)).toBeVisible({ timeout: 30_000 })

    // ── 7 · «Practicar este tema» en un tema flojo ──────────────────────────
    const practicarTema = page.getByRole('button', { name: AUTODIDACTA_PROGRESO.practicarTemaDe(flojoU1) })
    // LS23: los temas a reforzar de más de 3 van plegados; si éste está ahí, se abre el desplegable.
    if (!(await practicarTema.isVisible())) await page.locator('[data-otros-temas] summary').click()
    await practicarTema.scrollIntoViewIfNeeded()
    await expect(practicarTema).toBeEnabled()
    await practicarTema.click()
    await expect(page.getByRole('radio').first()).toBeVisible({ timeout: 30_000 })
    const deUnTema = sim.generaciones.at(-1)!
    expect(deUnTema.questionCount, '5 preguntas').toBe(5)
    expect(deUnTema.topics.map((t) => t.name), 'sólo de ese tema').toEqual([flojoU1])
    expect(deUnTema.autodidactaTipo).toBe('practica')
    await responderConDevolucion(page, 5, () => true)
    await page.getByRole('link', { name: AUTODIDACTA.volverAMiPlan }).click()
    const queCambio = page.locator('[data-que-cambio]')
    await expect(queCambio.getByText(AUTODIDACTA_PROGRESO.queCambioTitulo)).toBeVisible({ timeout: 30_000 })
    await expect(queCambio.getByText(AUTODIDACTA_PROGRESO.cambioSube(flojoU1, AUTODIDACTA_PROGRESO.niveles.flojo, AUTODIDACTA_PROGRESO.niveles.regular))).toBeVisible()
    await expect(page.locator(`[data-tema="${flojoU1}"]`)).toHaveAttribute('data-nivel', 'regular')

    // ── 8 · BK3: la semana del final ───────────────────────────────────────
    // CP5 · CJ2: con una práctica hecha hoy el aviso dice «listo por hoy» y ofrece «otro simulacro»; este paso prueba el día en que todavía no practicó, así que se reabre la práctica de hoy.
    await reabrirLaPracticaDeHoy(materiaId)
    // El examen pasa a estar a 4 días (la fecha se mueve en la base; el cálculo de días es del servidor, así que se tolera ±1 por huso).
    await sql`UPDATE teacher_programs SET fecha_examen = ${HOY_AR}::date + 4 WHERE id = ${materiaId} AND user_id = ${AGUS_ID} AND personal = TRUE`
    await page.goto(`/autodidacta/${materiaId}`)
    const semana = page.locator('[data-semana-del-final]')
    await expect(semana).toBeVisible({ timeout: 30_000 })
    await expect(semana).toHaveAttribute('data-semana-del-final', /^[345]$/)
    await expect(semana.getByText(/^Te faltan [345] días: hoy, simulacro de 20 minutos$/)).toBeVisible()
    // BK5c: Agus tiene el pase (simulacro disponible) y faltan 3 a 5 días: `juntoAlAviso` (autodidacta/[id]/page.tsx) es verdadero,
    // así que el plan de hoy va ADENTRO del aviso («Temas de hoy: …») y la tarjeta «Para hoy» no se repite.
    await expect(semana.getByText(/^Temas de hoy: /), 'con el pase y «Te faltan N días», el plan de hoy va dentro del aviso').toBeVisible()
    await expect(page.locator('[data-para-hoy]'), 'no hay tarjeta «Para hoy» separada').toHaveCount(0)
    await sinViolacionesGraves(page, 'la semana del final')
    const antesDelSimulacro = sim.generaciones.length
    await semana.getByRole('button', { name: AUTODIDACTA.semanaDelFinal.hacerElSimulacro(20) }).click()
    // La pantalla del simulacro (cronometrado) pide «Empezar»; «Elegí qué practicar» ya no tiene «Empezar» (C656: «Empezar con N preguntas»).
    await page.locator('button:not([disabled])').filter({ hasText: /^Empezar$/ }).click({ timeout: 30_000 })
    await expect(page.getByRole('radio').first()).toBeVisible({ timeout: 30_000 })
    expect(sim.generaciones.length, 'un solo pedido de preguntas para el simulacro').toBe(antesDelSimulacro + 1)
    expect(sim.generaciones.at(-1)).toMatchObject({ questionCount: 15, autodidactaTipo: 'simulacro' })
    await responderAlFinal(page, 15, () => true)
    await mensajeDeProgresoSinNota(page)
    await page.getByRole('link', { name: AUTODIDACTA.volverAMiPlan }).click()
    await expect(page.locator('[data-semana-del-final]')).toBeVisible({ timeout: 30_000 })

    // ── 9 · BK3: el día después del examen, «¿Cómo te fue?» ─────────────────
    await sql`UPDATE teacher_programs SET fecha_examen = ${HOY_AR}::date - 1 WHERE id = ${materiaId} AND user_id = ${AGUS_ID} AND personal = TRUE`
    await page.goto(`/autodidacta/${materiaId}`)
    const comoTeFue = page.locator('[data-como-te-fue]')
    await expect(comoTeFue.getByRole('heading', { name: AUTODIDACTA.comoTeFue.titulo })).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('[data-semana-del-final]'), 'pasado el examen ya no hay semana del final').toHaveCount(0)
    // BS2: con el examen vencido no hay cartel del pase que ofrezca nada («gratis» / «Sacar el pase») hasta contestar «¿Cómo te fue?».
    await expect(page.locator('[data-pase="gratis"]'), 'sin cartel de venta con el examen vencido').toHaveCount(0)
    for (const boton of [AUTODIDACTA.comoTeFue.aprobe, AUTODIDACTA.comoTeFue.noAprobe, AUTODIDACTA.comoTeFue.todaviaNoRendi]) {
      await expect(comoTeFue.getByRole('button', { name: boton, exact: true })).toBeVisible()
    }
    await comoTeFue.getByRole('button', { name: AUTODIDACTA.comoTeFue.aprobe, exact: true }).click()
    await page.waitForURL(/\/autodidacta\?aprobada=1/, { timeout: 30_000 })
    await expect(page.getByText(AUTODIDACTA.comoTeFue.felicitacion)).toBeVisible({ timeout: 30_000 })
    await expect(page.getByRole('heading', { name: AUTODIDACTA.archivadas.titulo })).toBeVisible()

    // ── La guarda: ninguna ruta de IA se salió de lo simulado ───────────────
    expect(sim.sinSimular, 'rutas de IA llamadas SIN simular (habrían gastado)').toEqual([])
    medidas.segundosTotales = Math.round((Date.now() - t0) / 100) / 10
    medidas.llamadasGenerateQuiz = sim.generaciones.length
    console.log(`[BI6] ${JSON.stringify(medidas)}`)
  } finally {
    await contexto.close().catch(() => {})
    await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${AGUS_ID}`.catch(() => {})
    await sql`DELETE FROM autodidacta_usos WHERE user_id = ${AGUS_ID}`.catch(() => {})
    await sql`DELETE FROM teacher_programs WHERE user_id = ${AGUS_ID}`.catch(() => {})
    await sql`DELETE FROM users WHERE id = ${AGUS_ID}`.catch(() => {})
  }
})
