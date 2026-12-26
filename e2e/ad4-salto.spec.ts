import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { entrarConId, sqlDeStaging, desplegarPrimerosPasos, esperarAltaCompleta } from './ayudas'
import { CREAR_GRUPO, DIAGNOSTICO, DIAGNOSTICO_TERMINADO, REPARTO, vocabularioDe } from '../lib/textos'
import { carpetaDeCapturas } from './capturas'

/**
 * Tanda AD · AD4 — Una docente nueva recorre los cuatro pasos SOLA, sin terminal:
 *
 *   crear grupo → armar diagnóstico → aprobar y mandar → 8 alumnos lo rinden
 *   → ver el reporte → nivelar (destildando a 1) → deshacer → nivelar de nuevo
 *   → mandar la práctica por nivel → «Esta semana».
 *
 * Necesita una docente CURSO recién creada en staging (nunca una real):
 *   npx tsx scripts/seed-staging-docente-nuevo.ts --env=staging
 *   $env:AD4_ID="aa4-docente-…"; npx playwright test e2e/ad4-salto.spec.ts --project=escritorio
 * Sin AD4_ID, se salta. Cada corrida necesita una docente NUEVA.
 *
 * IA REAL (Gemini), a propósito: el diagnóstico y las prácticas se generan en el
 * servidor, y simularlos en el navegador rompería los pasos siguientes (los
 * alumnos rinden lo que quedó guardado). Cuesta unos USD 0,005 por corrida:
 * 1 diagnóstico integral + 2 prácticas + 1 práctica. La materia, en cambio,
 * va por la API con unidades fijas (sin IA).
 *
 * Los 8 alumnos son invitados que entran por el link, cada uno en su contexto.
 * Cada uno responde eligiendo la opción CORRECTA o una incorrecta según el tema
 * (la respuesta correcta se lee de la API del alumno), así los resultados son
 * los mismos en cada corrida aunque la IA cambie las preguntas.
 *
 * Capturas en docs/capturas/ad4-recorrido/ y notas.json con los clics y el
 * tiempo de cada paso. Serial, sin reintentos: corta al primer error.
 */
const ID = process.env.AD4_ID ?? ''
const DIR = process.env.AD4_DIR ?? carpetaDeCapturas('ad4-recorrido')

test.describe.configure({ mode: 'serial', retries: 0 })
test.skip(!ID, 'Falta AD4_ID (una docente CURSO recién creada en staging)')
test.use({ viewport: { width: 1280, height: 800 } })

// ── Los datos del recorrido ────────────────────────────────────────────────
const UNIDADES = [
  {
    id: 'u1',
    name: 'Unidad 1: Números racionales',
    topics: [
      { id: 'u1t1', name: 'Fracciones' },
      { id: 'u1t2', name: 'Decimales' },
      { id: 'u1t3', name: 'Porcentaje' },
    ],
  },
  {
    id: 'u2',
    name: 'Unidad 2: Ecuaciones',
    topics: [
      { id: 'u2t1', name: 'Ecuaciones lineales' },
      { id: 'u2t2', name: 'Inecuaciones' },
      { id: 'u2t3', name: 'Sistemas de ecuaciones' },
    ],
  },
]
const NOMBRE_DEL_GRUPO = 'Matemática 3.º A'

/**
 * Qué temas falla cada alumno a propósito. «Sin practicar»: Ana y Bruno, que
 * aciertan todo. Hugo falla un solo tema por unidad.
 */
const ALUMNOS: { nombre: string; falla: string[] }[] = [
  { nombre: 'Ana Prueba AD4', falla: [] },
  { nombre: 'Bruno Prueba AD4', falla: [] },
  { nombre: 'Carla Prueba AD4', falla: ['u1t1', 'u1t2', 'u1t3'] },
  { nombre: 'Diego Prueba AD4', falla: ['u1t1', 'u1t2', 'u1t3'] },
  { nombre: 'Eva Prueba AD4', falla: ['u2t1', 'u2t2', 'u2t3'] },
  { nombre: 'Facundo Prueba AD4', falla: ['u1t1', 'u1t2', 'u1t3', 'u2t1', 'u2t2', 'u2t3'] },
  { nombre: 'Gisela Prueba AD4', falla: ['u1t1', 'u1t2', 'u1t3', 'u2t1', 'u2t2', 'u2t3'] },
  { nombre: 'Hugo Prueba AD4', falla: ['u1t1', 'u2t1'] },
]

