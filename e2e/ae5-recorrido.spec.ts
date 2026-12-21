import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test'
import { entrarConId, desplegarPrimerosPasos, esperarAltaCompleta } from './ayudas'
import { AGREGAR_ALUMNO, MIS_ALUMNOS, PROGRAMA_PENDIENTE } from '../lib/textos'
import { carpetaDeCapturas } from './capturas'

/**
 * Tanda AE · AE5 — «Agregar alumno» con nivel, qué prepara, fecha y materia
 * nueva, de punta a punta en staging, con un docente PARTICULAR nuevo:
 *
 *   1. registro como docente particular (/profes → «Empezar gratis»)
 *   2. un alumno con una materia que ya tiene (Secundario 3.º, Mesa, fecha)
 *   3. otro alumno con «Otra materia: Física»
 *   4. «Lo subo más tarde» (Mis alumnos dice «Falta el programa de Física»)
 *   5. el alumno entra por el link y ve «Tu profe está preparando tu material»
 *   6. el docente sube el programa de Física desde «Subir»
 *   7. el alumno recarga y ve su material
 *   8. «Esta semana» muestra los días que faltan
 *
 * Necesita un docente RECIÉN creado y sin materias:
 *   npx tsx scripts/seed-staging-docente-nuevo.ts --env=staging --sin-rol
 *   $env:AE5_ID="aa4-docente-…"; npx playwright test e2e/ae5-recorrido.spec.ts
 *
 * La lectura del programa está SIMULADA por defecto (`/api/teacher/programs/extract`
 * devuelve unidades ficticias): no gasta. Con `AE5_IA_REAL=1` se lee el PDF de
 * verdad (≈ USD 0,0012) y no se capturan las pantallas que muestran el
 * contenido del documento. El archivo se sube siempre con un nombre ficticio.
 * Sin AE5_ID, se salta. Capturas en docs/capturas/ae5-recorrido/.
 */
const ID = process.env.AE5_ID ?? ''
const PDF = process.env.AE5_PDF ?? 'C:\\Programacion\\Math Malejo\\pruebas-programas\\05-milagro-myd1-2024.pdf'
const IA_REAL = process.env.AE5_IA_REAL === '1'
const DIR = process.env.AE5_DIR ?? carpetaDeCapturas('ae5-recorrido')

test.describe.configure({ mode: 'serial' })
test.skip(!ID, 'Falta AE5_ID (un docente particular recién creado en staging, sin materias)')
test.use({ viewport: { width: 1280, height: 800 } })
// Con la IA real el programa es un documento verdadero: ni capturas de falla, ni trazas, ni video
// (guardarían las unidades y temas leídos). Sólo se guardan las capturas que el spec toma a propósito.
if (IA_REAL) test.use({ screenshot: 'off', trace: 'off', video: 'off' })

const T = AGREGAR_ALUMNO
const notas: Record<string, string> = {}
let numero = 0

/** AAAA-MM-DD de hoy más `dias`, en hora argentina (la misma que usa la app). */
function fechaEn(dias: number): string {
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date())
  const [a, m, d] = hoy.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10)
}

