import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { aparece, contenido, sqlDeStaging } from './ayudas'
import { carpetaDeCapturas } from './capturas'
import { BASE, esperarHidratacion } from './az-ayudas'

/**
 * Tanda BW · BW6 · El recorrido con IA REAL (Claude Haiku) antes de abrir la PR, en el «Instituto Demo» (ficticio) de staging.
 * Cuesta: no corre sin `BW6_IA_REAL=1`.
 *
 *   BW6_IA_REAL=1 E2E_BASE=<dev de staging con dev-staging-claude> npx playwright test -c e2e/bw6.config.ts e2e/bw6-recorrido.spec.ts
 *
 * Dos personas: la Rectora (390 × 844, táctil) y la Secretaria (1280 × 800). Los tiempos y los hallazgos quedan en el JSON de
 * `BW6_SALIDA` (por defecto `docs/capturas/bw6/resultado.json`); las capturas, en `docs/capturas/bw6/`. Solo datos ficticios.
 */
test.skip(process.env.BW6_IA_REAL !== '1', 'Recorrido con IA real: hace falta BW6_IA_REAL=1 (gasta unos centavos)')
test.describe.configure({ mode: 'serial' })

const SLUG = 'instituto-demo'
const DIR = carpetaDeCapturas('bw6')
const SALIDA = process.env.BW6_SALIDA ?? `${DIR}/resultado.json`
const SUFIJO = (process.env.BW6_SUFIJO ?? Date.now().toString(36)).slice(0, 8)
const RECTORA = `Rectora Prueba BW6 ${SUFIJO}`
const SECRETARIA = `Secretaria Prueba BW6 ${SUFIJO}`
const MATERIA_PEDIDA = `Taller de Lectura BW6 ${SUFIJO}`

/** Lo que se mide y lo que se encuentra, para el informe. */
const informe: { tiempos: Record<string, number>; notas: string[] } = existsSync(SALIDA) ? JSON.parse(readFileSync(SALIDA, 'utf8')) : { tiempos: {}, notas: [] }
const anotar = (nota: string) => {
  informe.notas.push(nota)
  console.log(`[bw6] ${nota}`)
}
const medir = (clave: string, ms: number) => {
  informe.tiempos[clave] = ms
  console.log(`[bw6] ${clave}: ${(ms / 1000).toFixed(1)} s`)
}
test.afterEach(() => writeFileSync(SALIDA, JSON.stringify(informe, null, 2)))

/** BW0 · Lo que ninguna consigna puede pedir que se mire. */
const FORMATO_INVISIBLE = /subrayad|en negrita|\bnegrita\b|resaltad|en cursiva|cursiva|la imagen|la siguiente imagen|el gr[aá]fico|el mapa|la figura|la ilustraci[oó]n|de color|en rojo|en azul/i

let rectoraCtx: BrowserContext
let rectora: Page
let secretariaCtx: BrowserContext
let secretaria: Page

const captura = (p: Page, nombre: string, completa = false) => p.screenshot({ path: `${DIR}/${nombre}.png`, fullPage: completa })

async function sinDesborde(p: Page, donde: string) {
  const { ancho, visible } = await p.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  if (ancho > visible) anotar(`DESBORDE horizontal en ${donde}: scrollWidth ${ancho} > ${visible}`)
}

/** Con la barra inferior del celular `position: fixed` una captura completa la pinta en el medio: se la pasa a estática solo para la foto. */
async function capturaCompleta(p: Page, nombre: string) {
  const estilo = await p.addStyleTag({ content: 'nav[data-barra-inferior] { position: static !important; }' })
  try {
    await p.screenshot({ path: `${DIR}/${nombre}.png`, fullPage: true })
  } finally {
    await estilo.evaluate((el) => (el as Element).remove())
  }
}

test.beforeAll(async ({ browser }) => {
  mkdirSync(DIR, { recursive: true })
  rectoraCtx = await browser.newContext({
    baseURL: BASE,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    locale: 'es-AR',
    timezoneId: 'America/Argentina/Buenos_Aires',
  })
  rectora = await rectoraCtx.newPage()
  secretariaCtx = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 800 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  secretaria = await secretariaCtx.newPage()
})

