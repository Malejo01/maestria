/**
 * EQC14.1 · Cargar al usarlo: el armador de varios temas, el buscador del docente, la demo y la campanita.
 *
 * El pedazo de código de cada cosa se reconoce por la definición de su módulo (el nombre del archivo cambia en cada
 * build). Se lo retiene o se lo corta y se mira qué ve la persona. Sin IA ni mails.
 *
 *   E2E_BASE=http://localhost:3400 npx playwright test e2e/eqc14-al-usarlo.spec.ts --workers=1
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { BUSCADOR_DE_LA_BARRA, CARGA_FALLIDA, CARGANDO, CUESTIONARIO_A_PANTALLA, CUENTA, PIEZA_QUE_NO_LLEGO, RECORRIDO, REPORTAR } from '../lib/textos'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

let sql: Sql
let suf = ''
let docentes: string[] = []
let alumnos: string[] = []
let contextos: BrowserContext[] = []
let errores: string[] = []

test.beforeEach(async () => {
  test.setTimeout(420_000)
  sql = await sqlDeStaging()
  suf = Date.now().toString(36)
  docentes = []
  alumnos = []
  contextos = []
  errores = []
})

test.afterEach(async () => {
  for (const c of contextos) await c.close().catch(() => {})
  for (const id of [...alumnos, ...docentes]) await sql`DELETE FROM feedback_reports WHERE user_id = ${id}`
  for (const id of docentes) await borrarTodo(sql, id, alumnos)
})

async function contextoNuevo(browser: Browser, ancho = 390) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: ancho < 800 ? 844 : 800 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(c)
  await sinPrimeraVez(c)
  await c.route('**/api/explain-error', (ruta) => ruta.abort())
  c.on('page', (p) => {
    p.on('pageerror', (error) => errores.push(`${p.url()}: ${error.message}`))
    p.on('console', (m) => {
      if (m.type() === 'error' && /hydrat|did not match/i.test(m.text())) errores.push(`${p.url()}: ${m.text().slice(0, 200)}`)
    })
  })
  return c
}

/** El pedazo que define un módulo: `pasar`, `retener` (hasta `soltar`) o `cortar`. */
async function pedazo(contexto: BrowserContext, modulo: string) {
  const marca = new RegExp(`\\[project\\]/${modulo.replace(/\./g, '\\.')} \\[app-client\\] \\(ecmascript\\)( <locals>)?",\\s*\\(\\(__turbopack_context__`)
  let abrir = () => {}
  const puerta = new Promise<void>((resolver) => {
    abrir = resolver
  })
  const estado = { modo: 'pasar' as 'pasar' | 'retener' | 'cortar', pedidos: 0, cortados: 0, soltar: () => { estado.modo = 'pasar'; abrir() } }
  await contexto.route(/\/_next\/.*\.js(\?|$)/, async (ruta) => {
    try {
      const respuesta = await ruta.fetch({ timeout: 90_000 })
      const cuerpo = await respuesta.text()
      if (!marca.test(cuerpo)) return await ruta.fulfill({ response: respuesta, body: cuerpo })
      estado.pedidos++
      if (estado.modo === 'cortar') {
        estado.cortados++
        return await ruta.abort('internetdisconnected')
      }
      if (estado.modo === 'retener') await puerta
      await ruta.fulfill({ response: respuesta, body: cuerpo })
    } catch {
      // La página se cerró o navegó con el pedido en el aire.
    }
  })
  return estado
}

async function pedir<T>(page: Page, ruta: string, data: object): Promise<T> {
  const r = await page.request.post(ruta, { data, timeout: 90_000 })
  expect(r.ok(), `${ruta}: ${r.status()} ${await r.text()}`).toBe(true)
  return (await r.json()) as T
}

const temas = [{ id: 't1', name: 'Sumas' }, { id: 't2', name: 'Restas' }, { id: 't3', name: 'Productos' }]
const preguntas = () => [1, 2, 3].map((n) => ({ id: `eqc14-q${n}-${suf}`, topic: 't1', topicName: 'Sumas', type: 'multiple_choice', question: `¿Cuánto es ${n} + ${n}?`, options: [`${n * 2}`, `${n * 2 + 1}`, `${n * 2 + 2}`, `${n * 2 + 3}`], correctAnswer: 0, explanation: 'Se suman.' }))

