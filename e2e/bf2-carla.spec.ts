import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { elegirYGenerar, guardarYSeguir, responderUna, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, entrarDocente, idDelInvitado, sinPrimeraVez, simularGeneracionConStream } from './ar1-ayudas'
import { leerCookieDeOrigen } from '../lib/origen'
import { PRIMEROS_PASOS } from '../lib/textos'
import { datosDeRegistroDeLaCookie } from '../lib/hitos'
import { carpetaDeCapturas } from './capturas'

/**
 * BF2 · El primer día de Carla, de punta a punta, en el celular (390 × 844).
 *
 * Carla es profe de Lengua de secundario y llega desde un anuncio de Instagram:
 *
 *   1. /profes?utm_source=instagram&utm_medium=paid&utm_campaign=prueba1&utm_content=a1-falta-story916
 *      deja la cookie `maestria_origen` con los 4 campos de UTM
 *   2. se registra (LÍMITE: ver abajo)
 *   3. «Tus primeros pasos»
 *   4. sube el programa de Lengua en PDF (qa-fixtures/bf2/programa-lengua.pdf): la IA lo lee
 *   5. agrega 2 alumnos
 *   6. genera una tarea de 5 preguntas (Haiku + verificador) y la manda
 *   7. un alumno invitado entra con el código del grupo, la hace y pide UNA pista
 *   8. Carla lo ve en vivo y en «Hoy»
 *
 * Por paso mide los clics, el tiempo y cada lugar donde una persona dudaría (botón que no se ve sin
 * scroll, espera sin aviso, texto): docs/capturas/bf2/pasos.json, más una captura por paso y el video.
 * Al final lee `hitos_docente` y `ai_usage_log` (el gasto) de esa docente y la borra con todo lo que creó.
 *
 * IA: sin variables, TODO simulado (lectura del programa, generación, pista): USD 0, sirve para el CI de
 * staging. Con `BF2_IA_REAL=1` van reales la lectura del PDF, la generación (Haiku + verificador) y la pista.
 *
 *   npx playwright test e2e/bf2-carla.spec.ts --project=escritorio
 *   BF2_IA_REAL=1 npx playwright test e2e/bf2-carla.spec.ts --project=escritorio      (gasta unos centavos)
 *
 * LÍMITE CONOCIDO (el mismo de aw4-hitos): `/sign-in/dev` sólo entra a usuarios que YA existen y `registro` se
 * marca únicamente cuando el alta crea la fila (callback signIn de auth.ts, `xmax = 0`). El spec crea la docente
 * con `crearDocente` y escribe el hito `registro` con los datos de la cookie capturada en el paso 1 (lo mismo
 * que haría `marcarRegistro`). El camino real del alta con Google es [NO PROBADO] acá.
 */