// ── Qué se anota ───────────────────────────────────────────────────────────
interface Paso {
  paso: string
  clics: number
  segundos: number
  nota?: string
}
const pasos: Paso[] = []
const notas: Record<string, unknown> = { terminal: 'No hizo falta durante el recorrido.' }
let clics = 0
let numero = 0

/** Un clic de la docente: cuenta para el paso en curso. */
async function clic(loc: Locator) {
  clics++
  await loc.click()
}

/** Corre un paso y anota sus clics, cuánto tardó y lo que el paso quiera decir. */
async function paso<T>(nombre: string, cuerpo: () => Promise<T>, nota?: () => string | undefined): Promise<T> {
  clics = 0
  const inicio = Date.now()
  const resultado = await cuerpo()
  pasos.push({ paso: nombre, clics, segundos: Math.round((Date.now() - inicio) / 100) / 10, nota: nota?.() })
  return resultado
}

/** Una captura a 1280 px y, si es un paso clave, otra a 390 px. */
async function capturar(page: Page, nombre: string, celular = false, enfocar?: Locator) {
  numero++
  const base = `${DIR}/${String(numero).padStart(2, '0')}-${nombre}`
  const alaVista = async () => {
    if (enfocar) await enfocar.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await page.waitForTimeout(250) // pausa de captura: que asiente el scroll antes de la foto
  }
  await alaVista()
  await page.screenshot({ path: `${base}-1280.png` })
  if (celular) {
    const antes = page.viewportSize() ?? { width: 1280, height: 800 }
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(300) // pausa de captura: el reacomodo al ancho de celular
    await alaVista()
    await page.screenshot({ path: `${base}-390.png` })
    await page.setViewportSize(antes)
  }
}

// ── El alumno ──────────────────────────────────────────────────────────────
const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

interface PreguntaDeApi {
  id?: string
  type: string
  topic?: string
  topicName?: string
  options?: string[]
  correctAnswer?: unknown
  fraccion?: { numerador: number; denominador: number }
}

/** El id del tema (u1t1…) al que pertenece una pregunta, o null si no se puede saber. */
function temaDe(pregunta: PreguntaDeApi): string | null {
  const todos = UNIDADES.flatMap((u) => u.topics)
  for (const clave of [pregunta.topic, pregunta.topicName]) {
    if (!clave) continue
    const porId = todos.find((t) => t.id === clave)
    if (porId) return porId.id
    const porNombre = todos.find((t) => sinTildes(t.name) === sinTildes(clave))
    if (porNombre) return porNombre.id
  }
  return null
}

/** Responde la pregunta que está en pantalla, bien o mal a propósito. Devuelve false si el tipo no se controla. */
async function responder(page: Page, q: PreguntaDeApi, acertar: boolean): Promise<boolean> {
  if (q.type === 'multiple_choice') {
    const correcta = Number(q.correctAnswer)
    const total = q.options?.length ?? 4
    await page.getByRole('radio').nth(acertar ? correcta : (correcta + 1) % total).click()
    return true
  }
  if (q.type === 'true_false') {
    const verdad = Boolean(q.correctAnswer) === acertar
    await page.getByRole('radio', { name: verdad ? /Verdadero/ : /Falso/ }).click()
    return true
  }
  if (q.type === 'numeric') {
    const campo = page.locator('input[inputmode="decimal"], input[inputmode="text"]').first()
    const correcta = q.fraccion ? `${q.fraccion.numerador}/${q.fraccion.denominador}` : String(q.correctAnswer).replace('.', ',')
    await campo.fill(acertar ? correcta : String(Number(q.correctAnswer) + 17).replace('.', ','))
    return true
  }
  // Otro tipo: se contesta lo que haya, sin saber si está bien.
  const radios = page.getByRole('radio')
  if (await radios.first().isVisible().catch(() => false)) await radios.first().click()
  else await page.locator('input[inputmode="decimal"], input[inputmode="text"], textarea').first().fill('1')
  return false
}