async function docenteNuevo(browser: Browser, ancho = 390, apodo = 'doc') {
  const id = `eqc14-${apodo}-${suf}`
  await crearDocente(sql, { id, nombre: 'eqc14 Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(id)
  const contexto = await contextoNuevo(browser, ancho)
  const page = await contexto.newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => {
    await b.click()
  })
  await entrarConId(page, id)
  return { id, contexto, page }
}

async function escenario(browser: Browser, ancho = 390) {
  const d = await docenteNuevo(browser, ancho)
  const materia = `eqc14 Matemática ${suf}`
  const { program } = await pedir<{ program: { id: number } }>(d.page, '/api/teacher/programs', {
    subjectName: materia,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(d.page, '/api/teacher/classrooms', { teacherProgramId: program.id, name: `eqc14 Curso ${suf}` })
  const titulo = `eqc14 Guía ${suf}`
  const { quiz } = await pedir<{ quiz: { id: number } }>(d.page, '/api/teacher/quizzes', {
    teacherProgramId: program.id, title: titulo, subjectName: materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: 3, questions: preguntas(),
  })
  await pedir(d.page, `/api/teacher/classrooms/${classroom.id}/assignments`, { teacherQuizId: quiz.id, maxAttempts: 2 })
  return { ...d, materia, titulo, grupoId: classroom.id, codigo: classroom.join_code, quizId: quiz.id }
}
type Escenario = Awaited<ReturnType<typeof escenario>>

async function alumno(browser: Browser, e: Escenario, nombre: string, cuenta: boolean) {
  const contexto = await contextoNuevo(browser)
  const completo = `eqc14 ${nombre} ${suf}`
  const page = await contexto.newPage()
  let id = ''
  if (cuenta) {
    id = `eqc14-al-${nombre.toLowerCase().replace(/\s+/g, '-')}-${suf}`
    await sql`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${completo}, 'ALUMNO', true, NOW(), NOW())`
    alumnos.push(id)
    await entrarConId(page, id)
  }
  const r = await contexto.request.post('/api/classrooms/join', { data: { code: e.codigo, displayName: completo }, timeout: 90_000 })
  expect(r.ok(), `unir: ${r.status()} ${await r.text()}`).toBe(true)
  if (!cuenta) {
    id = ((await (await contexto.request.get('/api/student/viewer', { timeout: 90_000 })).json()) as { id: string }).id
    alumnos.push(id)
  }
  return { id, contexto, page, nombre: completo }
}

async function ir(page: Page, ruta: string) {
  // Con un pedazo retenido, `load` y la red quieta no llegan nunca: no se los puede esperar.
  await page.goto(ruta, { timeout: 90_000, waitUntil: 'domcontentloaded' })
  await esperarHidratacion(page)
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {})
}

const caja = async (l: Locator) => {
  const r = await l.boundingBox()
  expect(r).not.toBeNull()
  return { x: Math.round(r!.x), y: Math.round(r!.y), w: Math.round(r!.width), h: Math.round(r!.height) }
}
const conFoco = (page: Page) => page.evaluate(() => {
  const e = document.activeElement as HTMLElement | null
  return e ? `${e.tagName}|${e.getAttribute('aria-label') ?? e.textContent?.trim().slice(0, 40)}` : ''
})
const captura = (page: Page, nombre: string) => page.screenshot({ path: `${carpetaDeCapturas('eqc/verif-eqc14')}/${nombre}.png` })

// ── a · Elegir varios temas ─────────────────────────────────────────────────────────────────────

const grupo = (page: Page, id: number) => contenido(page).locator(`[data-practica-grupo="${id}"]`)
const botonVarios = (page: Page, id: number) => grupo(page, id).getByRole('button', { name: /^(Elegir varios temas|Cerrar)/ })
const armado = (page: Page, id: number) => grupo(page, id).getByRole('heading', { level: 4, name: `eqc14 Matemática ${suf}`, exact: true })

for (const cuenta of [true, false]) {
  const quien = cuenta ? 'alumna' : 'invitado'

  test(`a1 · ${quien}: con el código retenido hay lugar reservado, sin salto y sin perder el foco`, async ({ browser }) => {
    const e = await escenario(browser)
    const a = await alumno(browser, e, cuenta ? 'Cuenta' : 'Invitado', cuenta)
    const codigo = await pedazo(a.contexto, 'components/subject-content.tsx')
    codigo.modo = 'retener'
    await ir(a.page, '/aulas')
    const boton = botonVarios(a.page, e.grupoId)
    await expect(boton).toBeVisible({ timeout: 90_000 })
    await boton.scrollIntoViewIfNeeded()
    await boton.focus()
    const antes = { boton: await caja(boton), y: await a.page.evaluate(() => scrollY) }
    await a.page.keyboard.press('Enter')

    const espera = grupo(a.page, e.grupoId).locator('[data-varios-temas-espera]')
    await expect(espera).toBeVisible()
    await expect(espera).toContainText(CARGANDO.practica)
    await expect(grupo(a.page, e.grupoId).getByRole('status').filter({ hasText: CARGANDO.practica })).toHaveCount(1)
    const reservado = await caja(espera)
    const esperando = { boton: await caja(boton), y: await a.page.evaluate(() => scrollY) }
    await captura(a.page, `varios-temas-espera-${quien}`)
    codigo.soltar()
    await expect(armado(a.page, e.grupoId)).toBeVisible({ timeout: 90_000 })
    await expect(espera).toHaveCount(0)
    const despues = { boton: await caja(boton), y: await a.page.evaluate(() => scrollY) }
    const contenidoH = (await caja(grupo(a.page, e.grupoId))).h
    console.log(`[eqc14 a1] ${quien}: pedidos ${codigo.pedidos}; reservado ${reservado.h}px; botón ${antes.boton.y}/${esperando.boton.y}/${despues.boton.y}; scroll ${antes.y}/${esperando.y}/${despues.y}; tarjeta ${contenidoH}px; foco ${await conFoco(a.page)}`)
    expect(codigo.pedidos).toBeGreaterThan(0)
    expect(reservado.h).toBeGreaterThanOrEqual(300)
    expect(Math.abs(esperando.boton.y - antes.boton.y), 'salto al abrir').toBeLessThanOrEqual(1)
    expect(Math.abs(despues.boton.y - antes.boton.y), 'salto al llegar').toBeLessThanOrEqual(1)
    await expect(boton).toBeFocused()
    await expect(boton).toHaveAttribute('aria-expanded', 'true')
    await captura(a.page, `varios-temas-llego-${quien}`)
    await sinViolacionesGraves(a.page, `varios temas ${quien}`)
    // Cerrar y volver a abrir: ya está, sin espera.
    await boton.press('Enter')
    await expect(armado(a.page, e.grupoId)).toHaveCount(0)
    await boton.press('Enter')
    await expect(armado(a.page, e.grupoId)).toBeVisible({ timeout: 2000 })
    expect(errores).toEqual([])
  })

  test(`a2 · ${quien}: con el código cortado, mensaje y «Reintentar», que al volver la red lo trae`, async ({ browser }) => {
    const e = await escenario(browser)
    const a = await alumno(browser, e, cuenta ? 'Cuenta' : 'Invitado', cuenta)
    const codigo = await pedazo(a.contexto, 'components/subject-content.tsx')
    codigo.modo = 'cortar'
    await ir(a.page, '/aulas')
    const boton = botonVarios(a.page, e.grupoId)
    await boton.focus()
    await a.page.keyboard.press('Enter')
    const reintentar = grupo(a.page, e.grupoId).getByRole('button', { name: 'Reintentar', exact: true })
    await expect(reintentar).toBeVisible({ timeout: 90_000 })
    await expect(grupo(a.page, e.grupoId)).toContainText(CARGA_FALLIDA.titulo(PIEZA_QUE_NO_LLEGO.temas))
    await expect(boton).toBeFocused()
    await captura(a.page, `varios-temas-cortado-${quien}`)
    await sinViolacionesGraves(a.page, `varios temas cortado ${quien}`)
    // Sin red todavía: reintentar vuelve a fallar y sigue ofreciendo reintentar.
    const antes = codigo.cortados
    await reintentar.focus()
    await a.page.keyboard.press('Enter')
    await expect(reintentar).toBeVisible({ timeout: 30_000 })
    console.log(`[eqc14 a2] ${quien}: cortados ${antes} → ${codigo.cortados}; foco tras reintentar sin red: ${await conFoco(a.page)}`)
    // Vuelve la red.
    codigo.modo = 'pasar'
    await reintentar.focus()
    await a.page.keyboard.press('Enter')
    await expect(armado(a.page, e.grupoId), `no llegó después de volver la red (pedidos ${codigo.pedidos})`).toBeVisible({ timeout: 45_000 })
    const dentro = await a.page.evaluate(() => !!document.activeElement?.closest('[data-practica-grupo]'))
    console.log(`[eqc14 a2] ${quien}: llegó; pedidos ${codigo.pedidos}; foco ${await conFoco(a.page)}`)
    expect(dentro, 'el foco queda en la tarjeta').toBe(true)
    expect(errores).toEqual([])
  })
}

// ── b · El buscador del docente ─────────────────────────────────────────────────────────────────

const BUSCADOR = 'components/caparazon/buscador-de-la-barra.tsx'
const banner = (page: Page) => page.getByRole('banner')
const campo = (page: Page) => banner(page).getByRole('combobox')
const enEspera = (page: Page) => banner(page).locator('[data-buscador-espera="barra"]')
const lupa = (page: Page) => banner(page).getByRole('button', { name: BUSCADOR_DE_LA_BARRA.abrir, exact: true })
const dialogoBuscar = (page: Page) => page.getByRole('dialog', { name: BUSCADOR_DE_LA_BARRA.titulo })

/** Los rectángulos de todo lo que se toca en la barra, y el de la barra. */
const rectangulos = (page: Page) => banner(page).evaluate((h) => {
  const r = (e: Element) => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round).join(',') }
  const filas = [`barra:${r(h)}`]
  h.querySelectorAll('a, button, input').forEach((e) => {
    if ((e as HTMLElement).offsetParent === null) return
    const nombre = e.getAttribute('data-buscador-espera') === 'barra' || e.getAttribute('role') === 'combobox' ? 'campo' : (e.getAttribute('aria-label') ?? e.textContent?.trim() ?? e.tagName)
    filas.push(`${nombre}:${r(e)}`)
  })
  return filas
})

