import { writeFileSync, mkdirSync } from 'node:fs'
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test'
import { contestarPreguntaDelArchivo, entrarConId, marca, responderUna, simularGeneracion, elegirYGenerar, guardarYSeguir, desplegarPrimerosPasos } from './ayudas'
import { carpetaDeCapturas } from './capturas'

/**
 * Tanda AA · AA4 — El registro de un docente nuevo, de punta a punta, en
 * staging, con todo lo de la tanda AB puesto (rama `tanda-ab/integracion`):
 *
 *   1. /profes?origen=meta&ref=AD-prueba   2. «Empezar gratis»
 *   3. rol docente y entrar                4. el arranque guiado (AB4)
 *   5. la primera materia desde un PDF     6. un cuestionario de 5, «Revisá y aprobá» (AB7)
 *   7. el mensaje de WhatsApp e invitar a 2 alumnos de prueba
 *   8. que practiquen                      9. «Esta semana» (AB5) y la ficha
 *  10. el 3.er alumno: por el link y con «+ Alumno» (el muro de AB6)
 *
 * Cuenta los clics de cada paso y deja capturas (y el video) en
 * docs/capturas/aa4-registro/. Necesita un docente RECIÉN creado:
 *   npx tsx scripts/seed-staging-docente-nuevo.ts --env=staging --sin-rol [--fundador]
 *   $env:AA4_ID="aa4-docente-…"; $env:AA4_PDF="C:\…\programa.pdf"; npx playwright test e2e/aa4-registro.spec.ts
 * Con `AA4_IA_REAL=1`, la generación del cuestionario usa la IA de verdad
 * (≈ USD 0,002); si no, la simulada. La lectura del PDF es siempre real.
 * Sin AA4_ID, se salta.
 */
const ID = process.env.AA4_ID ?? ''
const PDF = process.env.AA4_PDF ?? ''
const IA_REAL = process.env.AA4_IA_REAL === '1'
const DIR = process.env.AA4_DIR ?? carpetaDeCapturas('aa4-registro')
const sello = marca()

test.describe.configure({ mode: 'serial' })
test.skip(!ID || !PDF, 'Faltan AA4_ID (un docente recién creado en staging) y AA4_PDF')
test.use({ viewport: { width: 390, height: 844 }, video: { mode: 'on', size: { width: 390, height: 844 } } })

interface Paso {
  numero: number
  nombre: string
  clics: number
  segundos: number
  nota: string
}
const pasos: Paso[] = []
let clics = 0
let inicioDelPaso = Date.now()

async function clic(objetivo: Locator) {
  clics++
  await objetivo.click()
}
async function cerrarPaso(page: Page, numero: number, nombre: string, nota = '') {
  await page.screenshot({ path: `${DIR}/${String(numero).padStart(2, '0')}-${nombre}.png`, fullPage: false })
  pasos.push({ numero, nombre, clics, segundos: Math.round((Date.now() - inicioDelPaso) / 1000), nota })
  clics = 0
  inicioDelPaso = Date.now()
}

async function alumnoEntraYPractica(browser: Browser, codigo: string, nombre: string, practicar: boolean) {
  const contexto = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const pa = await contexto.newPage()
  await pa.goto(`/aula/${codigo}`)
  const textoDeLaPagina = async () => (await pa.locator('main').innerText().catch(() => '')).slice(0, 300)
  const campo = pa.getByRole('textbox', { name: /Cómo te llamás|Nombre/ }).first()
  const hayCampo = await campo.waitFor({ state: 'visible', timeout: 30_000 }).then(() => true).catch(() => false)
  if (!hayCampo) {
    await pa.screenshot({ path: `${DIR}/10-alumno-${nombre.split(' ').slice(1, 3).join('-').toLowerCase()}-sin-campo.png` })
    const texto = await textoDeLaPagina()
    await contexto.close()
    return { entro: false, texto }
  }
  await campo.fill(nombre)
  await pa.getByRole('button', { name: /Entrar/ }).first().click()
  const entro = await pa
    .waitForURL(/\/aulas/, { timeout: 30_000 })
    .then(() => true)
    .catch(() => false)
  if (!entro) {
    const texto = await textoDeLaPagina()
    await pa.screenshot({ path: `${DIR}/10-alumno-${nombre.split(' ').slice(1, 3).join('-').toLowerCase()}-no-entra.png` })
    await contexto.close()
    return { entro: false, texto }
  }
  if (practicar) {
    await pa.getByRole('button', { name: 'Empezar tarea' }).first().click()
    for (let i = 1; i <= 5; i++) {
      await expect(pa.getByText(new RegExp(`^${i}/5$`))).toBeVisible({ timeout: 60_000 })
      await responderUna(pa)
    }
    await expect(pa.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 60_000 })
  }
  await contexto.close()
  return { entro: true, texto: '' }
}