const VIEWPORT = { width: 390, height: 844 }
const IA_REAL = process.env.BF2_IA_REAL === '1' || process.env.BP_IA_REAL === '1'
// BU4: `BU4_ANGULO=a1|a2|a3` repite el recorrido entrando por la variante de ese ángulo (capturas en docs/capturas/bu4/<ángulo>).
const ANGULO = process.env.BU4_ANGULO && /^a[1-3]$/.test(process.env.BU4_ANGULO) ? process.env.BU4_ANGULO : null
const UTM_CONTENT = ANGULO ? `${ANGULO}-bu4` : 'a1-falta-story916'
const DIR = ANGULO ? carpetaDeCapturas(`bu4/${ANGULO}`) : carpetaDeCapturas('bf2')
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-bf2-carla-${SUFIJO}`
const MATERIA = `E2E BF2 Lengua 2.º año ${SUFIJO}`
const ALUMNOS = [`Alumno Uno Prueba BF2 ${SUFIJO}`, `Alumna Dos Prueba BF2 ${SUFIJO}`]
const CANTIDAD = 5
const PDF = 'qa-fixtures/bf2/programa-lengua.pdf'
const URL_DEL_ANUNCIO = `/profes?utm_source=instagram&utm_medium=paid&utm_campaign=prueba1&utm_content=${UTM_CONTENT}`
const COOKIE_ESPERADA = new RegExp(`^meta\\|\\|\\d{4}-\\d{2}-\\d{2}\\|instagram\\|paid\\|prueba1\\|${UTM_CONTENT}$`)

test.use({ viewport: VIEWPORT, video: { mode: 'on', size: VIEWPORT } })
test.describe.configure({ mode: 'serial' })

// ── La medición por paso ────────────────────────────────────────────────────
interface Paso {
  numero: number
  nombre: string
  clics: number
  segundos: number
  dudas: string[]
  captura: string
  notas: string[]
}
const pasos: Paso[] = []
let actual: Paso | null = null
let inicio = 0
const dudasSueltas: string[] = []

function abrirPaso(numero: number, nombre: string) {
  actual = { numero, nombre, clics: 0, segundos: 0, dudas: [], captura: '', notas: [] }
  inicio = Date.now()
}
async function cerrarPaso(page: Page, archivo: string) {
  const p = actual!
  p.segundos = Math.round((Date.now() - inicio) / 100) / 10
  p.captura = `${archivo}.png`
  await page.screenshot({ path: `${DIR}/${archivo}.png` })
  pasos.push(p)
  actual = null
}
const duda = (texto: string) => (actual ? actual.dudas.push(texto) : dudasSueltas.push(texto))
const nota = (texto: string) => actual?.notas.push(texto)

/** Un clic de la persona: cuenta, y avisa si el botón no se veía sin scroll. */
async function clic(objetivo: Locator, nombre: string, opciones: { sinScroll?: boolean } = {}) {
  const caja = await objetivo.boundingBox().catch(() => null)
  if (opciones.sinScroll !== false && caja && caja.y + caja.height > VIEWPORT.height) duda(`«${nombre}» no se ve sin scroll (está a ${Math.round(caja.y)} px del tope; la pantalla mide ${VIEWPORT.height}).`)
  else if (!caja && opciones.sinScroll !== false) duda(`«${nombre}» no estaba dibujado al hacer clic (hubo que esperar o desplazarse).`)
  if (actual) actual.clics++
  await objetivo.click()
}
/** Un campo que escribe: cuenta un toque. */
async function escribir(objetivo: Locator, texto: string) {
  if (actual) actual.clics++
  await objetivo.fill(texto)
}

const AVISOS_DE_ESPERA = /(Leyendo|Generando|Preparando|Cargando|Pensando|Revisando|Verificando|Armando|Ordenando|Guardando|un momento|segundos)/i

/**
 * Espera que aparezca `listo` midiendo cuánto tarda. Si pasan más de 3 s y nada en pantalla avisa que
 * algo está pasando (un texto de progreso o una barra), anota «espera sin aviso».
 */
async function esperarMidiendo(page: Page, listo: Locator, que: string, timeout: number) {
  const t0 = Date.now()
  let visto = ''
  const vigia = (async () => {
    while (Date.now() - t0 < timeout) {
      await page.waitForTimeout(1500)
      if (Date.now() - t0 < 3000) continue
      const texto = await page.locator('body').innerText().catch(() => '')
      const barra = await page.getByRole('progressbar').count().catch(() => 0)
      const aviso = texto.match(AVISOS_DE_ESPERA)?.[0]
      if (aviso || barra) visto = aviso ?? 'barra de progreso'
      else if (!visto) visto = '(nada)'
      if (visto) return
    }
  })()
  await expect(listo.first()).toBeVisible({ timeout })
  const seg = Math.round((Date.now() - t0) / 100) / 10
  await vigia.catch(() => {})
  nota(`${que}: ${seg} s`)
  if (seg > 3 && visto === '(nada)') duda(`Espera de ${seg} s en «${que}» sin ningún aviso en pantalla (ni texto de progreso ni barra).`)
  return seg
}

// ── La lectura del programa, la pista y los alumnos ─────────────────────────
/** La lectura del programa, simulada: las 4 unidades del PDF en el formato de progreso (ndjson) de la ruta. */
async function simularLecturaDelPrograma(page: Page) {
  await page.route('**/api/teacher/programs/extract', async (ruta) => {
    const unidades = [
      { id: 'u1', name: 'Unidad 1: La narración', topics: ['El cuento: estructura', 'El narrador', 'Los verbos del relato', 'Los conectores'] },
      { id: 'u2', name: 'Unidad 2: Los textos expositivos', topics: ['La exposición', 'El resumen y el cuadro sinóptico', 'Definiciones y ejemplos', 'Sinónimos y antónimos'] },
      { id: 'u3', name: 'Unidad 3: Gramática y ortografía', topics: ['Sujeto y predicado', 'Clases de palabras', 'La acentuación', 'La coma y el punto'] },
      { id: 'u4', name: 'Unidad 4: Literatura y poesía', topics: ['El texto lírico', 'Comparación y metáfora', 'La leyenda y el mito', 'Novela breve de aventuras'] },
    ].map((u, i) => ({ id: u.id, name: u.name, topics: u.topics.map((t, j) => ({ id: `t${i * 4 + j + 1}`, name: t })) }))
    const resultado = {
      sourceFileName: 'programa-lengua.pdf',
      sourceMimeType: 'application/pdf',
      sourceFileSizeBytes: 3330,
      units: unidades,
      extractionMethod: 'ai',
      extractionConfidence: 0.9,
      lowConfidence: false,
      summary: { unitCount: 4, topicCount: 16 },
      nivelSugerido: null,
    }
    await ruta.fulfill({
      status: 200,
      contentType: 'application/x-ndjson',
      body: [{ etapa: 'leyendo' }, { etapa: 'leido' }, { etapa: 'ordenando' }, { etapa: 'listo', resultado }].map((l) => `${JSON.stringify(l)}\n`).join(''),
    })
  })
}
async function simularPista(page: Page) {
  await page.route('**/api/quiz/pista', (ruta) => ruta.fulfill({ json: { pista: 'Fijate quién cuenta la historia y cómo habla de sí mismo o de los demás.' } }))
}

/** Un alumno anotado por Carla entra por el código del grupo, toca «Soy …» y abre la tarea. */
async function alumnoEntra(browser: Browser, codigo: string, nombre: string, ia: (p: Page) => Promise<void>) {
  const contexto = await browser.newContext({ viewport: VIEWPORT })
  await sinPrimeraVez(contexto)
  const pagina = await contexto.newPage()
  await ia(pagina)
  await pagina.goto(`/aula/${codigo}`)
  await pagina.getByRole('button', { name: new RegExp(`^Soy ${nombre}`) }).click()
  await pagina.waitForURL(/\/aulas/)
  return { contexto, pagina }
}

let hitosFinales: Record<string, unknown>[] = []
let gasto: Record<string, unknown>[] = []

test('BF2 · el primer día de Carla: del anuncio de Instagram a ver a su alumno en vivo y en «Hoy»', async ({ page, browser, context }) => {
  test.setTimeout(IA_REAL ? 900_000 : 420_000)
  mkdirSync(DIR, { recursive: true })
  const sql = await sqlDeStaging()
  const [tabla] = (await sql`SELECT to_regclass('hitos_docente') AS t`) as { t: string | null }[]
  test.skip(!tabla.t, 'Falta la migración 064 (hitos_docente) en staging')
  const [col] = (await sql`SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'hitos_docente' AND column_name = 'utm_content') AS ok`) as { ok: boolean }[]
  if (!col.ok) test.info().annotations.push({ type: 'sin 067', description: 'staging no tiene hitos_docente.utm_content: no se verifica el anuncio' })
  if (IA_REAL) test.info().annotations.push({ type: 'IA', description: 'real: lectura del PDF, Haiku + verificador, pista' })

  let contextoAlumno: BrowserContext | null = null
  const invitados: string[] = []
  let codigo = ''
  let grupoId = 0
  const t0 = Date.now()

  try {
    // ── 1 · Llega desde el anuncio de Instagram ─────────────────────────────
    abrirPaso(1, 'llega-desde-el-anuncio')
    await page.goto(URL_DEL_ANUNCIO)
    const cookie = (await context.cookies()).find((c) => c.name === 'maestria_origen')
    const valorDeLaCookie = decodeURIComponent(cookie?.value ?? '')
    expect(valorDeLaCookie, 'la cookie de origen con los 4 campos de UTM').toMatch(COOKIE_ESPERADA)
    expect(cookie?.httpOnly).toBe(true)
    const origen = leerCookieDeOrigen(cookie!.value)!
    expect(origen).toMatchObject({ origen: 'meta', utmSource: 'instagram', utmMedium: 'paid', utmCampaign: 'prueba1', utmContent: UTM_CONTENT })
    nota(`cookie maestria_origen = ${valorDeLaCookie}`)
    const h1 = page.getByRole('heading', { level: 1 })
    await expect(h1).toBeVisible()
    nota(`título: «${(await h1.innerText()).replace(/\s+/g, ' ')}»`)
    const empezar = page.getByRole('link', { name: /^Empezar gratis/ }).first()
    await expect(empezar).toBeVisible()
    const caja = await empezar.boundingBox()
    if (caja && caja.y + caja.height > VIEWPORT.height) duda(`El botón «${(await empezar.innerText()).trim()}» de /profes no se ve en la primera pantalla (está a ${Math.round(caja.y)} px del tope).`)
    await cerrarPaso(page, '01-profes-desde-instagram')

    // ── 2 · Se registra ─────────────────────────────────────────────────────
    abrirPaso(2, 'se-registra')
    await clic(empezar, 'Empezar gratis')
    await page.waitForURL(/\/sign-in/)
    const urlDeIngreso = new URL(page.url())
    expect(urlDeIngreso.searchParams.get('rol')).toBe('docente')
    nota(`URL de ingreso: ${urlDeIngreso.pathname}${urlDeIngreso.search}`)
    const textoDeIngreso = (await page.locator('main').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 220)
    nota(`pantalla de ingreso: «${textoDeIngreso}»`)
    await cerrarPaso(page, '02-ingreso')
    // LÍMITE (arriba): con Google serían «Continuar con Google» y elegir la cuenta (≥ 2 clics más). Acá, la docente
    // se crea con `crearDocente` y entra por /sign-in/dev; el hito `registro` se escribe con los datos de la cookie.
    await crearDocente(sql, { id: DOCENTE_ID, nombre: 'Docente Prueba BF2 Carla', modalidad: 'curso' })
    const datos = datosDeRegistroDeLaCookie(origen)
    if (col.ok) {
      await sql`
        INSERT INTO hitos_docente (user_id, hito, canal, ref, utm_source, utm_medium, utm_campaign, utm_content)
        VALUES (${DOCENTE_ID}, 'registro', ${datos.canal}, ${datos.ref}, ${datos.utmSource}, ${datos.utmMedium}, ${datos.utmCampaign}, ${datos.utmContent})
        ON CONFLICT DO NOTHING`
    } else {
      await sql`
        INSERT INTO hitos_docente (user_id, hito, canal, ref, utm_source, utm_medium, utm_campaign)
        VALUES (${DOCENTE_ID}, 'registro', ${datos.canal}, ${datos.ref}, ${datos.utmSource}, ${datos.utmMedium}, ${datos.utmCampaign})
        ON CONFLICT DO NOTHING`
    }
    if (!IA_REAL) {
      await simularGeneracionConStream(page)
      await simularLecturaDelPrograma(page)
    }
    await page.evaluate(() => localStorage.setItem('maestria-rol-elegido', 'docente'))
    await entrarDocente(page, DOCENTE_ID)
    // C495 · Todavía sin materia: un solo camino, sin los accesos.
    await expect(page.locator('[data-sin-materia]')).toBeVisible({ timeout: 60_000 })

    // ── 3 · «Tus primeros pasos» ────────────────────────────────────────────
    abrirPaso(3, 'primeros-pasos')
    // BF5: la docente nueva la ve DESPLEGADA sin tocar nada. Si llegara plegada es una regresión: se anota y se despliega.
    // Sólo se toca si está plegada (`aria-expanded="false"`): tocarla desplegada la plegaría.
    const conmutador = page.getByRole('button', { name: /Tus primeros pasos/ })
    await expect(conmutador).toBeVisible({ timeout: 20_000 })
    await expect(conmutador).toHaveAttribute('aria-expanded', /true|false/)
    if ((await conmutador.getAttribute('aria-expanded')) === 'false') {
      duda('«Tus primeros pasos» llega plegada (BF5 la quiere desplegada para la docente nueva): hay que tocarla para ver qué hacer primero.')
      await clic(conmutador, 'Tus primeros pasos')
    }
    const lista = page.locator('[data-arranque="lista"]')
    await expect(lista).toBeVisible({ timeout: 60_000 })
    await expect(lista.getByRole('progressbar', { name: PRIMEROS_PASOS.etiqueta })).toHaveAttribute('aria-valuetext', PRIMEROS_PASOS.progresoAria(0, 5))
    const textoDeLaLista = (await lista.innerText()).replace(/\s+/g, ' ')
    nota(`lista: «${textoDeLaLista.slice(0, 300)}»`)
    await cerrarPaso(page, '03-primeros-pasos')

    // ── 4 · Sube el programa de Lengua (PDF) ────────────────────────────────
    abrirPaso(4, 'sube-el-programa-pdf')
    await clic(lista.getByRole('button', { name: /^Mostrame dónde: Creá tu materia con su temario/ }), 'Mostrame dónde: Creá tu materia con su temario')
    await page.waitForURL(/seccion=materias/)
    const globo = page.getByRole('dialog', { name: 'Guía paso a paso' })
    await expect(globo).toBeVisible()
    nota(`globo de la guía: «${(await globo.innerText()).replace(/\s+/g, ' ').slice(0, 200)}»`)
    await clic(globo.getByRole('button', { name: 'Listo' }), 'Listo (guía)')
    await clic(page.locator('[data-recorrido="temario"]').first(), 'Cargar el temario')
    const wizard = page.getByRole('dialog', { name: 'Crear materia' })
    await expect(wizard).toBeVisible()
    // Nivel y año.
    const nivel = wizard.getByRole('button', { name: /Nivel Secundario/ })
    if (await nivel.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await clic(nivel, 'Nivel Secundario')
      await clic(wizard.getByRole('button', { name: '2do Año' }), '2do Año')
      await clic(wizard.getByRole('button', { name: 'Continuar' }), 'Continuar (nivel)')
    }
    // Nombre de la materia (sin elegir una del plan oficial: es el programa de la profe).
    const nombre = wizard.getByRole('textbox', { name: 'Nombre de la materia' })
    await expect(nombre).toBeVisible()
    await escribir(nombre, MATERIA)
    await clic(wizard.getByRole('button', { name: 'Continuar' }), 'Continuar (nombre)')
    // «¿Tenés tu programa en un archivo?» → Sí.
    await expect(wizard.getByText('¿Tenés tu programa en un archivo?')).toBeVisible()
    await clic(wizard.getByRole('button', { name: /^Sí, subirlo/ }), 'Sí, subirlo (PDF, Word o foto)')
    await wizard.locator('#program-file').setInputFiles({ name: 'programa-lengua.pdf', mimeType: 'application/pdf', buffer: readFileSync(PDF) })
    if (actual) actual.clics++ // elegir el archivo en el selector del teléfono
    const leer = wizard.getByRole('button', { name: 'Leer el archivo' })
    await clic(leer, 'Leer el archivo')
    const noSePudo = wizard.getByText(/No pudimos leer este archivo/)
    const listoLeer = wizard.getByText(/^Listo: \d+ unidad/)
    await esperarMidiendo(page, listoLeer.or(noSePudo), 'lectura del programa', IA_REAL ? 240_000 : 30_000)
    expect(await noSePudo.count(), 'La lectura del programa falló: no se reintenta (cada lectura real cuesta)').toBe(0)
    const leido = await listoLeer.innerText()
    nota(`lectura: «${leido}»`)
    const unidadesLeidas = Number(leido.match(/^Listo: (\d+) unidad/)?.[1] ?? 0)
    expect(unidadesLeidas, 'el programa de Lengua tiene 4 unidades').toBeGreaterThanOrEqual(3)
    await page.screenshot({ path: `${DIR}/04a-programa-leido.png` })
    for (let i = 0; i < 6; i++) {
      const crear = wizard.getByRole('button', { name: 'Crear materia' })
      if (await crear.isVisible().catch(() => false)) {
        const metodologia = wizard.getByRole('textbox', { name: /Tu metodología de enseñanza/ })
        if (await metodologia.isVisible().catch(() => false)) {
          if (!(await wizard.getByText(/opcional/i).count())) duda('La metodología de enseñanza no dice que es opcional.')
          await escribir(metodologia, 'Lectura en voz alta, trabajo en parejas y producción de textos.')
        }
        await clic(crear, 'Crear materia')
        break
      }
      const carrera = wizard.getByRole('textbox', { name: /Carrera/ })
      if ((await carrera.isVisible().catch(() => false)) && !(await carrera.inputValue())) await escribir(carrera, 'Profesorado de Lengua')
      await clic(wizard.getByRole('button', { name: 'Continuar' }), 'Continuar (temario)')
      await page.waitForTimeout(500)
    }
    await expect(wizard).toBeHidden({ timeout: 60_000 })
    await expect(page.getByText(MATERIA, { exact: true }).first()).toBeVisible({ timeout: 30_000 })
    await cerrarPaso(page, '04-materia-creada-desde-el-pdf')

    // ── 5 · Agrega 2 alumnos ────────────────────────────────────────────────
    abrirPaso(5, 'agrega-2-alumnos')
    await page.goto('/teacher')
    for (const [i, alumno] of ALUMNOS.entries()) {
      // EQB29.2 · Carla es de curso: en «Hoy» el segundo acceso es «Crear curso», no «Agregar alumno». Se entra por «Mis alumnos».
      const agregarPorLaRuta = '/teacher?seccion=alumnos&vista=alumnos&agregar=1'
      if (i === 0) await page.goto(agregarPorLaRuta)
      else {
        // CA2 · «Volver al listado» deja a Carla en Alumnos, con «Agregar otro alumno» a la vista.
        const otro = page.getByRole('button', { name: 'Agregar otro alumno', exact: true })
        if (await otro.isVisible({ timeout: 3_000 }).catch(() => false)) await clic(otro, 'Agregar otro alumno')
        else {
          duda('Después de agregar al primer alumno, el segundo no tiene un botón a la vista en el listado: hubo que abrir «Agregar alumno» por la dirección.')
          await page.goto(agregarPorLaRuta)
        }
      }
      const agregar = page.getByRole('dialog')
      await expect(agregar).toBeVisible()
      if (i === 0) await page.screenshot({ path: `${DIR}/05a-agregar-alumno.png` })
      const campoNombre = agregar.getByRole('textbox', { name: 'Nombre y apellido' })
      await escribir(campoNombre, alumno)
      await clic(agregar.getByRole('button', { name: 'Agregar alumno', exact: true }), 'Agregar alumno (confirmar)')
      await expect(agregar.locator('input[readonly]')).toHaveValue(/\/aula\/[A-Z0-9]+/, { timeout: 30_000 })
      if (i === 0) {
        nota(`link del alumno: ${await agregar.locator('input[readonly]').inputValue()}`)
        await page.screenshot({ path: `${DIR}/05b-alumno-agregado-con-su-link.png` })
      }
      await clic(agregar.getByRole('button', { name: 'Volver al listado' }), 'Volver al listado')
      await expect(agregar).toBeHidden()
      // El listado se vuelve a leer: hasta que aparece el alumno recién agregado se ve el vacío de antes (con su «Agregar alumno» que desaparece).
      await expect(page.getByText(alumno, { exact: false }).first()).toBeVisible({ timeout: 30_000 })
      if (i === 0) await page.screenshot({ path: `${DIR}/05c-listado-despues-del-primero.png` })
    }
    await cerrarPaso(page, '05-dos-alumnos')

    // ── 6 · Genera una tarea de 5 preguntas y la manda ──────────────────────
    abrirPaso(6, 'genera-y-manda-la-tarea')
    await page.goto('/teacher?seccion=materias')
    const tarjeta = page
      .locator('div')
      .filter({ has: page.getByText(MATERIA, { exact: true }) })
      .filter({ has: page.getByRole('button', { name: 'Crear tarea' }) })
      .last()
    await clic(tarjeta.getByRole('button', { name: 'Crear tarea' }), 'Crear tarea')
    await clic(page.getByRole('button', { name: /Unidad 1:/ }).first(), 'Unidad 1')
    await clic(page.getByRole('button', { name: /^Generar la tarea/ }), 'Generar la tarea')
    await page.screenshot({ path: `${DIR}/06a-generar-enfoque-y-cantidad.png` })
    await elegirYGenerar(page, CANTIDAD)
    if (actual) actual.clics += 3 // el enfoque, la cantidad y «Generar N preguntas»
    const revisa = page.getByRole('heading', { name: /^Revisá y aprobá/ })
    await esperarMidiendo(page, revisa, 'generación de las 5 preguntas', IA_REAL ? 300_000 : 60_000)
    await expect(revisa).toHaveText(`Revisá y aprobá (${CANTIDAD})`, { timeout: IA_REAL ? 300_000 : 60_000 })
    const guardar = page.getByRole('button', { name: 'Listo: guardar' })
    // «Listo: guardar» queda deshabilitado mientras el verificador revisa: se mide cuánto.
    if (await guardar.isDisabled().catch(() => false)) {
      await esperarMidiendo(page, page.getByRole('button', { name: 'Listo: guardar' }).and(page.locator(':enabled')), 'verificación de las preguntas', IA_REAL ? 300_000 : 60_000)
    }
    nota(`preguntas: ${await page.getByRole('button', { name: /^Editar la pregunta/ }).count()}`)
    await page.screenshot({ path: `${DIR}/06b-revisa-tu-cuestionario.png` })
    const cuerpoDeLaRevision = (await page.locator('main, [role="dialog"]').first().innerText().catch(() => '')).replace(/\s+/g, ' ')
    nota(`revisión (inicio): «${cuerpoDeLaRevision.slice(0, 300)}»`)
    await guardarYSeguir(page, 'Mandar la tarea')
    if (actual) actual.clics += 2 // «Listo: guardar» y «Mandar la tarea»
    const mandar = page.getByRole('dialog', { name: 'Mandar la tarea' })
    await expect(mandar).toBeVisible({ timeout: 30_000 })
    await page.screenshot({ path: `${DIR}/06c-mandar-la-tarea.png` })
    nota(`diálogo de mandar: «${(await mandar.innerText()).replace(/\s+/g, ' ').slice(0, 300)}»`)
    await clic(mandar.getByRole('button', { name: 'Mandar la tarea' }), 'Mandar la tarea (confirmar)')
    await expect(page.getByRole('heading', { name: /^La tarea ya está (en el (grupo|curso)|para .+)\.$/ })).toBeVisible({ timeout: 60_000 })
    const lista2 = page.getByRole('dialog')
    const link = await lista2.locator('input[readonly]').first().inputValue()
    codigo = link.match(/\/aula\/([A-Z0-9]+)/)?.[1] ?? ''
    expect(codigo, 'el código del grupo').toMatch(/^[A-Z0-9]{4,}$/)
    const mensaje = await lista2.getByRole('textbox', { name: 'Mensaje para WhatsApp' }).inputValue().catch(() => '')
    nota(`mensaje para WhatsApp: «${mensaje.replace(/\n/g, ' / ')}»`)
    expect(mensaje, 'el mensaje lleva el código').toContain(codigo)
    await cerrarPaso(page, '06-tarea-mandada')
    await page.keyboard.press('Escape')

    // ── 7 · Un alumno invitado hace la tarea y pide UNA pista ───────────────
    abrirPaso(7, 'alumno-invitado-hace-la-tarea-y-pide-una-pista')
    const alumno = await alumnoEntra(browser, codigo, ALUMNOS[0], async (p) => {
      if (!IA_REAL) await simularPista(p)
    })
    contextoAlumno = alumno.contexto
    const pa = alumno.pagina
    invitados.push(await idDelInvitado(pa))
    await pa.screenshot({ path: `${DIR}/07a-alumno-sus-tareas.png` })
    await pa.getByRole('listitem').filter({ hasText: MATERIA }).first().getByRole('button', { name: 'Empezar tarea' }).click()
    // Las dos primeras, respondidas; en la tercera pide la pista y se queda ahí (para que Carla lo vea en vivo).
    for (let i = 1; i <= 2; i++) {
      await expect(pa.getByText(new RegExp(`^${i}/${CANTIDAD}$`))).toBeVisible({ timeout: 30_000 })
      await responderUna(pa)
    }
    await expect(pa.getByText(new RegExp(`^3/${CANTIDAD}$`))).toBeVisible({ timeout: 30_000 })
    const pedir = pa.getByRole('button', { name: 'Pedir una pista' })
    await expect(pedir, 'el alumno invitado puede pedir una pista en una tarea').toBeVisible({ timeout: 20_000 })
    const cajaPedir = await pedir.boundingBox()
    if (cajaPedir && cajaPedir.y + cajaPedir.height > VIEWPORT.height) duda(`«Pedir una pista» no se ve sin scroll en la pregunta 3 (a ${Math.round(cajaPedir.y)} px del tope).`)
    await pa.screenshot({ path: `${DIR}/07b-alumno-pregunta-3-con-pista-disponible.png` })
    const tp = Date.now()
    await pedir.click()
    const pista = pa.getByRole('status').filter({ hasText: 'Pista:' })
    await expect(pista).toBeVisible({ timeout: IA_REAL ? 90_000 : 20_000 })
    const segPista = Math.round((Date.now() - tp) / 100) / 10
    nota(`pista: ${segPista} s: «${(await pista.innerText()).replace(/\s+/g, ' ')}»`)
    if (segPista > 3 && !(await pa.getByText(/Pensando|pensando/).count().catch(() => 0))) duda(`La pista tardó ${segPista} s (no se vio si hubo aviso de espera al final).`)
    await pa.screenshot({ path: `${DIR}/07c-alumno-con-la-pista.png` })
    await cerrarPaso(pa, '07-alumno-pidio-pista')

    // ── 8 · Carla lo ve en vivo ─────────────────────────────────────────────
    abrirPaso(8, 'carla-lo-ve-en-vivo-y-en-hoy')
    const clasificado = (await (await page.request.get('/api/teacher/classrooms')).json()) as { classrooms: { id: number; join_code: string }[] }
    const grupo = clasificado.classrooms.find((c) => c.join_code === codigo)
    expect(grupo, 'el grupo de la tarea').toBeTruthy()
    grupoId = grupo!.id
    await page.goto('/teacher')
    // «Hoy» ya avisa de la tarea en curso: se mira antes de entrar al grupo.
    const textoDeHoyAntes = (await page.locator('main').innerText().catch(() => '')).replace(/\s+/g, ' ')
    nota(`«Hoy» con el alumno rindiendo: «${textoDeHoyAntes.slice(0, 400)}»`)
    await page.screenshot({ path: `${DIR}/08a-hoy-con-el-alumno-rindiendo.png` })
    await page.goto(`/teacher/grupos/${grupoId}?pestaña=tareas`)
    const rindiendo = page.getByRole('button', { name: /^1 rindiendo ahora/ })
    await expect(rindiendo).toBeVisible({ timeout: 60_000 })
    // CA3 · La línea sube al primer bloque: a la vista, sin desplazarse.
    const cajaRindiendo = await rindiendo.boundingBox()
    if (!cajaRindiendo) duda('«1 rindiendo ahora» no estaba dibujado al medirlo.')
    else if (cajaRindiendo.y >= VIEWPORT.height) duda(`«1 rindiendo ahora» no se ve sin scroll (está a ${Math.round(cajaRindiendo.y)} px del tope; la pantalla mide ${VIEWPORT.height}).`)
    await clic(rindiendo, '1 rindiendo ahora')
    const enVivo = page.locator('[data-en-vivo]')
    await expect(enVivo).toBeVisible({ timeout: 30_000 })
    await expect(enVivo.getByText('1 alumno rindiendo ahora')).toBeVisible({ timeout: 30_000 })
    const fila = enVivo.getByRole('listitem').filter({ hasText: ALUMNOS[0] })
    await expect(fila).toBeVisible()
    await expect(fila.getByText('Rindiendo')).toBeVisible()
    await expect(fila.getByRole('button', { name: 'Pregunta 3: la tiene abierta' })).toBeVisible({ timeout: 30_000 })
    if (IA_REAL) {
      // La pista se registra en el servidor sólo con la ruta real.
      await expect(fila.getByRole('button', { name: /pidió pista en la pregunta 3/ }).or(fila.getByText(/pidió pista/i)).first()).toBeVisible({ timeout: 30_000 })
    } else {
      test.info().annotations.push({ type: 'pista', description: 'Sin BF2_IA_REAL la pista es una respuesta simulada en el navegador: el servidor no la registra, así que el «pidió pista» del seguimiento en vivo no se prueba.' })
    }
    await enVivo.scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${DIR}/08b-en-vivo.png` })
    nota(`en vivo: «${(await enVivo.innerText()).replace(/\s+/g, ' ').slice(0, 300)}»`)

    // El alumno termina y Carla lo ve en «Hoy».
    for (let i = 3; i <= CANTIDAD; i++) {
      await expect(pa.getByText(new RegExp(`^${i}/${CANTIDAD}$`))).toBeVisible({ timeout: 30_000 })
      await responderUna(pa)
    }
    await expect(pa.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 60_000 })
    await pa.screenshot({ path: `${DIR}/08c-alumno-termino.png` })
    await page.goto('/teacher')
    // EQB4.1/EQB9.5: «Hoy» cuenta las entregas por tarea («1 de 1 entregó «Tarea»») y nombra a quien no practicó.
    // C494 · Los lunes (Argentina) las entregas las dice «El resumen del lunes» y «Para hoy» no las repite.
    if (new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date()) === 'Mon') {
      await expect(page.locator('[data-resumen-lunes]')).toContainText('1 entregó la tarea', { timeout: 60_000 })
      await expect(page.locator('[data-urgente="entregaron"]')).toHaveCount(0)
    } else {
      await expect(page.locator('main')).toContainText('1 de 1 entregó «', { timeout: 60_000 })
      await expect(page.getByRole('button', { name: 'Ver quién entregó la tarea esta semana' }).or(page.getByRole('link', { name: 'Ver quién entregó la tarea esta semana' })).first()).toBeVisible()
    }
    const hoy = (await page.locator('main').innerText()).replace(/\s+/g, ' ')
    nota(`«Hoy» con la tarea hecha: «${hoy.slice(0, 500)}»`)
    await page.screenshot({ path: `${DIR}/08d-hoy-con-la-tarea-hecha.png` })
    await cerrarPaso(page, '08-hoy')

    // Los hitos y el gasto se leen antes de borrar (abajo, en `finally`).
    await page.waitForTimeout(3000) // los hitos se marcan en `after()`
    hitosFinales = (col.ok
      ? await sql`SELECT hito, ocurrio_el::text AS ocurrio_el, canal, ref, utm_source, utm_medium, utm_campaign, utm_content FROM hitos_docente WHERE user_id = ${DOCENTE_ID} ORDER BY ocurrio_el`
      : await sql`SELECT hito, ocurrio_el::text AS ocurrio_el, canal, ref, utm_source, utm_medium, utm_campaign FROM hitos_docente WHERE user_id = ${DOCENTE_ID} ORDER BY ocurrio_el`) as Record<string, unknown>[]
    gasto = (await sql`
      SELECT endpoint, model, status, COUNT(*)::int AS llamadas,
             COALESCE(SUM(input_tokens), 0)::int AS entrada, COALESCE(SUM(output_tokens), 0)::int AS salida,
             COALESCE(SUM(estimated_cost_usd), 0)::float8 AS usd
      FROM ai_usage_log
      WHERE user_id = ${DOCENTE_ID} OR user_id = ANY(${invitados})
      GROUP BY endpoint, model, status ORDER BY endpoint`) as Record<string, unknown>[]
    const usd = gasto.reduce((s, g) => s + Number(g.usd ?? 0), 0)
    console.log(`[BF2] gasto en ai_usage_log (docente + alumno invitado): USD ${usd.toFixed(4)}\n${JSON.stringify(gasto, null, 1)}`)
    console.log(`[BF2] hitos:\n${JSON.stringify(hitosFinales, null, 1)}`)
    const alumnos = (await sql`SELECT COUNT(*)::int AS n FROM classroom_members WHERE classroom_id = ${grupoId}`) as { n: number }[]
    nota(`miembros del grupo: ${alumnos[0].n}`)

    // ── Los hitos: cada uno en su fila, con el canal y las UTM del anuncio ──
    const porHito = new Map(hitosFinales.map((h) => [h.hito as string, h]))
    for (const h of ['registro', 'primera_materia', 'primer_alumno', 'primera_tarea', 'primera_entrega']) {
      expect(porHito.has(h), `hito ${h}`).toBe(true)
      expect(hitosFinales.filter((x) => x.hito === h), `una sola fila de ${h}`).toHaveLength(1)
    }
    // `registro` es el hito que lleva el origen (lib/hitos-server.ts: los demás se unen a él por `user_id`).
    expect(porHito.get('registro')).toMatchObject({ canal: 'meta', utm_source: 'instagram', utm_medium: 'paid', utm_campaign: 'prueba1' })
    if (col.ok) expect(porHito.get('registro')).toMatchObject({ utm_content: UTM_CONTENT })
  } finally {
    await contextoAlumno?.close().catch(() => {})
    // BU4: si el recorrido falló antes de leer el gasto, se lee igual acá: `borrarTodo` lo borra en cascada.
    if (gasto.length === 0) {
      gasto = (await sql`
        SELECT endpoint, model, status, COUNT(*)::int AS llamadas, COALESCE(SUM(estimated_cost_usd), 0)::float8 AS usd
        FROM ai_usage_log WHERE user_id = ${DOCENTE_ID} OR user_id = ANY(${invitados})
        GROUP BY endpoint, model, status ORDER BY endpoint`.catch(() => [])) as Record<string, unknown>[]
    }
    const minutos = Math.round((Date.now() - t0) / 600) / 100
    writeFileSync(
      `${DIR}/pasos.json`,
      JSON.stringify(
        {
          persona: 'Carla, profe de Lengua de secundario, desde un anuncio de Instagram',
          viewport: VIEWPORT,
          iaReal: IA_REAL,
          minutosTotales: minutos,
          clicsTotales: pasos.reduce((s, p) => s + p.clics, 0),
          pasos,
          dudasSueltas,
          hitos: hitosFinales,
          gasto,
          limites: ['El registro no se prueba por la app (ver LÍMITE en el spec): crearDocente + hito `registro` escrito con la cookie.'],
        },
        null,
        2,
      ) + '\n',
    )
    const video = page.video()
    await borrarTodo(sql, DOCENTE_ID, invitados)
    if (video) {
      await page.close().catch(() => {})
      await video.saveAs(`${DIR}/carla.webm`).catch(() => {})
    }
  }
})