async function inicioRetenido(e: Escenario, codigo: Awaited<ReturnType<typeof pedazo>>, modo: 'retener' | 'cortar' = 'retener') {
  codigo.modo = modo
  const page = await e.contexto.newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => { await b.click() })
  const antes = codigo.pedidos
  await ir(page, '/teacher')
  await expect.poll(() => codigo.pedidos, { timeout: 90_000 }).toBeGreaterThan(antes)
  await page.waitForTimeout(1500)
  return page
}

for (const ancho of [1280, 390]) {
  test(`b1 · a ${ancho}: la barra no salta, lo pedido antes se cumple al llegar y la búsqueda anda`, async ({ browser }) => {
    const e = await escenario(browser, ancho)
    const buscada = await alumno(browser, e, 'Buscada', false)
    const grande = ancho > 800

    // 1 · Sin tocar nada: la barra antes y después.
    let codigo = await pedazo(e.contexto, BUSCADOR)
    let page = await inicioRetenido(e, codigo)
    await expect(grande ? enEspera(page) : lupa(page)).toBeVisible()
    const antes = await rectangulos(page)
    await captura(page, `buscador-espera-${ancho}`)
    codigo.soltar()
    if (grande) await expect(campo(page)).toBeVisible({ timeout: 90_000 })
    else await expect(banner(page).locator('[data-buscador-espera]')).toHaveCount(0, { timeout: 90_000 })
    await page.waitForTimeout(800)
    const despues = await rectangulos(page)
    console.log(`[eqc14 b1] ${ancho} antes   ${antes.join(' | ')}\n[eqc14 b1] ${ancho} después ${despues.join(' | ')}`)
    expect.soft(despues, `${ancho}: la barra no salta`).toEqual(antes)

    // La búsqueda anda.
    if (!grande) await lupa(page).click()
    const entrada = grande ? campo(page) : dialogoBuscar(page).getByRole('combobox')
    await entrada.fill('Buscada')
    const opcion = page.getByRole('option', { name: new RegExp(buscada.nombre) })
    await expect(opcion).toBeVisible({ timeout: 60_000 })
    await captura(page, `buscador-resultado-${ancho}`)
    await sinViolacionesGraves(page, `buscador ${ancho}`)
    await entrada.press('ArrowDown')
    await entrada.press('Enter')
    await expect(page).toHaveURL(/alumno|seccion/, { timeout: 60_000 })
    console.log(`[eqc14 b1] ${ancho} elegir lleva a ${new URL(page.url()).search}`)
    await page.close()

    // 2 · «/» antes de que llegue.
    const nuevoCodigo = async () => {
      await e.contexto.unroute(/\/_next\/.*\.js(\?|$)/)
      return pedazo(e.contexto, BUSCADOR)
    }
    codigo = await nuevoCodigo()
    page = await inicioRetenido(e, codigo)
    await page.keyboard.press('/')
    codigo.soltar()
    const destino = grande ? campo(page) : dialogoBuscar(page).getByRole('combobox')
    await expect(destino, '«/» antes de llegar').toBeFocused({ timeout: 90_000 })
    expect(await destino.inputValue(), 'la barra no queda escrita').toBe('')
    await page.close()

    // 3 · Un toque antes de que llegue (en la lupa; a 1280, en el campo en espera).
    codigo = await nuevoCodigo()
    page = await inicioRetenido(e, codigo)
    await (grande ? enEspera(page) : lupa(page)).click()
    if (!grande) await expect(page.getByRole('status').filter({ hasText: CARGANDO.pantalla })).toHaveCount(1)
    codigo.soltar()
    await expect(grande ? campo(page) : dialogoBuscar(page).getByRole('combobox'), 'el toque antes de llegar').toBeFocused({ timeout: 90_000 })
    await page.close()

    // 4 · Con el foco puesto (sin activar), lo conserva al cambiar por el de verdad.
    codigo = await nuevoCodigo()
    page = await inicioRetenido(e, codigo)
    await (grande ? enEspera(page) : lupa(page)).focus()
    codigo.soltar()
    if (grande) await expect(campo(page)).toBeFocused({ timeout: 90_000 })
    else {
      await expect(banner(page).locator('[data-buscador-espera]')).toHaveCount(0, { timeout: 90_000 })
      await expect(lupa(page), 'el foco sigue en la lupa').toBeFocused()
      await expect(dialogoBuscar(page)).toHaveCount(0)
    }
    await page.close()

    // 5 · Sin red: avisa, y al volver la red un toque lo trae.
    codigo = await nuevoCodigo()
    page = await inicioRetenido(e, codigo, 'cortar')
    await (grande ? enEspera(page) : lupa(page)).click()
    await expect(page.getByText(CARGA_FALLIDA.titulo(PIEZA_QUE_NO_LLEGO.buscador)).first()).toBeVisible({ timeout: 30_000 })
    await captura(page, `buscador-cortado-${ancho}`)
    codigo.modo = 'pasar'
    await (grande ? enEspera(page) : lupa(page)).click()
    await expect(grande ? campo(page) : dialogoBuscar(page).getByRole('combobox'), 'reintentar con la red de vuelta').toBeFocused({ timeout: 45_000 })
    expect(errores).toEqual([])
  })

  test(`b2 · a ${ancho}: con un diálogo o un cuestionario abierto, «/» no hace nada`, async ({ browser }) => {
    const e = await escenario(browser, ancho)
    const codigo = await pedazo(e.contexto, BUSCADOR)
    const page = await inicioRetenido(e, codigo)
    const sinBusqueda = async (cuando: string, capa: Locator) => {
      await capa.evaluate((d) => (d as HTMLElement).focus())
      await page.keyboard.press('/')
      await page.waitForTimeout(500)
      await expect(dialogoBuscar(page), cuando).toHaveCount(0)
      await expect(capa, cuando).toBeVisible()
    }
    // Diálogo, con el código sin llegar.
    await page.getByRole('button', { name: REPORTAR.abrir }).click()
    const reporte = page.getByRole('dialog').filter({ has: page.getByRole('button', { name: 'Enviar reporte', exact: true }) })
    await expect(reporte).toBeVisible()
    await sinBusqueda('diálogo, antes de llegar', reporte)
    codigo.soltar()
    await page.waitForTimeout(3000)
    await expect(dialogoBuscar(page), 'no se abre solo al llegar').toHaveCount(0)
    await expect(reporte).toBeVisible()
    // Diálogo, con el código ya llegado.
    await sinBusqueda('diálogo, ya llegado', reporte)
    await page.keyboard.press('Escape')
    await expect(reporte).toHaveCount(0)

    // Cuestionario a pantalla completa (la vista previa de la tarea).
    await ir(page, '/teacher?seccion=tareas')
    await contenido(page).getByRole('button', { name: new RegExp(`^Más acciones de ${e.titulo}`) }).click({ timeout: 90_000 })
    await page.getByRole('menuitem', { name: 'Ver como alumno' }).click()
    const cuestionario = page.getByRole('dialog', { name: CUESTIONARIO_A_PANTALLA.etiqueta })
    await expect(cuestionario.getByRole('radio').first()).toBeVisible({ timeout: 90_000 })
    await sinBusqueda('cuestionario', cuestionario)
    const enElCampo = await page.evaluate(() => document.activeElement?.getAttribute('role') === 'combobox')
    expect(enElCampo, 'el foco no se fue al buscador').toBe(false)
    expect(errores).toEqual([])
  })
}