interface Alumno {
  nombre: string
  contexto: BrowserContext
  pagina: Page
}

/** El alumno entra por el link con su nombre y queda en /aulas. Devuelve cuántos clics hizo. */
async function entraPorElLink(browser: Browser, codigo: string, nombre: string): Promise<{ alumno: Alumno; clics: number }> {
  const contexto = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const pagina = await contexto.newPage()
  await pagina.goto(`/aula/${codigo}`)
  const campo = pagina.getByRole('textbox', { name: /Cómo te llamás|Nombre/ }).first()
  await campo.waitFor({ state: 'visible', timeout: 30_000 })
  await campo.fill(nombre)
  await pagina.getByRole('button', { name: /Entrar/ }).first().click()
  await pagina.waitForURL(/\/aulas/, { timeout: 30_000 })
  return { alumno: { nombre, contexto, pagina }, clics: 1 }
}

/** Lo que el alumno ve en su lista, leído de la API de su propia sesión. */
async function tareasDelAlumno(a: Alumno): Promise<{ id: number; title: string; tipo: string; state: string }[]> {
  const r = (await (await a.pagina.request.get('/api/student/classrooms')).json()) as {
    classrooms: { assignments: { id: number; title: string; tipo: string; state: string }[] }[]
  }
  return r.classrooms.flatMap((c) => c.assignments)
}

/** El alumno rinde el diagnóstico de punta a punta con la IA real (ya generado) y espera que se guarde. */
async function rinde(a: Alumno, falla: string[]): Promise<{ clics: number; preguntas: number; noControladas: number; sinTema: number }> {
  const { pagina } = a
  let c = 0
  await pagina.goto('/aulas')
  const tareas = await tareasDelAlumno(a)
  const diagnostico = tareas.find((t) => t.tipo === 'diagnostico')
  expect(diagnostico, `${a.nombre} no ve el diagnóstico`).toBeTruthy()
  const api = (await (await pagina.request.get(`/api/student/assignments/${diagnostico!.id}`)).json()) as { assignment: { questions: PreguntaDeApi[] } }
  // AL0: la API del alumno ya no trae la respuesta correcta (ni la fracción esperada).
  // Para acertar o errar a propósito se lee de la base de staging, no del navegador.
  const sql = await sqlDeStaging()
  const guardadas = (await sql`
    SELECT q.questions FROM classroom_assignments a
    JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id WHERE a.id = ${diagnostico!.id}
  `) as { questions: PreguntaDeApi[] }[]
  const completas = new Map((guardadas[0]?.questions ?? []).map((q) => [q.id, q]))
  const preguntas = api.assignment.questions.map((q) => ({
    ...q,
    correctAnswer: completas.get(q.id ?? '')?.correctAnswer,
    fraccion: completas.get(q.id ?? '')?.fraccion ?? q.fraccion,
  }))
  expect(preguntas.length).toBeGreaterThan(0)

  const tarjeta = pagina.getByRole('listitem').filter({ hasText: DIAGNOSTICO.titulo }).first()
  await tarjeta.getByRole('button', { name: 'Empezar el diagnóstico' }).click()
  c++
  await pagina.getByRole('button', { name: DIAGNOSTICO.alumno.empezar, exact: true }).click()
  c++

  let noControladas = 0
  let sinTema = 0
  for (const [i, pregunta] of preguntas.entries()) {
    await expect(pagina.getByText(new RegExp(`^${i + 1}/${preguntas.length}$`))).toBeVisible({ timeout: 30_000 })
    const tema = temaDe(pregunta)
    if (!tema) sinTema++
    const acertar = !tema || !falla.includes(tema)
    if (!(await responder(pagina, pregunta, acertar))) noControladas++
    const ultima = i === preguntas.length - 1
    const guardado = ultima ? pagina.waitForResponse((r) => r.url().includes('/api/quiz/save-result'), { timeout: 60_000 }) : null
    await pagina.getByRole('button', { name: ultima ? DIAGNOSTICO.alumno.terminar : DIAGNOSTICO.alumno.siguiente, exact: true }).click()
    c += 2
    if (guardado) expect((await guardado).ok(), `${a.nombre}: no se guardó el resultado`).toBe(true)
  }
  // Al terminar: «Listo, gracias» y nada de nota (ni «/10» ni porcentajes).
  await expect(pagina.getByRole('heading', { name: DIAGNOSTICO_TERMINADO.titulo })).toBeVisible({ timeout: 30_000 })
  await expect(pagina.getByText(DIAGNOSTICO_TERMINADO.detalle)).toBeVisible()
  // El texto de la pantalla final, desde su título hasta su contenedor (no depende de cuántos <main> haya).
  const contenedor = pagina.getByRole('heading', { name: DIAGNOSTICO_TERMINADO.titulo }).locator('xpath=ancestor::*[self::section or self::main][1]')
  const textoFinal = (await contenedor.innerText()).replace(/\s+/g, ' ')
  expect(textoFinal).toContain(DIAGNOSTICO_TERMINADO.volver)
  // Una página, un solo <main> (un <main> dentro de otro rompe la navegación por regiones).
  await expect(pagina.locator('main')).toHaveCount(1)
  expect(textoFinal, `${a.nombre}: la pantalla final muestra una nota`).not.toMatch(/\/\s*10|%/)
  if (a.nombre.startsWith('Ana')) await pagina.screenshot({ path: `${DIR}/${String(++numero).padStart(2, '0')}-alumno-listo-gracias-390.png` })
  await pagina.getByRole('button', { name: DIAGNOSTICO_TERMINADO.volver }).click()
  c++
  await pagina.waitForURL(/\/aulas/, { timeout: 30_000 }).catch(() => undefined)
  return { clics: c, preguntas: preguntas.length, noControladas, sinTema }
}