test('AA4 · el registro de un docente nuevo, de /profes al muro del 3.er alumno', async ({ page, browser, context }) => {
  test.setTimeout(600_000)
  mkdirSync(DIR, { recursive: true })

  // ── 1 · Llega desde el anuncio ──────────────────────────────────────────
  await page.goto('/profes?origen=meta&ref=AD-prueba')
  await expect(page.getByRole('heading', { level: 1, name: 'Empezá gratis con 2 alumnos.' })).toBeVisible()
  const cookie = (await context.cookies()).find((c) => c.name === 'maestria_origen')?.value ?? ''
  await cerrarPaso(page, 1, 'profes', `cookie maestria_origen = ${decodeURIComponent(cookie)}`)

  // ── 2 · «Empezar gratis» ────────────────────────────────────────────────
  await clic(page.getByRole('link', { name: 'Empezar gratis con 2 alumnos' }))
  await page.waitForURL(/\/sign-in\?/)
  const urlDeIngreso = new URL(page.url())
  expect(urlDeIngreso.searchParams.get('rol')).toBe('docente')
  expect(urlDeIngreso.searchParams.get('origen')).toBe('meta')
  expect(urlDeIngreso.searchParams.get('ref')).toBe('AD-PRUEBA')
  await cerrarPaso(page, 2, 'ingreso', `URL: ${urlDeIngreso.pathname}${urlDeIngreso.search}`)

  // ── 3 · Rol docente y entrar ────────────────────────────────────────────
  // Con Google serían «Continuar con Google» + elegir la cuenta. Acá, el ingreso
  // de desarrollo (sin Google) y el rol elegido que deja ese botón.
  await page.evaluate(() => localStorage.setItem('maestria-rol-elegido', 'docente'))
  clics++ // el botón de Google
  await entrarConId(page, ID)
  await page.goto('/teacher')
  if (!/\/teacher/.test(page.url())) {
    // La bienvenida: el rol se confirma (si ya viene elegido, un clic).
    const soyDocente = page.getByRole('button', { name: /Soy docente/ })
    if (await soyDocente.isVisible().catch(() => false)) await clic(soyDocente)
    await page.waitForURL(/\/teacher/, { timeout: 60_000 })
  }
  await cerrarPaso(page, 3, 'entro', `llegó a ${new URL(page.url()).pathname}`)

  // ── 4 · El arranque guiado (AB4), sin aviso de prueba (AA1) ────────────
  await desplegarPrimerosPasos(page) // AS: «Tus primeros pasos» llega plegado
  const arranque = page.locator('[data-arranque="lista"]')
  await expect(arranque).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: /Empezar los/ })).toHaveCount(0)
  await cerrarPaso(page, 4, 'arranque', (await arranque.innerText()).replace(/\s+/g, ' ').slice(0, 200))

  // ── 5 · La primera materia desde un PDF ─────────────────────────────────
  // AM7: «Mostrame dónde» lleva a Mis materias y marca el botón real (data-recorrido="temario").
  await clic(arranque.getByRole('button', { name: /^Mostrame dónde: Creá tu materia con su temario/ }))
  await page.waitForURL(/seccion=materias/)
  await clic(page.getByRole('dialog', { name: 'Guía paso a paso' }).getByRole('button', { name: 'Listo' }))
  await clic(page.locator('[data-recorrido="temario"]').first())
  const subirArchivo = page.getByRole('button', { name: /Subir el archivo que ya tengo/ })
  if (await subirArchivo.isVisible({ timeout: 3_000 }).catch(() => false)) await clic(subirArchivo)
  const wizard = page.getByRole('dialog', { name: 'Crear materia' })
  await expect(wizard).toBeVisible()
  // Materia → Temario → Nivel y año → Cómo das la materia.
  const nombre = wizard.getByRole('textbox', { name: 'Nombre de la materia' })
  if (await nombre.isVisible().catch(() => false)) {
    await nombre.fill(`AA4 · Materia ${sello}`)
    await clic(wizard.getByRole('button', { name: 'Continuar' }))
  }
  // AS4: si el temario arranca con la pregunta del archivo, se contesta «Sí».
  await contestarPreguntaDelArchivo(wizard, 'archivo')
  await wizard.locator('#program-file').setInputFiles(PDF)
  await clic(wizard.getByRole('button', { name: 'Leer el archivo' }))
  await expect(wizard.getByText(/^Listo: \d+ unidad/)).toBeVisible({ timeout: 90_000 })
  const leido = await wizard.getByText(/^Listo: \d+ unidad/).innerText()
  await page.screenshot({ path: `${DIR}/05a-pdf-leido.png` })
  for (let i = 0; i < 6; i++) {
    const crear = wizard.getByRole('button', { name: 'Crear materia' })
    if (await crear.isVisible().catch(() => false)) {
      const metodologia = wizard.getByRole('textbox', { name: 'Tu metodología de enseñanza' })
      if (await metodologia.isVisible().catch(() => false)) await metodologia.fill('Clases con ejemplos y práctica guiada.')
      await clic(crear)
      break
    }
    const nombreTarde = wizard.getByRole('textbox', { name: 'Nombre de la materia' })
    if ((await nombreTarde.isVisible().catch(() => false)) && !(await nombreTarde.inputValue())) await nombreTarde.fill(`AA4 · Materia ${sello}`)
    await clic(wizard.getByRole('button', { name: 'Continuar' }))
    await page.waitForTimeout(500) // sin señal única: cada paso del asistente cambia de pantalla; el cierre se espera abajo con `toBeHidden`
  }
  await expect(wizard).toBeHidden({ timeout: 60_000 })
  await page.goto('/teacher')
  await cerrarPaso(page, 5, 'materia-desde-pdf', leido)

  // ── 6 · Un cuestionario de 5, revisado en vivo y guardado (AM5) ─────────────────
  if (!IA_REAL) await simularGeneracion(page)
  await clic(page.locator('[data-arranque="lista"]').getByRole('button', { name: /^Mostrame dónde: Armá y revisá una tarea/ }))
  await page.waitForURL(/seccion=tareas/)
  // El botón «Generar» recién aparece al elegir temas: la guía avisa y se cierra con Escape.
  await page.keyboard.press('Escape')
  const primeraUnidad = page.getByRole('button', { name: /Unidad 1:/ }).first()
  await expect(primeraUnidad).toBeVisible({ timeout: 60_000 })
  await clic(primeraUnidad)
  await clic(page.getByRole('button', { name: /^Generar la tarea/ }))
  // AM4/AM5: modo (radio) + cantidad + «Generar N preguntas»; se revisa en vivo y recién ahí se guarda.
  await elegirYGenerar(page, 5)
  clics += 2 // el modo y «Generar»
  await expect(page.getByRole('heading', { name: 'Revisá y aprobá (5)' })).toBeVisible({ timeout: 120_000 })
  await expect(page.getByRole('button', { name: 'Editar la pregunta 1' })).toBeVisible()
  await page.screenshot({ path: `${DIR}/06a-revisa-tu-cuestionario.png` })
  await guardarYSeguir(page, 'Mandar la tarea')
  clics += 2 // «Listo: guardar» y «Mandar la tarea»
  await cerrarPaso(page, 6, 'revisa-y-guarda', IA_REAL ? 'IA real' : 'IA simulada')

  // ── 7 · El mensaje para WhatsApp e invitar a 2 alumnos ──────────────────
  const mandar = page.getByRole('dialog', { name: 'Mandar la tarea' })
  await clic(mandar.getByRole('button', { name: 'Mandar la tarea' }))
  await expect(page.getByText(/^La tarea ya está en el (grupo|curso)\.$/)).toBeVisible({ timeout: 60_000 })
  const link = await page.getByRole('dialog').getByRole('textbox').first().inputValue()
  const codigo = link.match(/\/aula\/([A-Z0-9]+)/)?.[1] ?? ''
  expect(codigo).toMatch(/^[A-Z0-9]{4,}$/)
  const mensaje = await page.getByRole('dialog').getByRole('textbox').nth(1).inputValue().catch(() => '')
  clics++ // «Copiar el mensaje» (el portapapeles no se prueba acá)
  await cerrarPaso(page, 7, 'mensaje-whatsapp', mensaje.replace(/\n/g, ' / '))
  await page.keyboard.press('Escape')

  // ── 8 · Los 2 alumnos de prueba practican ───────────────────────────────
  const a1 = await alumnoEntraYPractica(browser, codigo, `AA4 Alumna Uno ${sello}`, true)
  const a2 = await alumnoEntraYPractica(browser, codigo, `AA4 Alumno Dos ${sello}`, true)
  expect(a1.entro && a2.entro).toBe(true)
  await page.goto('/teacher')
  await cerrarPaso(page, 8, 'practicaron')

  // ── 9 · «Esta semana» (AB5) y la ficha ──────────────────────────────────
  const semana = page.locator('[data-esta-semana]')
  await expect(semana).toBeVisible({ timeout: 60_000 })
  const frase = await semana.locator('[data-frase]').innerText()
  await semana.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${DIR}/09a-esta-semana.png` })
  await clic(page.getByRole('link', { name: new RegExp(`AA4 Alumna Uno`) }).first())
  await page.waitForURL(/\/teacher\/alumnos\//, { timeout: 60_000 })
  await cerrarPaso(page, 9, 'esta-semana-y-ficha', frase)

  // ── 10 · El 3.er alumno ─────────────────────────────────────────────────
  // a) por el link del grupo (el mismo que se mandó en el paso 7). AC1: quien llegó
  //    por /profes es docente particular: el 3.º ve «sin lugar» y el docente
  //    recibe el muro en la campanita.
  const a3 = await alumnoEntraYPractica(browser, codigo, `AA4 Alumno Tres ${sello}`, false)
  await page.goto('/teacher')
  let avisoDelMuro = ''
  const campanita = page.getByRole('banner').getByRole('button', { name: /^Avisos/ })
  if (await campanita.waitFor({ state: 'visible', timeout: 30_000 }).then(() => true).catch(() => false)) {
    await clic(campanita)
    const aviso = page.locator('[data-aviso="muroDelPlan"]').first()
    if (await aviso.isVisible({ timeout: 10_000 }).catch(() => false)) {
      avisoDelMuro = (await aviso.innerText()).replace(/\s+/g, ' ').slice(0, 160)
      await page.screenshot({ path: `${DIR}/10a-campanita-con-el-muro.png` })
      await clic(aviso.getByRole('link'))
      await expect(page.locator('[data-muro]')).toBeVisible({ timeout: 20_000 })
      await page.screenshot({ path: `${DIR}/10b-muro-desde-la-campanita.png` })
    }
  }
  // b) con «+ Alumno», hasta que aparezca el muro (AB6)
  await page.goto('/teacher')
  let muro = false
  const agregados: string[] = []
  for (let i = 1; i <= 3 && !muro; i++) {
    await clic(page.getByRole('banner').getByRole('link', { name: '+ Alumno' }))
    const dialogo = page.getByRole('dialog')
    // §36 de B: con el cupo ya usado el muro sale al abrir, sin campo; el formulario puede verse un instante antes (se lee el plan).
    await expect(dialogo.getByRole('textbox').first().or(dialogo.locator('[data-muro]'))).toBeVisible({ timeout: 20_000 })
    await page.waitForTimeout(2500)
    if (!(await dialogo.locator('[data-muro]').isVisible())) {
      await dialogo.getByRole('textbox').first().fill(`AA4 Particular ${i} ${sello}`)
      await clic(dialogo.getByRole('button', { name: /Agregar|Sumar/ }).last())
      await page.waitForTimeout(2500) // sin señal única: puede aparecer el muro o cerrarse el diálogo; después se mira cuál
    }
    muro = await page.locator('[data-muro]').isVisible().catch(() => false)
    agregados.push(muro ? `${i}: muro` : `${i}: entró`)
    if (!muro) await page.keyboard.press('Escape')
  }
  if (muro) await expect(page.locator('[data-evidencia]')).toBeVisible({ timeout: 10_000 })
  const evidencia = muro ? await page.locator('[data-evidencia]').innerText() : ''
  await cerrarPaso(
    page,
    10,
    'tercer-alumno',
    `por el link: ${a3.entro ? 'entró' : `no entró (${a3.texto.replace(/\s+/g, ' ').slice(0, 120)})`} · campanita: ${avisoDelMuro || 'sin aviso del muro'} · con «+ Alumno»: ${agregados.join(', ')} · ${evidencia}`,
  )

  writeFileSync(`${DIR}/pasos.json`, JSON.stringify(pasos, null, 1))
  console.log(JSON.stringify(pasos, null, 1))
})