// ── c · «Ver la demo» ───────────────────────────────────────────────────────────────────────────

for (const ancho of [1280, 390]) {
  test(`c · a ${ancho}: «Ver la demo» desde el menú de la cuenta arranca y aparece el globo`, async ({ browser }) => {
    const d = await docenteNuevo(browser, ancho, 'demo')
    let generaciones = 0
    await d.contexto.route('**/api/generate-quiz', async (ruta) => {
      generaciones++
      await ruta.abort()
    })
    const [{ max: usoAntes }] = (await sql`SELECT COALESCE(MAX(id), 0) AS max FROM ai_usage_log`) as { max: number }[]
    try {
      // Desde una pantalla que no es el inicio: ahí el código de la demo no está todavía.
      await ir(d.page, '/teacher?seccion=alumnos')
      await d.page.getByRole('button', { name: new RegExp(`^(${CUENTA.abrirMenu}|.*${CUENTA.abrirMenu}.*)$`) }).click()
      await d.page.getByRole('menuitem', { name: /Ver la demo/ }).click()
      const globo = d.page.getByRole('dialog', { name: RECORRIDO.etiquetaDelGlobo })
      await expect(globo).toBeVisible({ timeout: 90_000 })
      await expect(globo).toHaveAttribute('data-recorrido-globo', 'hallado', { timeout: 30_000 })
      console.log(`[eqc14 c] ${ancho}: ${(await globo.innerText()).replace(/\n+/g, ' / ')}`)
      await captura(d.page, `demo-globo-${ancho}`)
      await sinViolacionesGraves(d.page, `demo ${ancho}`)
      expect(generaciones).toBe(0)
      expect((await sql`SELECT id FROM ai_usage_log WHERE id > ${usoAntes} AND user_id = ${d.id}`).length).toBe(0)
      expect(errores).toEqual([])
    } finally {
      const r = await d.page.request.delete('/api/teacher/ejemplo', { timeout: 90_000 })
      console.log(`[eqc14 c] ${ancho}: borrar el ejemplo ${r.status()}`)
      expect((await sql`SELECT id FROM teacher_programs WHERE user_id = ${d.id} AND ejemplo = TRUE`).length, 'ejemplo borrado').toBe(0)
    }
  })
}