test.afterAll(async () => {
  await rectoraCtx?.close()
  await secretariaCtx?.close()
})

/** Entra a una materia del portal desde la portada (con el nombre si lo pide) y devuelve el id. */
async function entrarALaMateria(p: Page, nombre: string, materia: RegExp | string) {
  const tarjeta = p.getByRole('button', { name: materia instanceof RegExp ? materia : new RegExp(`^${materia}`) }).first()
  await tarjeta.click()
  const dialogo = p.getByRole('dialog')
  if (await aparece(dialogo, 4_000)) {
    await dialogo.getByLabel('Tu nombre', { exact: true }).fill(nombre)
    await dialogo.getByRole('button', { name: /^Entrar a / }).click()
  }
  await p.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
  await esperarHidratacion(p)
  return Number(p.url().match(/autodidacta\/(\d+)/)?.[1])
}

/** Recorre la portada paso a paso hasta la lista de materias; devuelve las materias que se ven. */
async function recorrerPortada(p: Page, prefijo: string) {
  await p.goto(`/i/${SLUG}`)
  await esperarHidratacion(p)
  await expect(p.getByRole('link', { name: /Tu materia no está|materia no está/ })).toBeVisible()
  const carrera = p.getByRole('heading', { name: '¿Qué carrera estudiás?' })
  if (await carrera.isVisible().catch(() => false)) {
    await captura(p, `${prefijo}-1-carrera`)
    await p.getByRole('list').getByRole('button').first().click()
  } else {
    anotar(`${prefijo}: no apareció el paso de la carrera`)
  }
  await expect(p.getByRole('heading', { name: '¿De qué año querés practicar?' })).toBeVisible()
  await captura(p, `${prefijo}-2-anio`)
  await expect(p.getByRole('link', { name: /materia no está/ })).toBeVisible()
  const anios = p.getByRole('button', { name: /^\d\.(er|º) año/ })
  const cuantos = await anios.count()
  anotar(`${prefijo}: ${cuantos} años en la primera carrera: ${(await anios.allInnerTexts()).map((t) => t.replace(/\s+/g, ' ')).join(' | ')}`)
  return anios
}

test('1 · Rectora (390): portada por pasos, «Volver» y «atrás» del navegador', async () => {
  const anios = await recorrerPortada(rectora, 'r1')
  await sinDesborde(rectora, 'portada Rectora, paso año')
  // Año con más materias: se prueba con el primero.
  await anios.first().click()
  await expect(rectora).toHaveURL(/anio=/)
  await expect(rectora.getByRole('link', { name: /materia no está/ })).toBeVisible()
  await captura(rectora, 'r1-3-materias')
  await sinDesborde(rectora, 'portada Rectora, paso materias')

  // «Volver» del paso de las materias.
  await rectora.getByRole('button', { name: /Volver a elegir el año/ }).click()
  await expect(rectora.getByRole('heading', { name: '¿De qué año querés practicar?' })).toBeVisible()
  // Otra vez adentro y «atrás» del navegador.
  await rectora.getByRole('button', { name: /^\d\.(er|º) año/ }).first().click()
  await expect(rectora).toHaveURL(/anio=/)
  await rectora.goBack()
  await expect(rectora.getByRole('heading', { name: '¿De qué año querés practicar?' })).toBeVisible()
  await expect(rectora).toHaveURL(new RegExp(`/i/${SLUG}`))
  await captura(rectora, 'r1-4-atras-del-navegador')
  // «Volver» del paso del año vuelve a la carrera (si hay varias).
  const volverCarrera = rectora.getByRole('button', { name: /Volver a elegir la carrera/ })
  if (await volverCarrera.isVisible().catch(() => false)) {
    await volverCarrera.click()
    await expect(rectora.getByRole('heading', { name: '¿Qué carrera estudiás?' })).toBeVisible()
    await rectora.goBack().catch(() => {})
  }
  // «atrás» otra vez no saca del portal.
  await rectora.goBack().catch(() => {})
  await expect(rectora).toHaveURL(new RegExp(`/i/${SLUG}|about:blank|/$`))
  anotar(`r1: tras varios «atrás» la URL es ${rectora.url()}`)

  // Historial limpio: portada -> carrera -> año -> materias, y «atrás» paso por paso.
  await rectora.goto(`/i/${SLUG}`)
  await esperarHidratacion(rectora)
  const recorrido: string[] = [`inicio ${new URL(rectora.url()).search || '/'}`]
  const titulo = async () => (await rectora.locator('main h2').first().innerText().catch(() => '?')).replace(/\s+/g, ' ')
  await rectora.getByRole('list').getByRole('button').first().click()
  recorrido.push(`carrera -> «${await titulo()}»`)
  await rectora.getByRole('button', { name: /^\d\.(er|º) año/ }).first().click()
  recorrido.push(`año -> «${await titulo()}»`)
  for (let i = 0; i < 3; i++) {
    await rectora.goBack()
    await rectora.waitForTimeout(600)
    recorrido.push(`atrás ${i + 1} -> ${new URL(rectora.url()).pathname}${new URL(rectora.url()).search ? '?…' : ''} «${await titulo()}»`)
  }
  anotar(`r1: recorrido limpio: ${recorrido.join(' ; ')}`)
})