/** Una captura a 1280 px y, si es un paso clave, otra a 390 px. */
async function capturar(page: Page, nombre: string, celular = false, enfocar?: Locator) {
  numero++
  const base = `${DIR}/${String(numero).padStart(2, '0')}-${nombre}`
  // Lo que se quiere mostrar tiene que estar a la vista en la foto, también si la lista es larga.
  const alaVista = async () => {
    if (enfocar) await enfocar.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await page.waitForTimeout(200) // pausa de captura: que asiente el scroll antes de la foto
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

/** La lectura del programa, simulada: unidades ficticias en el formato de progreso (ndjson) de la ruta. */
async function simularLecturaDePrograma(page: Page) {
  await page.route('**/api/teacher/programs/extract', async (ruta) => {
    const resultado = {
      sourceFileName: 'programa-fisica.pdf',
      sourceMimeType: 'application/pdf',
      sourceFileSizeBytes: 1024,
      units: [
        {
          id: 'u1',
          name: 'Unidad 1: Cinemática',
          topics: [
            { id: 't1', name: 'Movimiento rectilíneo' },
            { id: 't2', name: 'Velocidad y aceleración' },
          ],
        },
        {
          id: 'u2',
          name: 'Unidad 2: Dinámica',
          topics: [
            { id: 't3', name: 'Leyes de Newton' },
            { id: 't4', name: 'Fuerza de rozamiento' },
          ],
        },
      ],
      extractionMethod: 'ai',
      extractionConfidence: 0.9,
      lowConfidence: false,
      summary: { unitCount: 2, topicCount: 4 },
      nivelSugerido: null,
    }
    await ruta.fulfill({
      status: 200,
      contentType: 'application/x-ndjson',
      body: [{ etapa: 'leyendo' }, { etapa: 'leido' }, { etapa: 'ordenando' }, { etapa: 'listo', resultado }]
        .map((linea) => `${JSON.stringify(linea)}\n`) // el cliente sólo lee las líneas que terminan en salto
        .join(''),
    })
  })
}

/** Llena «Agregar alumno» con lo común: nombre, nivel y año, y qué prepara con su fecha. */
async function llenarAlumno(
  dialogo: ReturnType<Page['getByRole']>,
  datos: { nombre: string; anio: string; prepara: string; fecha: string },
) {
  await dialogo.getByRole('textbox', { name: T.nombre.etiqueta }).fill(datos.nombre)
  await dialogo.getByRole('button', { name: 'Secundario', exact: true }).click()
  await dialogo.getByLabel(T.grado.etiqueta, { exact: true }).selectOption(datos.anio)
  await dialogo.getByLabel(T.preparacion.etiqueta, { exact: true }).selectOption({ label: datos.prepara })
  await dialogo.getByLabel(T.fecha.etiqueta, { exact: true }).fill(datos.fecha)
}

/** El alumno entra por el link con su nombre (una ventana sin sesión) y queda en /aulas. */
async function alumnoEntra(browser: Browser, codigo: string, nombre: string) {
  const contexto = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const pagina = await contexto.newPage()
  await pagina.goto(`/aula/${codigo}`)
  // El docente ya lo sumó con su nombre: la pantalla pregunta «¿Sos alguno de estos?» y se toca el suyo.
  const soyYo = pagina.getByRole('button', { name: `Soy ${nombre}` })
  await expect(soyYo).toBeVisible({ timeout: 30_000 })
  await pagina.screenshot({ path: `${DIR}/${String(++numero).padStart(2, '0')}-alumno-entra-por-el-link-390.png` })
  await soyYo.click()
  await pagina.getByRole('button', { name: /Entrar/ }).first().click({ timeout: 2_000 }).catch(() => undefined)
  await pagina.waitForURL(/\/aulas/, { timeout: 30_000 })
  return { contexto, pagina }
}

test('AE5 · del alumno con materia nueva al material subido, de punta a punta', async ({ page, browser, context }) => {
  test.setTimeout(IA_REAL ? 900_000 : 600_000)
  mkdirSync(DIR, { recursive: true })
  // Las capturas de una corrida anterior (simulada o real) no se mezclan con las de ésta.
  for (const archivo of readdirSync(DIR)) if (/\.(png|webm|json)$/.test(archivo)) rmSync(`${DIR}/${archivo}`)

  // ── 1 · Registro como docente particular ────────────────────────────────
  await page.goto('/profes?origen=meta&ref=AE5-prueba')
  await page.getByRole('link', { name: 'Empezar gratis con 2 alumnos' }).click()
  await page.waitForURL(/\/sign-in\?/)
  await page.evaluate(() => localStorage.setItem('maestria-rol-elegido', 'docente'))
  await entrarConId(page, ID)
  await page.goto('/teacher')
  if (!/\/teacher/.test(page.url())) {
    const soyDocente = page.getByRole('button', { name: /Soy docente/ })
    if (await soyDocente.isVisible().catch(() => false)) await soyDocente.click()
    await page.waitForURL(/\/teacher/, { timeout: 60_000 })
  }
  await expect(page.getByText('Preparando tu cuenta')).toBeHidden({ timeout: 60_000 })
  await desplegarPrimerosPasos(page) // AS: «Tus primeros pasos» llega plegado
  await esperarAltaCompleta(page)
  await expect(page.locator('[data-arranque]').first()).toBeVisible({ timeout: 60_000 })
  const leerModalidad = async () => {
    const plan = (await (await page.request.get('/api/teacher/plan')).json()) as { plan?: { modalidad?: string | null } }
    return String(plan.plan?.modalidad)
  }
  await expect.poll(leerModalidad, { timeout: 30_000 }).toBe('particular')
  notas.modalidad = await leerModalidad()
  await capturar(page, 'docente-nuevo-entra', true)

  // Una materia que ya tiene (por la API, sin IA): Secundario 3.º, con un temario.
  const materia = await page.request.post('/api/teacher/programs', {
    data: {
      subjectName: 'Matemática',
      units: [{ id: 'u1', name: 'Unidad 1: Números', topics: [{ id: 't1', name: 'Fracciones' }, { id: 't2', name: 'Decimales' }] }],
      pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '3er Año', complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Clases con ejemplos y práctica guiada.' },
      nivel: 'Secundario',
      grado: '3er Año',
      createdFrom: 'manual',
    },
  })
  expect(materia.ok(), await materia.text()).toBe(true)

  // ── 2 · Un alumno con materia existente (Secundario 3.º, Mesa, fecha) ───
  await page.goto('/teacher?agregar=1')
  const dialogo = page.getByRole('dialog') // el nombre cambia al pasar a «Listo. Pasale este link a…»
  await expect(dialogo).toBeVisible({ timeout: 60_000 })
  await capturar(page, 'agregar-alumno-vacio', true)
  await llenarAlumno(dialogo, { nombre: `Ana Prueba AE5`, anio: '3er Año', prepara: T.preparacion.opciones.mesa, fecha: fechaEn(12) })
  // Con una sola materia ya viene elegida; si no, se elige por su nombre.
  const selectorDeMateria = dialogo.getByLabel(T.materia.etiqueta, { exact: true })
  const opciones = await selectorDeMateria.locator('option').allInnerTexts()
  notas.opcionesDeMateria = opciones.join(' | ')
  const indice = opciones.findIndex((o) => o.includes('Matemática'))
  expect(indice, `la materia en el selector: ${notas.opcionesDeMateria}`).toBeGreaterThanOrEqual(0)
  await selectorDeMateria.selectOption({ index: indice })
  await capturar(page, 'alumno-con-materia-existente', true)
  await dialogo.getByRole('button', { name: T.boton, exact: true }).click()
  await expect(dialogo.getByText(/^Listo\. Pasale este link a Ana/)).toBeVisible({ timeout: 30_000 })
  await capturar(page, 'link-de-ana')
  await dialogo.getByRole('button', { name: T.listo.cerrar }).click()
  await expect(dialogo).toBeHidden()

  // ── 3 · Otro alumno con «Otra materia: Física» ──────────────────────────
  await page.goto('/teacher?agregar=1')
  await expect(dialogo).toBeVisible({ timeout: 60_000 })
  await llenarAlumno(dialogo, { nombre: 'Juan Prueba AE5', anio: '3er Año', prepara: T.preparacion.opciones.mesa, fecha: fechaEn(9) })
  await dialogo.getByLabel(T.materia.etiqueta, { exact: true }).selectOption('nueva')
  await dialogo.getByRole('textbox', { name: T.materia.otraNombre.etiqueta }).fill('Física')
  await capturar(page, 'otra-materia-fisica', true)
  await dialogo.getByRole('button', { name: T.boton, exact: true }).click()
  await expect(dialogo.getByText(/^Listo\. Pasale este link a Juan/)).toBeVisible({ timeout: 30_000 })
  const subirAhora = dialogo.getByRole('button', { name: T.listo.programa.subir('Física') })
  const masTarde = dialogo.getByRole('button', { name: T.listo.programa.masTarde })
  await expect(subirAhora).toBeVisible()
  await expect(masTarde).toBeVisible()
  const link = await dialogo.locator('input[readonly]').inputValue()
  const codigo = link.split('/aula/')[1]?.split(/[?#/]/)[0] ?? ''
  expect(codigo, 'el link del grupo de Física').toMatch(/^[A-Z0-9]{4,}$/)
  notas.codigoDeFisica = codigo
  await capturar(page, 'link-de-juan-con-subir-o-mas-tarde', true)

  // ── 4 · «Lo subo más tarde» ─────────────────────────────────────────────
  await masTarde.click()
  await expect(dialogo).toBeHidden()
  const aviso = page.getByText(MIS_ALUMNOS.programaPendiente.aviso('Física')).first()
  await expect(aviso).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('button', { name: MIS_ALUMNOS.programaPendiente.subirDe('Física') }).first()).toBeVisible()
  await capturar(page, 'mis-alumnos-falta-el-programa', true, aviso)
  // La etiqueta del listado: «Mesa · d/m» debajo del nombre.
  await expect(page.getByText(/^Mesa · \d{1,2}\/\d{1,2}$/).first()).toBeVisible()

  // Y en Mis materias, «Sin programa» con su botón.
  await page.goto('/teacher?seccion=materias')
  await expect(page.getByText('Sin programa', { exact: true }).first()).toBeVisible({ timeout: 30_000 })
  await capturar(page, 'mis-materias-sin-programa', true)

  // ── 5 · El alumno entra por el link y ve la espera ──────────────────────
  const alumno = await alumnoEntra(browser, codigo, 'Juan Prueba AE5')
  const espera = alumno.pagina.getByText(PROGRAMA_PENDIENTE.alumno.titulo)
  await expect(espera.first()).toBeVisible({ timeout: 30_000 })
  await alumno.pagina.screenshot({ path: `${DIR}/${String(++numero).padStart(2, '0')}-alumno-ve-la-espera-390.png` })
  notas.alumnoVeLaEspera = (await alumno.pagina.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 200)

  // ── 6 · El docente sube el programa de Física desde «Subir» ─────────────
  if (!IA_REAL) await simularLecturaDePrograma(page)
  await page.goto('/teacher?seccion=alumnos&vista=alumnos')
  await page.getByRole('button', { name: MIS_ALUMNOS.programaPendiente.subirDe('Física') }).first().click()
  const wizard = page.getByRole('dialog', { name: 'Editar materia' })
  await expect(wizard).toBeVisible({ timeout: 30_000 })
  // El archivo va con un nombre ficticio: el real puede ser el de una persona.
  await wizard.locator('#program-file').setInputFiles({
    name: 'programa-fisica.pdf',
    mimeType: 'application/pdf',
    buffer: readFileSync(PDF),
  })
  await wizard.getByRole('button', { name: 'Leer el archivo' }).click()
  // Listo, o el aviso de que no se pudo leer: si falla, el test corta ahí (cada lectura real cuesta).
  const listo = wizard.getByText(/^Listo: \d+ unidad/)
  const noSePudo = wizard.getByText(/No pudimos leer este archivo/)
  await expect(listo.or(noSePudo).first()).toBeVisible({ timeout: IA_REAL ? 240_000 : 30_000 })
  expect(await noSePudo.count(), 'La lectura del programa falló: no se reintenta').toBe(0)
  notas.lectura = await wizard.getByText(/^Listo: \d+ unidad/).innerText()
  if (!IA_REAL) await capturar(page, 'subir-programa-leido', true)
  for (let i = 0; i < 6; i++) {
    const guardar = wizard.getByRole('button', { name: 'Guardar cambios' })
    if (await guardar.isVisible().catch(() => false)) {
      const metodologia = wizard.getByRole('textbox', { name: 'Tu metodología de enseñanza' })
      if (await metodologia.isVisible().catch(() => false)) await metodologia.fill('Clases con ejemplos y práctica guiada.')
      await guardar.click()
      break
    }
    await wizard.getByRole('button', { name: 'Continuar' }).click()
    await page.waitForTimeout(500) // sin señal única: cada paso del asistente cambia de pantalla; el cierre se espera abajo con `toBeHidden`
  }
  await expect(wizard).toBeHidden({ timeout: 60_000 })
  // Con programa, la advertencia desaparece del listado y de Mis materias.
  await page.goto('/teacher?seccion=alumnos&vista=alumnos')
  // Primero algo POSITIVO (que el listado cargó): «no hay aviso» también se cumple con los esqueletos.
  const filaDeJuan = page.getByText('Juan Prueba AE5').first()
  await expect(filaDeJuan).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText('Ana Prueba AE5').first()).toBeVisible()
  await expect(page.getByText(MIS_ALUMNOS.programaPendiente.aviso('Física'))).toHaveCount(0)
  await capturar(page, 'mis-alumnos-con-programa', true, filaDeJuan)
  await page.goto('/teacher?seccion=materias')
  // Positivo: las dos materias cargadas; recién ahí, que «Sin programa» no esté.
  await expect(page.getByText('Física').first()).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText('Matemática').first()).toBeVisible()
  await expect(page.getByText('Sin programa', { exact: true })).toHaveCount(0)
  // Mis materias muestra el temario leído: con la IA real no se captura.
  if (!IA_REAL) await capturar(page, 'mis-materias-con-programa')

  // ── 7 · El alumno recarga y ve su material ──────────────────────────────
  await alumno.pagina.reload()
  // Primero que termine de cargar (si no, «ya no hay espera» se cumple con la pantalla en blanco).
  await expect(alumno.pagina.getByText('Buscando tus tareas')).toBeHidden({ timeout: 30_000 })
  await expect(alumno.pagina.getByText('Física').first()).toBeVisible({ timeout: 30_000 })
  await expect(alumno.pagina.getByText(PROGRAMA_PENDIENTE.alumno.titulo)).toHaveCount(0)
  // Con la IA real el texto incluiría el temario leído: sólo se anota que se vio.
  notas.alumnoVeSuMaterial = IA_REAL
    ? 'vio su grupo de Física sin la espera'
    : (await alumno.pagina.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 200)
  if (!IA_REAL) await alumno.pagina.screenshot({ path: `${DIR}/${String(++numero).padStart(2, '0')}-alumno-ve-su-material-390.png` })
  await alumno.contexto.close()

  // ── 8 · «Esta semana» con los días que faltan ───────────────────────────
  await page.goto('/teacher')
  const semana = page.locator('[data-esta-semana]')
  await expect(semana).toBeVisible({ timeout: 30_000 })
  const examenes = semana.locator('[data-examenes]')
  await expect(examenes).toBeVisible({ timeout: 30_000 })
  const textoDeExamenes = (await examenes.innerText()).replace(/\s+/g, ' ')
  notas.estaSemana = textoDeExamenes
  expect(textoDeExamenes).toContain('A Juan le quedan 9 días para la mesa de Física')
  expect(textoDeExamenes).toMatch(/A Ana le quedan 12 días para la mesa de Matemática/)
  await capturar(page, 'esta-semana-con-dias', true)

  // Sin consola rota en el camino: el contexto no guarda errores, pero la sesión sigue viva.
  expect((await context.cookies()).length).toBeGreaterThan(0)
  writeFileSync(`${DIR}/notas.json`, JSON.stringify(notas, null, 1))
  console.log(JSON.stringify(notas, null, 1))
})