// ── d · La campanita ────────────────────────────────────────────────────────────────────────────

async function revisarCampanita(page: Page, quien: string) {
  await banner(page).getByRole('button', { name: /^Avisos/ }).click({ timeout: 60_000 })
  const panel = page.getByRole('dialog', { name: 'Avisos' })
  await expect(panel.getByRole('heading').first()).toBeVisible({ timeout: 60_000 })
  const titulos = await panel.getByRole('heading').evaluateAll((hs) => hs.map((h) => `${h.tagName} ${h.textContent?.trim()}`))
  const todos = await page.locator('h1, h2, h3, h4, h5, h6').evaluateAll((hs) => hs.map((h) => h.tagName))
  console.log(`[eqc14 d] ${quien}: panel ${JSON.stringify(titulos)}; página ${todos.join(' ')}`)
  expect(titulos.every((t) => t.startsWith('H2 ')), `${quien}: los días son h2`).toBe(true)
  const { violations } = await new AxeBuilder({ page }).withRules(['heading-order', 'page-has-heading-one', 'empty-heading']).exclude('nextjs-portal').analyze()
  expect.soft(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 100)).join(' | ')}`), `${quien}: orden de encabezados`).toEqual([])
  await sinViolacionesGraves(page, `campanita ${quien}`)
  await captura(page, `campanita-${quien}`)
}

test('d · la campanita de la docente y de la alumna: días en h2, axe y orden de encabezados', async ({ browser }) => {
  const e = await escenario(browser, 1280)
  const vieja = await alumno(browser, e, 'Anterior', false)
  await sql`UPDATE classroom_members SET joined_at = NOW() - INTERVAL '2 days' WHERE classroom_id = ${e.grupoId} AND user_id = ${vieja.id}`
  const a = await alumno(browser, e, 'Cuenta', true)
  await pedir(a.page, '/api/feedback', { description: `eqc14 reporte ${suf}`, pathname: '/aulas', teacherQuizId: e.quizId, classroomId: e.grupoId, questionIndex: 0 })

  await ir(e.page, '/teacher')
  await revisarCampanita(e.page, 'docente-1280')
  await e.page.setViewportSize({ width: 390, height: 844 })
  await ir(e.page, '/teacher?seccion=tareas')
  await revisarCampanita(e.page, 'docente-390')
  await ir(a.page, '/aulas')
  await revisarCampanita(a.page, 'alumna-390')
  expect(errores).toEqual([])
})

// ── e · Contra el build de producción ───────────────────────────────────────────────────────────
//
//   node scripts/qa/prod-contra-staging.mjs --puerto=3500 --sin-ia
//   E2E_BASE=http://localhost:3400 EQC14_BUILD=http://localhost:3500 npx playwright test e2e/eqc14-al-usarlo.spec.ts --workers=1 -g "build"

const BUILD = process.env.EQC14_BUILD ?? ''

/** El mismo celular en el build: la sesión se firmó en el servidor de desarrollo y la cookie vale para `localhost`. */
async function enElBuild(browser: Browser, origen: BrowserContext, opciones: { serviceWorkers: 'allow' | 'block'; sinAdelantar?: boolean }) {
  const c = await browser.newContext({
    baseURL: BUILD, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires',
    serviceWorkers: opciones.serviceWorkers, storageState: await origen.storageState(),
  })
  contextos.push(c)
  await sinPrimeraVez(c)
  // Con el ahorro de datos, el armador no se adelanta: se pide recién al tocarlo.
  if (opciones.sinAdelantar) await c.addInitScript(() => Object.defineProperty(navigator, 'connection', { get: () => ({ saveData: true }) }))
  const page = await c.newPage()
  page.on('pageerror', (error) => errores.push(`${page.url()}: ${error.message}`))
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => { await b.click() })
  return { c, page }
}

const sinRecargar = (page: Page) => page.evaluate(() => (window as unknown as { __marca?: number }).__marca === 1)
const marcar = (page: Page) => page.evaluate(() => { (window as unknown as { __marca: number }).__marca = 1 })
const nombre = (url: string) => url.split('/').pop()!

test.describe('build', () => {
  test.skip(!BUILD, 'Falta EQC14_BUILD: la dirección del build de producción contra staging')

  test('build · varios temas: con el pedazo cortado y la red de vuelta, «Reintentar» lo trae sin recargar', async ({ browser }) => {
    const e = await escenario(browser)
    const a = await alumno(browser, e, 'Cuenta', true)
    const { c, page } = await enElBuild(browser, a.contexto, { serviceWorkers: 'block' })
    // Qué pedazos pide el botón: se mira en otro celular, con el adelanto apagado.
    const mirador = await enElBuild(browser, a.contexto, { serviceWorkers: 'block', sinAdelantar: true })
    await ir(mirador.page, '/aulas')
    await expect(botonVarios(mirador.page, e.grupoId)).toBeVisible({ timeout: 60_000 })
    await mirador.page.waitForTimeout(3000)
    const delBoton = new Set<string>()
    mirador.page.on('request', (r) => { if (/\/_next\/static\/.*\.js/.test(r.url())) delBoton.add(nombre(r.url())) })
    await botonVarios(mirador.page, e.grupoId).click()
    await expect(armado(mirador.page, e.grupoId)).toBeVisible({ timeout: 45_000 })
    await mirador.c.close()
    console.log(`[eqc14 build] varios temas: el botón pide ${[...delBoton].join(', ')}`)
    expect(delBoton.size).toBeGreaterThan(0)

    let cortar = true
    const cortados: string[] = []
    const despues: string[] = []
    await c.route(/\/_next\/static\/.*\.js(\?|$)/, async (ruta) => {
      const n = nombre(ruta.request().url())
      if (delBoton.has(n)) {
        if (cortar) {
          cortados.push(n)
          return ruta.abort('internetdisconnected')
        }
        despues.push(n)
      }
      await ruta.continue()
    })
    await ir(page, '/aulas')
    await marcar(page)
    const boton = botonVarios(page, e.grupoId)
    await boton.click({ timeout: 60_000 })
    const reintentar = grupo(page, e.grupoId).getByRole('button', { name: 'Reintentar', exact: true })
    await expect(reintentar).toBeVisible({ timeout: 45_000 })
    cortar = false
    await reintentar.click()
    console.log(`[eqc14 build] varios temas: cortados ${[...new Set(cortados)].join(', ')}`)
    await expect(armado(page, e.grupoId), 'el segundo intento lo trae').toBeVisible({ timeout: 45_000 })
    console.log(`[eqc14 build] varios temas: pedidos de nuevo ${[...new Set(despues)].join(', ')}`)
    expect(cortados.length).toBeGreaterThan(0)
    expect(await sinRecargar(page), 'sin recargar la página').toBe(true)
    expect(errores).toEqual([])
  })

  test('build · varios temas: sin red del todo y volviendo, «Reintentar» lo trae', async ({ browser }) => {
    const e = await escenario(browser)
    const a = await alumno(browser, e, 'Invitado', false)
    const { c, page } = await enElBuild(browser, a.contexto, { serviceWorkers: 'allow', sinAdelantar: true })
    await ir(page, '/aulas')
    const boton = botonVarios(page, e.grupoId)
    await expect(boton).toBeVisible({ timeout: 60_000 })
    await page.waitForTimeout(3000)
    const conServiceWorker = await page.evaluate(() => !!navigator.serviceWorker.controller)
    await marcar(page)
    await c.setOffline(true)
    await boton.click()
    const reintentar = grupo(page, e.grupoId).getByRole('button', { name: 'Reintentar', exact: true })
    await expect(reintentar).toBeVisible({ timeout: 45_000 })
    await reintentar.click()
    await expect(reintentar, 'sin red sigue ofreciendo reintentar').toBeVisible({ timeout: 30_000 })
    await captura(page, 'build-sin-red')
    await c.setOffline(false)
    await reintentar.click()
    await expect(armado(page, e.grupoId), 'al volver la red lo trae').toBeVisible({ timeout: 45_000 })
    console.log(`[eqc14 build] sin red: service worker al mando ${conServiceWorker}`)
    expect(await sinRecargar(page), 'sin recargar la página').toBe(true)
    expect(errores).toEqual([])
  })

  for (const comoSeCorta of ['pedazo cortado', 'sin red'] as const) {
    test(`build · buscador, ${comoSeCorta}: el segundo toque lo trae sin recargar`, async ({ browser }) => {
      const e = await docenteNuevo(browser)
      const { c, page } = await enElBuild(browser, e.contexto, { serviceWorkers: comoSeCorta === 'sin red' ? 'allow' : 'block' })
      let cortar = true
      let soltar = () => {}
      const puerta = new Promise<void>((resolver) => { soltar = resolver })
      const pedidos: string[] = []
      let suyo = ''
      await c.route(/\/_next\/static\/.*\.js(\?|$)/, async (ruta) => {
        try {
          const r = await ruta.fetch()
          const cuerpo = await r.text()
          // El de verdad: tiene el cuadro de búsqueda y no es el que espera.
          if (!cuerpo.includes('data-lupa-del-buscador') || !cuerpo.includes('combobox') || cuerpo.includes('data-buscador-espera')) return await ruta.fulfill({ response: r, body: cuerpo })
          suyo = nombre(ruta.request().url())
          pedidos.push(cortar ? 'cortado' : 'entregado')
          if (!cortar) return await ruta.fulfill({ response: r, body: cuerpo })
          if (comoSeCorta === 'pedazo cortado') return await ruta.abort('internetdisconnected')
          await puerta
          return await ruta.abort('internetdisconnected')
        } catch {
          // La página se cerró con el pedido en el aire.
        }
      })
      await ir(page, '/teacher')
      await expect.poll(() => pedidos.length, { timeout: 60_000, message: 'no se reconoció el pedazo del buscador' }).toBeGreaterThan(0)
      await page.waitForTimeout(2000)
      await marcar(page)
      const aviso = page.getByText(CARGA_FALLIDA.titulo(PIEZA_QUE_NO_LLEGO.buscador)).first()
      if (comoSeCorta === 'sin red') {
        await c.setOffline(true)
        await lupa(page).click()
        soltar()
      } else await lupa(page).click()
      await expect(aviso).toBeVisible({ timeout: 45_000 })
      cortar = false
      await c.setOffline(false)
      await lupa(page).click()
      await expect(dialogoBuscar(page).getByRole('combobox'), 'el segundo intento lo trae').toBeVisible({ timeout: 45_000 })
      console.log(`[eqc14 build] buscador ${comoSeCorta}: ${suyo} → ${pedidos.join(', ')}`)
      expect(pedidos, 'se volvió a pedir').toContain('entregado')
      expect(await sinRecargar(page), 'sin recargar la página').toBe(true)
      expect(errores).toEqual([])
    })
  }
})