/** Año y materia con el programa más cargado: la que tenga más temas en la nota de la tarjeta. */
async function elegirCarreraYAnio(p: Page, indiceCarrera: number, indiceAnio: number) {
  await p.goto(`/i/${SLUG}`)
  await esperarHidratacion(p)
  const carrera = p.getByRole('heading', { name: '¿Qué carrera estudiás?' })
  if (await carrera.isVisible().catch(() => false)) await p.getByRole('list').getByRole('button').nth(indiceCarrera).click()
  await p.getByRole('button', { name: /^\d\.(er|º) año/ }).nth(indiceAnio).click()
  await expect(p).toHaveURL(/anio=/)
}

/** Espera la primera pregunta o el error de generación (y lo anota con captura). */
async function esperarPregunta(p: Page, prefijo: string) {
  const pregunta = p.getByRole('radio').or(p.locator('input[inputmode="decimal"], input[inputmode="text"], textarea')).first()
  const error = contenido(p).locator('[data-error-de-generacion]')
  await pregunta.or(error).first().waitFor({ state: 'visible', timeout: 180_000 })
  if (await error.isVisible().catch(() => false)) {
    const texto = (await error.innerText()).trim()
    anotar(`${prefijo}: LA GENERACIÓN FALLÓ, la pantalla dice: «${texto}»`)
    await captura(p, `${prefijo}-error-de-generacion`)
    throw new Error(`La generación falló: ${texto}`)
  }
}

/** El texto visible de la pregunta en pantalla, sin los botones de navegación. */
async function textoDeLaPregunta(p: Page) {
  const todo = (await p.locator('body').innerText()).replace(/\s+/g, ' ').trim()
  const i = todo.search(/\b\d+\/\d+\b/)
  return i >= 0 ? todo.slice(i) : todo
}