// ── El recorrido ───────────────────────────────────────────────────────────
test('AD4 · una docente nueva: diagnóstico, reporte, nivelar y mandar la práctica, sola', async ({ page, browser }) => {
  test.setTimeout(1_800_000)
  mkdirSync(DIR, { recursive: true })
  for (const archivo of readdirSync(DIR)) if (/\.(png|json)$/.test(archivo)) rmSync(`${DIR}/${archivo}`)
  const alumnos: Alumno[] = []

  // ── 1 · Entra como docente de CURSO ─────────────────────────────────────
  await paso('1 · Entra por «Doy clases en un curso»', async () => {
    await page.goto('/')
    await clic(page.locator('[data-camino="curso"]').locator('..').getByRole('link'))
    await page.waitForURL(/\/sign-in\?.*modalidad=curso/)
    await page.waitForTimeout(500) // sin señal: la pantalla de ingreso guarda la modalidad en localStorage, sin ningún cambio visible
    await page.evaluate(() => localStorage.setItem('maestria-rol-elegido', 'docente'))
    await entrarConId(page, ID)
    await page.goto('/teacher')
    await page.waitForURL(/\/teacher/)
    await desplegarPrimerosPasos(page) // AS: «Tus primeros pasos» llega plegado
    await esperarAltaCompleta(page)
    await expect(page.locator('[data-arranque]').first()).toBeVisible({ timeout: 60_000 })
    const plan = (await (await page.request.get('/api/teacher/plan')).json()) as { plan: { modalidad?: string | null } }
    expect(plan.plan.modalidad).toBe('curso')
    notas.modalidad = plan.plan.modalidad
    await capturar(page, 'docente-curso-entra', true)
  })

  // La materia, por la API y sin IA (unidades fijas).
  const materia = await page.request.post('/api/teacher/programs', {
    data: {
      subjectName: 'Matemática',
      units: UNIDADES,
      pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '3er Año', complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Clases con ejemplos y práctica guiada.' },
      nivel: 'Secundario',
      grado: '3er Año',
      createdFrom: 'manual',
    },
  })
  expect(materia.ok(), await materia.text()).toBe(true)

  // ── 2 · Crea el grupo ───────────────────────────────────────────────────
  let codigo = ''
  let urlDelGrupo = ''
  await paso(
    '2 · Crea el grupo',
    async () => {
      await page.goto('/teacher?vista=grupos')
      await clic(page.getByRole('button', { name: vocabularioDe('curso')(CREAR_GRUPO.boton) }).first())
      const d = page.getByRole('dialog', { name: vocabularioDe('curso')(CREAR_GRUPO.titulo) })
      await expect(d).toBeVisible({ timeout: 30_000 })
      // La materia es un botón por materia: sin tocarlo, el diálogo pide «Elegí la materia del grupo».
      // Con una sola materia ya puede venir elegida: se toca sólo si no lo está (y el clic cuenta sólo si se tocó).
      const elegida = d.getByRole('button', { name: /^Matemática/ }).first()
      await expect(elegida).toBeVisible()
      if ((await elegida.getAttribute('aria-pressed')) !== 'true') await clic(elegida)
      await expect(elegida).toHaveAttribute('aria-pressed', 'true')
      await d.getByRole('textbox', { name: vocabularioDe('curso')(CREAR_GRUPO.nombre) }).fill(NOMBRE_DEL_GRUPO)
      await capturar(page, 'crear-grupo', true)
      await clic(d.getByRole('button', { name: vocabularioDe('curso')(CREAR_GRUPO.crear), exact: true }))
      await page.waitForURL(/\/teacher\/grupos\/\d+/, { timeout: 60_000 })
      urlDelGrupo = page.url().split('?')[0]
      await expect(page.getByRole('heading', { name: NOMBRE_DEL_GRUPO, level: 1 })).toBeVisible({ timeout: 30_000 })
      codigo = (await page.locator('code').first().innerText()).split('/aula/')[1]?.split(/[?#/\s]/)[0] ?? ''
      expect(codigo).toMatch(/^[A-Z0-9]{4,}$/)
      await capturar(page, 'grupo-creado-con-su-link', true)
    },
    () => `código ${codigo}`,
  )

  // ── 3 · Arma el diagnóstico (integral, IA real) ─────────────────────────
  await paso('3 · Arma el diagnóstico integral', async () => {
    const armar = page.getByRole('button', { name: /^Armar diagnóstico/ }).first()
    await expect(armar).toBeVisible({ timeout: 60_000 })
    await clic(armar)
    const d = page.getByRole('dialog', { name: DIAGNOSTICO.dialogo.titulo })
    await expect(d).toBeVisible({ timeout: 30_000 })
    await clic(d.getByRole('radio', { name: /Integral/ }))
    await capturar(page, 'armar-diagnostico-integral', true)
    await clic(d.getByRole('button', { name: DIAGNOSTICO.dialogo.generar, exact: true }))
    // La IA real: un cuestionario, unos segundos.
    await expect(d.getByText(/^Listo\. Quedaron armados/)).toBeVisible({ timeout: 240_000 })
    notas.textoAlTerminarDeArmar = (await d.getByText(/^Listo\. Quedaron armados/).innerText()).trim()
    await capturar(page, 'diagnostico-armado-sin-aprobar', true)
  })

  // ── 4 · «Revisá y aprobá» y manda ───────────────────────────────────────
  await paso('4 · Revisa, aprueba y manda el diagnóstico', async () => {
    const d = page.getByRole('dialog', { name: DIAGNOSTICO.dialogo.titulo })
    await clic(d.getByRole('button', { name: /^Revisá y aprobá/ }))
    const revision = page.getByRole('dialog', { name: DIAGNOSTICO.aprobar.titulo })
    await expect(revision).toBeVisible({ timeout: 60_000 })
    await capturar(page, 'revisa-y-aproba-el-diagnostico', true)
    await clic(revision.getByRole('button', { name: /Aprobar y mandar/ }))
    await clic(revision.getByRole('button', { name: /^(Aprobar las \d+ y mandar|Aprobar y mandar igual)$/ }))
    await expect(revision).toBeHidden({ timeout: 60_000 })
    await expect(d.getByText(DIAGNOSTICO.aprobar.mandado)).toBeVisible({ timeout: 30_000 })
    // «Cerrar» del pie (data-slot=button): el diálogo tiene además la X, que también se llama «Cerrar».
    await clic(d.locator('[data-slot="button"]').filter({ hasText: new RegExp(`^${DIAGNOSTICO.dialogo.cerrar}$`) }))
    await expect(d).toBeHidden()
  })

  // ── 5 · Los 8 alumnos lo rinden ─────────────────────────────────────────
  let clicsDeAlumnos = 0
  let preguntasPorAlumno = 0
  let noControladas = 0
  let sinTema = 0
  await paso(
    '5 · Los 8 alumnos entran por el link y rinden el diagnóstico',
    async () => {
      for (const [i, datos] of ALUMNOS.entries()) {
        const { alumno, clics: entrada } = await entraPorElLink(browser, codigo, datos.nombre)
        alumnos.push(alumno)
        if (i === 0) await alumno.pagina.screenshot({ path: `${DIR}/${String(++numero).padStart(2, '0')}-alumno-ve-el-diagnostico-390.png` })
        const r = await rinde(alumno, datos.falla)
        clicsDeAlumnos += entrada + r.clics
        preguntasPorAlumno = r.preguntas
        noControladas += r.noControladas
        sinTema += r.sinTema
      }
      notas.preguntasDelDiagnostico = preguntasPorAlumno
      notas.preguntasDeTipoNoControlado = noControladas
      notas.preguntasSinTemaIdentificado = sinTema
    },
    () => `${(clicsDeAlumnos / ALUMNOS.length).toFixed(1)} clics por alumno (${preguntasPorAlumno} preguntas)`,
  )
  // Ninguna pregunta debería escaparse del control: si se escapa, los resultados no son los pensados.
  expect(sinTema, 'preguntas cuyo tema no se pudo identificar').toBe(0)
  expect(noControladas, 'preguntas de un tipo que el spec no sabe responder a propósito').toBe(0)

  // ── 6 · El reporte por alumno ───────────────────────────────────────────
  await paso('6 · Ve el reporte del diagnóstico, alumno por alumno', async () => {
    await page.goto(`${urlDelGrupo}?pestaña=diagnosticos`)
    await expect(page.getByText(`${ALUMNOS.length} de ${ALUMNOS.length} lo rindieron`)).toBeVisible({ timeout: 60_000 })
    notas.reporte = (await page.getByText(/ de \d+ lo rindieron$/).first().innerText()).trim()
    // La primera alumna que falló: su detalle por tema.
    const carla = page.locator('details').filter({ hasText: 'Carla Prueba AD4' }).first()
    await clic(carla.locator('summary'))
    await capturar(page, 'reporte-por-alumno', true, carla)
  })

  // ── 7 · Nivelar, destildando a Carla ────────────────────────────────────
  const panel = page.getByRole('region', { name: REPARTO.titulo })
  // Dos secciones: la propuesta (antes de armar y después de deshacer) y el reparto en pie (revisar, mandar y deshacer).
  const reparto = page.getByRole('region', { name: REPARTO.revisar.titulo })
  await paso(
    '7 · Nivelar: mira la propuesta, destilda a uno y arma las prácticas',
    async () => {
      // El nombre puede ser «…que le corresponde a cada uno» o «…por nivel»: se busca por lo que tienen en común.
      await clic(page.getByRole('button', { name: /^Mandar la práctica/ }).first())
      await expect(panel).toBeVisible({ timeout: 30_000 })
      await expect(panel.getByText(/prácticas? para \d+ alumnos?/)).toBeVisible({ timeout: 30_000 })
      notas.propuesta = (await panel.getByText(/prácticas? para \d+ alumnos?/).innerText()).trim()
      notas.sinPractica = (await panel.getByText(/^No necesitan práctica/).innerText()).trim()
      expect(notas.sinPractica).toContain('Ana Prueba AD4')
      expect(notas.sinPractica).toContain('Bruno Prueba AD4')
      await capturar(page, 'nivelar-propuesta', true, panel)
      await clic(panel.getByRole('checkbox', { name: /^Carla Prueba AD4 recibe la práctica/ }))
      await capturar(page, 'nivelar-carla-destildada', true, panel)
      const armar = panel.getByRole('button', { name: /^Armar (la|las \d+) práctica/ })
      await clic(armar)
      // La IA real: una práctica por unidad.
      await expect(reparto.getByRole('button', { name: /^Revisá y aprobá la práctica de/ }).first()).toBeVisible({ timeout: 300_000 })
      await expect(reparto.getByRole('button', { name: /^Revisá y aprobá la práctica de/ })).toHaveCount(2, { timeout: 60_000 })
      // El reparto en pie se ve solo, sin otro clic: cuántas faltan aprobar.
      notas.repartoEnPieSinAprobar = (await reparto.getByText(/en este reparto/).innerText()).trim()
      await capturar(page, 'practicas-armadas-sin-aprobar', true, reparto)
    },
    () => `propuesta: ${notas.propuesta}`,
  )

  // ── 8 · Aprueba y manda cada práctica ───────────────────────────────────
  await paso('8 · Revisa y aprueba cada práctica: se manda sólo a quien la necesita', async () => {
    for (let i = 0; i < 2; i++) {
      await clic(reparto.getByRole('button', { name: /^Revisá y aprobá la práctica de/ }).first())
      const revision = page.getByRole('dialog', { name: REPARTO.revisar.dialogoTitulo })
      await expect(revision).toBeVisible({ timeout: 60_000 })
      if (i === 0) await capturar(page, 'revisa-y-aproba-la-practica', true)
      await clic(revision.getByRole('button', { name: /Aprobar y mandar/ }))
      await clic(revision.getByRole('button', { name: /^(Aprobar las \d+ y mandar|Aprobar y mandar igual)$/ }))
      await expect(revision).toBeHidden({ timeout: 60_000 })
      await expect(reparto.getByText(/^Mandada a \d+ alumnos?/)).toHaveCount(i + 1, { timeout: 60_000 })
    }
    notas.repartoEnPieMandado = (await reparto.getByText(/mandadas\.$/).innerText()).trim()
    await capturar(page, 'practicas-mandadas', true, reparto)
    // Lo que ve cada alumno: sólo recibe la de su nivel.
    const quienTiene = async (nombre: string) =>
      (await tareasDelAlumno(alumnos.find((a) => a.nombre.startsWith(nombre))!)).filter((t) => t.title.startsWith('Práctica')).map((t) => t.title)
    const de = {
      Carla: await quienTiene('Carla'),
      Diego: await quienTiene('Diego'),
      Eva: await quienTiene('Eva'),
      Facundo: await quienTiene('Facundo'),
      Ana: await quienTiene('Ana'),
    }
    notas.practicasPorAlumnoDespuesDeNivelar = de
    expect(de.Carla, 'Carla estaba destildada').toHaveLength(0)
    expect(de.Ana, 'Ana salió bien en todo').toHaveLength(0)
    expect(de.Diego.some((t) => t.includes('Unidad 1'))).toBe(true)
    expect(de.Diego.some((t) => t.includes('Unidad 2'))).toBe(false)
    expect(de.Eva.some((t) => t.includes('Unidad 2'))).toBe(true)
    expect(de.Eva.some((t) => t.includes('Unidad 1'))).toBe(false)
    expect(de.Facundo).toHaveLength(2)
  })

  // ── 9 · Deshace ─────────────────────────────────────────────────────────
  await paso(
    '9 · Deshace el reparto',
    async () => {
      await clic(reparto.getByRole('button', { name: REPARTO.deshacer.boton }))
      await expect(reparto.getByText(REPARTO.deshacer.confirmar)).toBeVisible()
      await clic(reparto.getByRole('button', { name: REPARTO.deshacer.confirmarBoton }))
      // Vuelve a la propuesta: el botón de armar reaparece.
      await expect(panel.getByRole('button', { name: /^Armar (la|las \d+) práctica/ })).toBeVisible({ timeout: 60_000 })
      notas.mensajeAlDeshacer = (await page.getByText(/^Se retiraron \d+ prácticas?\./).innerText()).trim()
      for (const a of alumnos) {
        const practicas = (await tareasDelAlumno(a)).filter((t) => t.title.startsWith('Práctica'))
        expect(practicas, `${a.nombre} todavía ve una práctica después de deshacer`).toHaveLength(0)
      }
      await capturar(page, 'reparto-deshecho', true, panel)
    },
    () => 'a ningún alumno le queda una práctica',
  )

  // ── 10 · Vuelve a nivelar, ahora sólo la Unidad 1 ───────────────────────
  await paso('10 · Nivela de nuevo (sólo la Unidad 1) y la manda', async () => {
    for (const nombre of ['Eva', 'Facundo', 'Gisela', 'Hugo']) {
      await clic(panel.getByRole('checkbox', { name: new RegExp(`^${nombre} Prueba AD4 recibe la práctica`) }).first())
    }
    await expect(panel.getByText(/^1 práctica para \d+ alumnos?/)).toBeVisible()
    // B1: destildar a TODOS (los dos de la única práctica que queda) no esconde las casillas: se puede volver a tildar.
    const casilla = (nombre: string) => panel.getByRole('checkbox', { name: new RegExp(`^${nombre} Prueba AD4 recibe la práctica`) }).first()
    await clic(casilla('Carla'))
    await clic(casilla('Diego'))
    expect(await panel.getByRole('checkbox').count(), 'las casillas siguen a la vista con todos destildados').toBeGreaterThan(0)
    await expect(panel.getByText(REPARTO.vista.ninguna)).toBeVisible()
    await expect(panel.getByRole('button', { name: /^Armar la práctica$/ })).toBeDisabled()
    await capturar(page, 'nivelar-todos-destildados', true, panel)
    await clic(casilla('Carla'))
    await clic(casilla('Diego'))
    await expect(panel.getByText(/^1 práctica para \d+ alumnos?/)).toBeVisible()
    await expect(panel.getByRole('button', { name: /^Armar la práctica$/ })).toBeEnabled()
    await capturar(page, 'nivelar-de-nuevo-sin-la-unidad-2', true, panel)
    await clic(panel.getByRole('button', { name: /^Armar la práctica$/ }))
    await expect(reparto.getByRole('button', { name: /^Revisá y aprobá la práctica de/ })).toHaveCount(1, { timeout: 300_000 })
    await clic(reparto.getByRole('button', { name: /^Revisá y aprobá la práctica de/ }))
    const revision = page.getByRole('dialog', { name: REPARTO.revisar.dialogoTitulo })
    await expect(revision).toBeVisible({ timeout: 60_000 })
    await clic(revision.getByRole('button', { name: /Aprobar y mandar/ }))
    await clic(revision.getByRole('button', { name: /^(Aprobar las \d+ y mandar|Aprobar y mandar igual)$/ }))
    await expect(revision).toBeHidden({ timeout: 60_000 })
    await expect(reparto.getByText(/^Mandada a 2 alumnos/)).toBeVisible({ timeout: 60_000 })
    await capturar(page, 'segunda-practica-mandada', true, reparto)
    const tiene = async (nombre: string) =>
      (await tareasDelAlumno(alumnos.find((a) => a.nombre.startsWith(nombre))!)).filter((t) => t.title.startsWith('Práctica'))
    expect((await tiene('Carla')).length, 'Carla').toBe(1)
    expect((await tiene('Diego')).length, 'Diego').toBe(1)
    for (const nombre of ['Eva', 'Facundo', 'Gisela', 'Hugo', 'Ana', 'Bruno']) {
      expect((await tiene(nombre)).length, nombre).toBe(0)
    }
  })

  // ── 11 · «Esta semana» ──────────────────────────────────────────────────
  await paso(
    '11 · Ve «Esta semana»',
    async () => {
      await page.goto('/teacher')
      const semana = page.locator('[data-esta-semana]')
      await expect(semana).toBeVisible({ timeout: 60_000 })
      notas.estaSemana = (await semana.locator('[data-frase]').innerText()).trim()
      await capturar(page, 'esta-semana', true, semana)
    },
    () => String(notas.estaSemana),
  )

  for (const a of alumnos) await a.contexto.close()
  notas.pasos = pasos
  notas.clicsTotalesDeLaDocente = pasos.reduce((suma, p) => suma + (p.paso.startsWith('5') ? 0 : p.clics), 0)
  writeFileSync(`${DIR}/notas.json`, JSON.stringify(notas, null, 1))
  console.log(JSON.stringify(notas, null, 1))
})