test('2 · Rectora: entra sin cuenta, tilda 2 temas, 7 preguntas sin numéricas y responde con devolución', async () => {
  test.setTimeout(420_000)
  await elegirCarreraYAnio(rectora, 0, 0)
  const nombres = (await rectora.locator('ul button').allInnerTexts()).map((t) => t.split('\n')[0])
  anotar(`r2: materias de la lista: ${nombres.join(' | ')}`)
  const t0 = Date.now()
  const id = await entrarALaMateria(rectora, RECTORA, new RegExp(`^${nombres[0].replace(/[()]/g, '\\$&')}`))
  medir('r2 · tocar la materia -> pantalla de la materia', Date.now() - t0)
  anotar(`r2: materia ${id} (${nombres[0]})`)
  await captura(rectora, 'r2-1-materia')

  const form = contenido(rectora).locator('[data-practicar-a-medida]')
  await form.scrollIntoViewIfNeeded()
  // Tilda 2 temas de la primera unidad.
  await form.getByRole('button', { name: /^Ver (los \d+ temas|el tema)$/ }).first().click()
  const temas = form.locator('[data-unidad]').first().locator('input[type="checkbox"]')
  const total = await temas.count()
  anotar(`r2: la primera unidad muestra ${total} casillas (la 0 es la unidad)`)
  await form.getByLabel('Todo el programa', { exact: true }).uncheck()
  await temas.nth(1).check()
  await temas.nth(2).check()
  await expect(form.getByText('2 temas elegidos')).toBeVisible()
  await form.getByLabel(/^Otra cantidad/).fill('7')
  // Sin numéricas: el selector no las ofrece (o se destildan).
  const numerica = form.locator('[data-tipo-de-pregunta]').filter({ hasText: /num[eé]ric/i })
  anotar(`r2: botones de tipo «numérica» visibles: ${await numerica.count()}`)
  const tipos = form.locator('[data-tipo-de-pregunta]')
  const tildados = await tipos.evaluateAll((els) => els.filter((e) => e.getAttribute('aria-pressed') === 'true').map((e) => (e.textContent ?? '').trim()))
  anotar(`r2: tipos tildados al abrir: ${tildados.join(' | ')}`)
  await form.scrollIntoViewIfNeeded()
  await captura(rectora, 'r2-2-elegir')
  const boton = form.getByRole('button', { name: 'Empezar con 7 preguntas' })
  await expect(boton).toBeEnabled()
  const t1 = Date.now()
  await boton.click()
  await esperarPregunta(rectora, 'r2')
  anotar(`r2: URL de la práctica: ${rectora.url()}`)
  await captura(rectora, 'r2-2b-primera-pregunta')
  medir('r2 · generar 7 preguntas (Empezar -> primera pregunta)', Date.now() - t1)

  const vistas: string[] = []
  let explicada = false
  let erradas = 0
  for (let i = 0; i < 7; i++) {
    const texto = await textoDeLaPregunta(rectora)
    vistas.push(texto)
    if (FORMATO_INVISIBLE.test(texto)) anotar(`BW0 · pregunta ${i + 1} menciona formato que no se ve: «${texto.match(FORMATO_INVISIBLE)?.[0]}» -> ${texto.slice(0, 300)}`)
    if (i === 0) await captura(rectora, 'r2-3-pregunta-1')
    const opciones = rectora.getByRole('radio')
    const campo = rectora.locator('input[inputmode="decimal"], input[inputmode="text"], textarea').first()
    await opciones.first().or(campo).first().waitFor({ state: 'visible', timeout: 20_000 })
    const nOpciones = await opciones.count()
    if (nOpciones > 0) {
      // Se va rotando la opción para errar alguna: la última al principio.
      await opciones.nth(i % 2 === 0 ? nOpciones - 1 : 0).click()
    } else {
      await campo.fill('respuesta de prueba')
    }
    await rectora.getByRole('button', { name: /^(Verificar|Siguiente|Terminar)/ }).first().click()
    const siguiente = rectora.getByRole('button', { name: /^(Siguiente|Ver resultados)$/ })
    await siguiente.waitFor({ state: 'visible', timeout: 60_000 })
    const incorrecta = await rectora.getByText('Respuesta incorrecta').first().isVisible().catch(() => false)
    const correcta = await rectora.getByText(/Respuesta correcta|¡Correcto|Correcto/).first().isVisible().catch(() => false)
    if (incorrecta) erradas++
    if (!incorrecta && !correcta) anotar(`r2: pregunta ${i + 1}: no se ve ni «Respuesta incorrecta» ni «correcta» tras verificar`)
    if (i < 2) await captura(rectora, `r2-4-devolucion-${i + 1}`)
    const explicar = rectora.getByRole('button', { name: /Explicar con IA/ }).first()
    if (incorrecta && !explicar.isVisible().catch(() => false)) anotar(`r2: pregunta ${i + 1} errada sin «Explicar con IA»`)
    if (incorrecta && !explicada && (await explicar.isVisible().catch(() => false))) {
      const t2 = Date.now()
      await explicar.click()
      await rectora.getByRole('button', { name: /Explicar con IA/ }).first().waitFor({ state: 'detached', timeout: 90_000 }).catch(() => {})
      await rectora.waitForTimeout(500)
      medir('r2 · «Explicar con IA»', Date.now() - t2)
      await captura(rectora, 'r2-5-explicar-con-ia')
      explicada = true
    }
    await siguiente.click()
  }
  await expect(rectora.getByRole('radio')).toHaveCount(0, { timeout: 30_000 })
  await capturaCompleta(rectora, 'r2-6-resultado')
  anotar(`r2: 7 preguntas respondidas, ${erradas} erradas, «Explicar con IA» usado: ${explicada}`)
  const ocho = new Set(vistas.map((v) => v.slice(0, 80)))
  anotar(`r2: preguntas distintas vistas: ${ocho.size}`)
  writeFileSync(`${DIR}/r2-preguntas.txt`, vistas.map((v, i) => `#${i + 1} ${v}`).join('\n\n'))
  expect(vistas).toHaveLength(7)
  await sinDesborde(rectora, 'materia Rectora')
})

test('3 · Rectora: diagnóstico que corrige y explica cada pregunta, sin Revancha', async () => {
  test.setTimeout(420_000)
  await elegirCarreraYAnio(rectora, 0, 0)
  const nombres = (await rectora.locator('ul button').allInnerTexts()).map((t) => t.split('\n')[0])
  await entrarALaMateria(rectora, RECTORA, new RegExp(`^${nombres[0].replace(/[()]/g, '\\$&')}`))
  const hacer = rectora.getByRole('button', { name: /Hacer el diagnóstico/ })
  await hacer.scrollIntoViewIfNeeded()
  await captura(rectora, 'r3-1-antes')
  const t0 = Date.now()
  await hacer.click()
  await rectora.getByRole('radio').or(rectora.locator('input[inputmode="decimal"], input[inputmode="text"], textarea')).first().waitFor({ state: 'visible', timeout: 180_000 })
  medir('r3 · diagnóstico (clic -> primera pregunta)', Date.now() - t0)
  let n = 0
  for (; n < 30; n++) {
    const opciones = rectora.getByRole('radio')
    const campo = rectora.locator('input[inputmode="decimal"], input[inputmode="text"], textarea').first()
    const hay = await opciones.first().or(campo).first().waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false)
    if (!hay) break
    const texto = await textoDeLaPregunta(rectora)
    if (FORMATO_INVISIBLE.test(texto)) anotar(`BW0 · diagnóstico pregunta ${n + 1} menciona formato que no se ve: «${texto.match(FORMATO_INVISIBLE)?.[0]}»`)
    if (/revancha/i.test(texto)) anotar(`BW4 · diagnóstico pregunta ${n + 1}: aparece «Revancha»`)
    if ((await opciones.count()) > 0) await opciones.nth(n % 2 === 0 ? (await opciones.count()) - 1 : 0).click()
    else await campo.fill('respuesta de prueba')
    await rectora.getByRole('button', { name: /^(Verificar|Siguiente|Terminar)/ }).first().click()
    const siguiente = rectora.getByRole('button', { name: /^(Siguiente|Ver resultados)$/ })
    const corrigio = await siguiente.waitFor({ state: 'visible', timeout: 30_000 }).then(() => true, () => false)
    if (!corrigio) {
      anotar(`BW4 · diagnóstico pregunta ${n + 1}: no hay devolución tras tocar el botón (¿no corrige?)`)
      await captura(rectora, `r3-err-${n + 1}`)
      break
    }
    const feedback = await rectora.getByText(/Respuesta (in)?correcta|Correcto/).first().isVisible().catch(() => false)
    if (!feedback) anotar(`BW4 · diagnóstico pregunta ${n + 1}: no dice si acertó`)
    if (/revancha/i.test(await rectora.locator('main, body').first().innerText())) anotar(`BW4 · diagnóstico pregunta ${n + 1}: «Revancha» visible tras corregir`)
    if (n === 0 || n === 1) await captura(rectora, `r3-2-corrige-${n + 1}`)
    await siguiente.click()
  }
  anotar(`r3: diagnóstico, ${n} preguntas respondidas`)
  await rectora.waitForTimeout(1000)
  await capturaCompleta(rectora, 'r3-3-resultado')
  if (/revancha/i.test(await rectora.locator('main, body').first().innerText())) anotar('BW4 · «Revancha» en la pantalla de resultados del diagnóstico')
})

/** Un PDF mínimo (una página, texto en Helvetica) con un programa inventado de pocas líneas. */
function pdfFicticio(lineas: string[]): Buffer {
  const esc = (t: string) => t.replace(/[\\()]/g, '\\$&')
  const contenido = `BT /F1 12 Tf 50 780 Td 16 TL ${lineas.map((l) => `(${esc(l)}) Tj T*`).join(' ')} ET`
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(contenido, 'latin1')} >>\nstream\n${contenido}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ]
  let pdf = '%PDF-1.4\n'
  const posiciones: number[] = []
  objetos.forEach((o, i) => {
    posiciones.push(Buffer.byteLength(pdf, 'latin1'))
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`
  })
  const xref = Buffer.byteLength(pdf, 'latin1')
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posiciones.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return Buffer.from(pdf, 'latin1')
}

test('4 · Secretaria (1280): portada por pasos y pedir una materia con un PDF ficticio', async () => {
  test.setTimeout(300_000)
  await secretaria.goto(`/i/${SLUG}`)
  await esperarHidratacion(secretaria)
  await captura(secretaria, 's4-1-portada')
  await secretaria.getByRole('list').getByRole('button').first().click()
  await captura(secretaria, 's4-2-anio')
  await secretaria.getByRole('button', { name: /^2\.º año/ }).click()
  await captura(secretaria, 's4-3-materias')
  await sinDesborde(secretaria, 'portada Secretaria')
  await secretaria.getByRole('link', { name: /materia no está/ }).click()
  await expect(secretaria.getByRole('heading', { level: 1, name: 'Pedí tu materia' })).toBeVisible()
  await esperarHidratacion(secretaria)
  await expect(secretaria.getByLabel('Año', { exact: true })).toHaveValue('2')
  const carrera = secretaria.getByLabel('Carrera', { exact: true })
  if ((await carrera.count()) > 0) anotar(`s4: el formulario precarga la carrera: «${await carrera.inputValue()}»`)

  await secretaria.getByLabel('Tu nombre', { exact: true }).fill(SECRETARIA)
  await secretaria.getByLabel('Nombre de la materia', { exact: true }).fill(MATERIA_PEDIDA)
  if ((await carrera.count()) > 0 && !(await carrera.inputValue())) {
    const op = await carrera.locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value).filter(Boolean))
    await carrera.selectOption(op[0])
  }
  const pdf = pdfFicticio([
    'Programa de Taller de Lectura (materia inventada)',
    'Unidad 1: La lectura en voz alta',
    '  1.1 La entonacion y el ritmo',
    '  1.2 La eleccion del texto',
    'Unidad 2: Comprension de textos breves',
    '  2.1 Idea principal y detalles',
    '  2.2 Inferencias',
    'Unidad 3: Escritura a partir de lo leido',
    '  3.1 El resumen',
    '  3.2 El comentario personal',
  ])
  await secretaria.getByLabel('Programa de la materia', { exact: true }).setInputFiles({ name: 'programa-ficticio.pdf', mimeType: 'application/pdf', buffer: pdf })
  await captura(secretaria, 's4-4-formulario')
  const t0 = Date.now()
  await secretaria.getByRole('button', { name: 'Enviar el pedido' }).click()
  const gracias = secretaria.getByText('¡Gracias! Lo revisamos y, cuando esté para practicar, va a aparecer en esta página.')
  const alerta = secretaria.locator('main [role="alert"]')
  await gracias.or(alerta.first()).first().waitFor({ state: 'visible', timeout: 180_000 })
  medir('s4 · pedir una materia (enviar -> «¡Gracias!»)', Date.now() - t0)
  if (!(await gracias.isVisible().catch(() => false))) {
    const msg = (await alerta.first().innerText()).trim()
    anotar(`s4: el pedido NO se completó, la pantalla dice: «${msg}»`)
    await captura(secretaria, 's4-5-error')
  } else {
    await captura(secretaria, 's4-5-gracias')
  }
  await expect(gracias).toBeVisible()

  // Quedó un borrador con el pedido y el instituto.
  const sql = await sqlDeStaging()
  const filas = (await sql`
    SELECT pc.id, pc.estado, pc.nombre, pc.anio, pc.carrera, pc.perfil->'pedidoDeAlumno' AS pedido, i.slug AS instituto
      FROM programas_compartidos pc LEFT JOIN instituciones i ON i.id = pc.institucion_id
     WHERE pc.nombre = ${MATERIA_PEDIDA}`) as { id: number; estado: string; pedido: unknown; instituto: string }[]
  anotar(`s4: filas en programas_compartidos: ${JSON.stringify(filas).slice(0, 600)}`)
  expect(filas).toHaveLength(1)
  expect(filas[0].estado).toBe('borrador')
  expect(filas[0].pedido).toBeTruthy()
  expect(filas[0].instituto).toBe(SLUG)
})

test('5 · Rectora: trabajo práctico por consignas (navegación, borrador, recarga, entrega incompleta y completa)', async () => {
  test.setTimeout(480_000)
  const T = {
    titulo: 'Trabajo práctico',
    nav: 'Consignas',
    guardar: 'Guardar borrador',
    guardado: 'Guardado en este dispositivo hace un momento',
    recuperado: 'Recuperamos tu borrador: seguís donde lo dejaste.',
    entregar: 'Entregar para corregir',
    devolucion: 'La devolución de tu trabajo',
  }
  await elegirCarreraYAnio(rectora, 0, 0)
  const nombres = (await rectora.locator('ul button').allInnerTexts()).map((t) => t.split('\n')[0])
  await entrarALaMateria(rectora, RECTORA, new RegExp(`^${nombres[0].replace(/[()]/g, '\\$&')}`))
  const form = contenido(rectora).locator('[data-practicar-a-medida]')
  await form.scrollIntoViewIfNeeded()
  await form.getByRole('button', { name: 'Trabajo práctico', exact: true }).click()
  await form.getByLabel('Todo el programa', { exact: true }).uncheck()
  await form.getByRole('checkbox', { name: /^Unidad 1\b/ }).check()
  await captura(rectora, 'r5-1-elegir-tp')
  let generaciones = 0
  rectora.on('request', (r) => {
    if (r.method() === 'POST' && /trabajo-practico/.test(r.url()) && /"accion":"generar"/.test(r.postData() ?? '')) generaciones++
  })
  const t0 = Date.now()
  await form.getByRole('button', { name: 'Empezar el trabajo práctico' }).click()
  const titulo = rectora.getByRole('heading', { name: T.titulo, level: 1 })
  const error = contenido(rectora).locator('[data-error-de-generacion]')
  await titulo.or(error).first().waitFor({ state: 'visible', timeout: 240_000 })
  if (await error.isVisible().catch(() => false)) {
    anotar(`r5: LA GENERACIÓN DEL TP FALLÓ: «${(await error.innerText()).trim()}»`)
    await captura(rectora, 'r5-error')
    throw new Error('El TP no se generó')
  }
  medir('r5 · generar el TP (Empezar -> consignas)', Date.now() - t0)
  await captura(rectora, 'r5-2-consigna-1')

  const nav = rectora.getByRole('navigation', { name: T.nav })
  const botones = nav.getByRole('button')
  const total = await botones.count()
  anotar(`r5: el TP tiene ${total} consignas; pestañas: ${(await botones.evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label') ?? b.textContent))).join(' | ')}`)
  expect(total).toBeGreaterThanOrEqual(2)
  const consignas: string[] = []
  for (let i = 0; i < total; i++) {
    await botones.nth(i).click()
    const t = (await rectora.locator('main').innerText()).replace(/\s+/g, ' ')
    consignas.push(t)
    if (FORMATO_INVISIBLE.test(t.split('Consignas')[0] + t)) anotar(`BW0 · consigna ${i + 1} del TP menciona formato: «${t.match(FORMATO_INVISIBLE)?.[0]}»`)
  }
  writeFileSync(`${DIR}/r5-consignas.txt`, consignas.map((c, i) => `#${i + 1} ${c}`).join('\n\n'))
  await botones.nth(0).click()
  const caja = rectora.getByRole('textbox')
  const respuesta = (n: number) =>
    `Respuesta ficticia ${n} de la Rectora de prueba: explico el tema con mis palabras, doy un ejemplo de una sala de jardín donde los niños escriben su nombre y comento por qué esa situación tiene sentido para ellos.`
  await caja.fill('tres palabras nomás')
  await botones.nth(0).focus()
  // Entregar incompleto: marca lo que falta y no corrige.
  await rectora.getByRole('button', { name: T.entregar }).click()
  await rectora.waitForTimeout(800)
  const aviso = (await rectora.locator('main').innerText()).replace(/\s+/g, ' ')
  anotar(`r5: entrega incompleta, la pantalla dice: «${(aviso.match(/Falta[^.]*\./g) ?? []).join(' ')}»`)
  await captura(rectora, 'r5-3-incompleto')
  const marcadas = await botones.evaluateAll((bs) => bs.filter((b) => /falta/i.test(`${b.getAttribute('aria-label')} ${b.textContent}`)).length)
  anotar(`r5: pestañas marcadas con «Falta»: ${marcadas}`)
  expect(await rectora.getByRole('heading', { name: T.devolucion }).count()).toBe(0)

  // Borrador a mano, recarga y recupera sin generar otra vez.
  await caja.fill(respuesta(1))
  await rectora.getByRole('button', { name: T.guardar }).click()
  await expect(rectora.getByText(T.guardado)).toBeVisible()
  await captura(rectora, 'r5-4-guardado')
  const antes = generaciones
  await rectora.reload()
  await esperarHidratacion(rectora)
  let recuperado = await aparece(rectora.getByText(T.recuperado), 8_000)
  // Hoy la recarga ofrece retomar el TP en una capa (CL1/CV2: «Tenés un trabajo práctico empezado»): «Seguir» no llama a la IA.
  const capaRetomar = rectora.getByTestId('retomar-trabajo-practico')
  if (!recuperado && (await aparece(capaRetomar, 8_000))) {
    anotar('r5: tras recargar aparece la capa «Tenés un trabajo práctico empezado»; se toca «Seguir»')
    await capaRetomar.getByRole('button').first().click()
    recuperado = await aparece(rectora.getByRole('textbox'), 20_000)
  }
  anotar(`r5: tras recargar (sin tocar nada), «${T.recuperado}» visible: ${recuperado}; vuelve a la pantalla de elegir qué practicar: ${await form.isVisible().catch(() => false)}`)
  await captura(rectora, 'r5-5-tras-recargar')
  if (!recuperado) {
    // En el portal la recarga vuelve a «Elegí qué practicar»: se vuelve a empezar el mismo TP y se espera el borrador.
    await form.getByRole('button', { name: 'Trabajo práctico', exact: true }).click()
    await form.getByLabel('Todo el programa', { exact: true }).uncheck()
    await form.getByRole('checkbox', { name: /^Unidad 1\b/ }).check()
    await form.getByRole('button', { name: 'Empezar el trabajo práctico' }).click()
    recuperado = await aparece(rectora.getByText(T.recuperado), 60_000)
    anotar(`r5: al volver a «Empezar el trabajo práctico», borrador recuperado: ${recuperado}; generaciones nuevas: ${generaciones - antes}`)
    await captura(rectora, 'r5-5-recuperado')
  }
  expect(recuperado).toBe(true)
  // Al retomar, el TP abre en la consigna donde había quedado (la que faltaba): se vuelve a la 1.ª para ver lo guardado.
  await rectora.getByRole('navigation', { name: T.nav }).getByRole('button').nth(0).click()
  await expect(rectora.getByRole('textbox')).toHaveValue(respuesta(1))
  expect(generaciones - antes).toBe(0)

  // Completa todas y entrega.
  for (let i = 1; i < total; i++) {
    await rectora.getByRole('navigation', { name: T.nav }).getByRole('button').nth(i).click()
    await rectora.getByRole('textbox').fill(respuesta(i + 1))
  }
  await captura(rectora, 'r5-6-completo')
  const t1 = Date.now()
  await rectora.getByRole('button', { name: T.entregar }).click()
  await rectora.getByRole('heading', { name: T.devolucion }).waitFor({ state: 'visible', timeout: 240_000 })
  medir('r5 · corregir el TP (Entregar -> devolución)', Date.now() - t1)
  await capturaCompleta(rectora, 'r5-7-devolucion')
  const dev = (await rectora.locator('main').innerText()).replace(/\s+/g, ' ')
  anotar(`r5: devolución: ${dev.slice(0, 500)}`)
  await sinDesborde(rectora, 'TP Rectora')
})
