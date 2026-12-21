import { mkdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { PORTAL } from '../lib/textos'
import { entrarConId, preguntasSimuladas, responderUna, sqlDeStaging } from './ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { carpetaDeCapturas } from './capturas'

/**
 * Tanda BV · e2e del portal del instituto (`/i/instituto-demo`), con la IA SIMULADA (USD 0).
 *
 *   1. Portada a 390 × 844: h1, carreras, buscador (9 > 8), el borrador no se ve, «álgebra» filtra.
 *   2. Entrar sin cuenta: tocar una materia -> «¿Cómo te llamás?» con el foco en el campo -> nombre -> `/autodidacta/<id>`
 *      con «Volver a Instituto Demo» y «Elegí qué practicar» antes del diagnóstico; sin pase, plan, compartir,
 *      simulacro ni pedido de pago o de cuenta.
 *   3. Practicar (IA interceptada): todo el programa y una unidad, cuestionarios de 5 preguntas, hasta el resultado.
 *      Mide (y logea) el tiempo desde tocar la materia hasta la primera pregunta.
 *   4. Volver a la portada: «Hola, {nombre}» y «¿No sos vos? Empezar de nuevo»; otra materia no pide el nombre otra vez.
 *   5. Invitado en `/autodidacta` exacto -> `/i/instituto-demo`.
 *   6. IDOR: `POST /api/i/instituto-demo/materias` con el borrador y con un slug inexistente: dos 404 iguales.
 *   7. Escritorio 1280 × 800: la portada sin desborde horizontal.
 *   8. Vista docente de ejemplo (necesita BV_ADMIN_ID: un usuario de staging con el email en ADMIN_EMAILS del dev server).
 *
 *   npx playwright test e2e/bv-portal.spec.ts --workers=1        (con `npm run dev:staging` y MAESTRIA_PORTAL_INSTITUCION=1)
 *   BV_ADMIN_ID=<id> npx playwright test e2e/bv-portal.spec.ts --workers=1     (suma el test 8)
 *
 * Datos: el instituto sembrado por `scripts/seed-staging-instituto-demo.ts` (ficticio). El invitado se llama «Rectora Prueba BV …»
 * y se borra (con sus materias) en el `afterAll`, aunque falle un caso. Nada se dispara contra la IA: `/api/generate-quiz` y
 * `/api/autodidacta/*\/trabajo-practico` se interceptan; si algo llega a una ruta de IA sin simular, se anota y se aborta.
 *
 * Los textos están copiados de `lib/textos.ts` (PORTAL, PORTAL_MATERIA, SEGUIMIENTO_EJEMPLO, AUTODIDACTA.practicar) como literales:
 * así el spec compila y corre aunque el bloque cambie de lugar; si un texto cambia, falla acá y se actualiza este objeto.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const SLUG = 'instituto-demo'
const DIR = carpetaDeCapturas('bv-e2e')
const SUFIJO = Date.now().toString(36)
const NOMBRE = `Rectora Prueba BV ${SUFIJO}`
const PRIMER_NOMBRE = 'Rectora'
const ADMIN_ID = process.env.BV_ADMIN_ID ?? process.env.BR1_ADMIN_ID ?? ''

const T = {
  instituto: 'Instituto Demo',
  carreras: ['Profesorado de Educación Primaria (ficticio)', 'Profesorado de Matemática (ficticio)'],
  buscador: 'Buscá tu materia',
  sinCuenta: 'Practicá con los programas de tus materias. No hace falta cuenta.',
  dialogo: '¿Cómo te llamás?',
  campo: 'Tu nombre',
  volver: 'Volver a Instituto Demo',
  practicar: 'Elegí qué practicar',
  diagnostico: '¿Querés saber por dónde empezar?',
  hola: `Hola, ${PRIMER_NOMBRE}`,
  noSoy: PORTAL.portada.noSoy,
  todo: 'Todo el programa',
  unidad: 'Una unidad',
  cinco: '5 preguntas',
  generar5: 'Generar 5 preguntas',
  cartel: 'Así vas a ver a tus alumnos. Los nombres y los números son inventados.',
}
const PUBLICADAS = [
  'Didáctica de la Matemática',
  'Alfabetización Inicial',
  'Psicología Educacional',
  'Ciencias Sociales y su Didáctica',
  'Historia de la Educación Argentina',
  'Análisis Matemático I',
  'Álgebra y Geometría Analítica',
  'Probabilidad y Estadística',
  'Sujetos de la Educación',
]
const BORRADOR = 'demoborrad'
/** Lo que un invitado del portal NO tiene que ver en la materia (pase, plan, compartir, simulacro, cobro, pedido de cuenta). */
const PROHIBIDO = /\b(pase|plan|compartir con tu profe|simulacro|precio|pagar|suscripci[oó]n|mercadopago|crear (tu )?cuenta|registrate)\b/i

/** Las rutas con un modelo detrás: sin simulación se anotan y NO llegan al servidor. */
const sinSimular: string[] = []
const pedidosDeQuiz: { teacherProgramId?: number; questionCount?: number; topics?: unknown[] }[] = []

let sql: Awaited<ReturnType<typeof sqlDeStaging>> | undefined
let contexto: BrowserContext
let page: Page
let materiaId = 0

async function simularIA(p: Page) {
  await p.route('**/api/generate-quiz', async (ruta) => {
    const pedido = ruta.request().postDataJSON() as { questionCount?: number; teacherProgramId?: number; topics?: unknown[] } | null
    pedidosDeQuiz.push({ teacherProgramId: pedido?.teacherProgramId, questionCount: pedido?.questionCount, topics: pedido?.topics })
    await ruta.fulfill({ json: { questions: preguntasSimuladas(Number(pedido?.questionCount) || 5) } })
  })
  // El TP: la forma real es { consignas, firma, emitidoEn } (generar) y { correcciones, porTema } (corregir). Sin consignas válidas
  // firmadas por el servidor no se puede corregir, así que acá solo se bloquea y se anota: ningún test de este spec abre el TP.
  await p.route('**/api/autodidacta/*/trabajo-practico', async (ruta) => {
    sinSimular.push(`${ruta.request().method()} ${new URL(ruta.request().url()).pathname}`)
    await ruta.abort('blockedbyclient')
  })
}

async function sinDesborde(p: Page) {
  const { ancho, visible } = await p.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect(ancho, `scrollWidth ${ancho} > clientWidth ${visible}: hay desborde horizontal`).toBeLessThanOrEqual(visible)
}

async function captura(p: Page, nombre: string, completa = false) {
  await p.screenshot({ path: `${DIR}/${nombre}.png`, fullPage: completa })
}

const ANIO = /^(\d\.(er|º) año|Otras materias)$/
const botonDeCarrera = (p: Page, c: string) => p.getByRole('button', { name: new RegExp(c.replace(/[()]/g, '\\$&')) })
const volverA = (p: Page, destino: 'carrera' | 'anio') => p.getByRole('button', { name: destino === 'carrera' ? 'Volver a elegir la carrera' : 'Volver a elegir el año' })

/**
 * BW1: la portada va por pasos (carrera → año → materias). Recorre todos los pasos desde el de la carrera y devuelve las materias
 * que se ven. Si `hasta` está, se queda en el año donde aparece esa materia y devuelve apenas la encuentra.
 */
async function recorrerPasos(p: Page, hasta?: string): Promise<string[]> {
  const vistas: string[] = []
  for (const c of T.carreras) {
    await botonDeCarrera(p, c).click()
    const cuantos = await p.getByRole('button', { name: ANIO }).count()
    for (let i = 0; i < cuantos; i++) {
      await p.getByRole('button', { name: ANIO }).nth(i).click()
      await expect(volverA(p, 'anio')).toBeVisible()
      if (hasta && (await tarjeta(p, hasta).count())) return [hasta]
      for (const m of PUBLICADAS) if (await tarjeta(p, m).count()) vistas.push(m)
      await expect(p.getByText(/borrador/i), 'el borrador NO debe verse').toHaveCount(0)
      await expect(p.locator(`[href*="${BORRADOR}"], [data-slug="${BORRADOR}"]`)).toHaveCount(0)
      await volverA(p, 'anio').click()
    }
    await volverA(p, 'carrera').click()
  }
  return vistas
}

/** Desde el paso de la carrera, llega al año de la materia (para tocar su tarjeta). */
async function llegarA(p: Page, materia: string) {
  const [encontrada] = await recorrerPasos(p, materia)
  expect(encontrada, `la materia «${materia}» no aparece en ningún año`).toBe(materia)
}

const tarjeta = (p: Page, nombre: string) => p.getByRole('button', { name: new RegExp(`^${nombre}`) })

test.beforeAll(async ({ browser }) => {
  mkdirSync(DIR, { recursive: true })
  sql = await sqlDeStaging().catch(() => undefined)
  // Un contexto SIN cookies: la persona que llega al link por primera vez.
  contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  page = await contexto.newPage()
  await simularIA(page)
})

/** Red de seguridad: borra al invitado de la corrida y sus materias, también si un caso falló (mejor esfuerzo). */
test.afterAll(async () => {
  try {
    if (sql) {
      const filas = (await sql`SELECT id FROM users WHERE name = ${NOMBRE} AND is_guest = TRUE`) as { id: string }[]
      for (const { id } of filas) {
        await sql`DELETE FROM teacher_programs WHERE user_id = ${id} AND personal = TRUE`.catch((e) => console.log('[bv-portal] limpieza de materias:', String(e).slice(0, 120)))
        await sql`DELETE FROM users WHERE id = ${id} AND is_guest = TRUE`.catch((e) => console.log('[bv-portal] limpieza del invitado:', String(e).slice(0, 120)))
      }
    }
  } finally {
    if (sinSimular.length) console.log('[bv-portal] rutas de IA sin simular que se intentaron:', sinSimular.join(', '))
    await contexto?.close()
  }
})

test('1 · portada a 390: carreras, año y materias por pasos, sin borrador', async () => {
  const respuesta = await page.goto(`/i/${SLUG}`)
  expect(respuesta?.status(), 'la portada devolvió 404: falta MAESTRIA_PORTAL_INSTITUCION=1, la migración 074 o el seed del instituto').toBe(200)
  await esperarHidratacion(page)

  await expect(page.getByRole('heading', { level: 1, name: T.instituto })).toBeVisible()
  await expect(page.getByText(T.sinCuenta)).toBeVisible()
  for (const c of T.carreras) await expect(page.getByRole('button', { name: new RegExp(c.replace(/[()]/g, '\\$&')) })).toBeVisible()
  // Sin pedir nombre ni cuenta al ver la portada.
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await captura(page, '01-portada-390')

  // BW1: el buscador aparece solo con más de 8 materias en un mismo año; el link para pedir una materia está siempre.
  await expect(page.getByRole('searchbox', { name: T.buscador })).toHaveCount(0)
  await expect(page.getByRole('link', { name: '¿Tu materia no está? Avisanos y la subimos' })).toBeVisible()

  const vistas = await recorrerPasos(page)
  for (const m of PUBLICADAS) expect(vistas, m).toContain(m)
  await captura(page, '02-portada-por-pasos-390', true)
  await sinDesborde(page)
})

test('2 · entrar sin cuenta: nombre -> materia en modo portal, sin pase ni plan', async () => {
  await page.goto(`/i/${SLUG}`)
  await esperarHidratacion(page)
  await llegarA(page, 'Didáctica de la Matemática')

  const t0 = Date.now()
  await tarjeta(page, 'Didáctica de la Matemática').click()

  const dialogo = page.getByRole('dialog')
  await expect(dialogo.getByText(T.dialogo)).toBeVisible()
  await expect(dialogo.getByLabel(T.campo, { exact: true })).toBeFocused()
  await captura(page, '04-nombre-390')

  // Vacío: avisa y no entra.
  await dialogo.getByRole('button', { name: /^Entrar a / }).click()
  await expect(dialogo.getByText('Escribí tu nombre para seguir.')).toBeVisible()

  await dialogo.getByLabel(T.campo, { exact: true }).fill(NOMBRE)
  await dialogo.getByRole('button', { name: 'Entrar a Didáctica de la Matemática' }).click()
  await page.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
  materiaId = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
  const hastaLaMateria = Date.now() - t0

  await expect(page.getByRole('link', { name: T.volver })).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Didáctica de la Matemática')
  const practicar = page.getByRole('heading', { name: T.practicar })
  await expect(practicar).toBeVisible()
  // «Elegí qué practicar» va ANTES que la tarjeta opcional del diagnóstico.
  const diag = page.getByRole('heading', { name: T.diagnostico })
  await expect(diag).toBeVisible()
  const [yPracticar, yDiag] = [(await practicar.boundingBox())!.y, (await diag.boundingBox())!.y]
  expect(yPracticar, 'Elegí qué practicar tiene que estar arriba del diagnóstico').toBeLessThan(yDiag)
  await captura(page, '05-materia-390')

  // Nada de pase, plan, compartir, simulacro, cobro ni pedido de cuenta (el banner de Google recién aparece tras la primera práctica).
  const cuerpo = (await page.locator('main').innerText()).replace(/Guardá tu progreso con Google/g, '')
  expect(cuerpo.match(PROHIBIDO)?.[0] ?? null, 'texto de pase/plan/compartir/simulacro/cobro en la materia del portal').toBeNull()
  await expect(page.getByRole('button', { name: /compartir|pase|simulacro|archivar|cambiar (el )?nombre/i })).toHaveCount(0)

  test.info().annotations.push({ type: 'tiempo', description: `tocar la materia -> pantalla de la materia: ${hastaLaMateria} ms` })
  console.log(`[bv-portal] tocar la materia (con nombre) -> /autodidacta/${materiaId}: ${hastaLaMateria} ms`)
})

test('3 · practicar con IA interceptada: todo el programa y una unidad, 5 preguntas', async () => {
  expect(materiaId, 'depende del test 2').toBeGreaterThan(0)
  await page.goto(`/autodidacta/${materiaId}`)
  await esperarHidratacion(page)
  await expect(page.getByRole('heading', { name: T.practicar })).toBeVisible()

  // 1) Todo el programa (BW2: la casilla viene tildada en el portal), cuestionario, 5 preguntas.
  await expect(page.getByRole('checkbox', { name: T.todo })).toBeChecked()
  await page.getByRole('button', { name: 'Cuestionario', exact: true }).click()
  await page.getByRole('button', { name: T.cinco, exact: true }).click()
  const t0 = Date.now()
  await page.getByRole('button', { name: T.generar5, exact: true }).click()
  await page.getByRole('radio').first().waitFor({ state: 'visible', timeout: 30_000 })
  const hastaLaPregunta = Date.now() - t0
  await captura(page, '06-pregunta-390')
  for (let i = 0; i < 5; i++) await responderUna(page)
  // El resultado: ya no hay opciones y se puede volver (el texto exacto de la pantalla de resultado lo fija el motor del cuestionario).
  await expect(page.getByRole('radio')).toHaveCount(0, { timeout: 20_000 })
  await expect(page.getByRole('link', { name: /^Volver a / }).first()).toBeVisible()
  await captura(page, '07-resultado-todo-390', true)
  test.info().annotations.push({ type: 'tiempo', description: `Generar -> primera pregunta (IA interceptada): ${hastaLaPregunta} ms` })
  console.log(`[bv-portal] tocar «Generar» -> primera pregunta (IA interceptada): ${hastaLaPregunta} ms`)

  // 2) Una unidad.
  await page.goto(`/autodidacta/${materiaId}`)
  await esperarHidratacion(page)
  await page.getByRole('checkbox', { name: T.todo }).uncheck()
  await page.getByRole('checkbox').nth(1).check() // la primera unidad (el 0 es «Todo el programa»)
  await page.getByRole('button', { name: T.cinco, exact: true }).click()
  await page.getByRole('button', { name: T.generar5, exact: true }).click()
  await page.getByRole('radio').first().waitFor({ state: 'visible', timeout: 30_000 })
  for (let i = 0; i < 5; i++) await responderUna(page)
  await expect(page.getByRole('radio')).toHaveCount(0, { timeout: 20_000 })
  await captura(page, '08-resultado-unidad-390', true)

  // Los dos pedidos: de esta materia, de 5 preguntas, y el de la unidad con menos temas que el de todo el programa.
  expect(pedidosDeQuiz.length).toBeGreaterThanOrEqual(2)
  const [todo, unidad] = pedidosDeQuiz.slice(-2)
  expect(todo.teacherProgramId).toBe(materiaId)
  expect(unidad.teacherProgramId).toBe(materiaId)
  expect(todo.questionCount).toBe(5)
  expect(unidad.questionCount).toBe(5)
  expect(sinSimular, 'una ruta de IA sin simular recibió un pedido').toEqual([])

  // Después de la primera práctica terminada aparece el empujón (cerrable).
  await page.goto(`/autodidacta/${materiaId}`)
  await expect(page.getByText('Guardá tu progreso con Google').first()).toBeVisible()
})

test('4 · volver a la portada: «Hola», «Empezar de nuevo» y otra materia sin pedir el nombre', async () => {
  await page.goto(`/autodidacta/${materiaId}`)
  await page.getByRole('link', { name: T.volver }).click()
  await page.waitForURL(new RegExp(`/i/${SLUG}$`))
  await esperarHidratacion(page)
  await expect(page.getByText(T.hola)).toBeVisible()
  await expect(page.getByRole('button', { name: T.noSoy })).toBeVisible()
  await captura(page, '09-hola-390')

  await llegarA(page, 'Análisis Matemático I')
  await tarjeta(page, 'Análisis Matemático I').click()
  // Con la cookie no hay diálogo: va directo a otra materia.
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
  const otra = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
  expect(otra).not.toBe(materiaId)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Análisis Matemático I')
  await captura(page, '10-otra-materia-390')
})

test('5 · invitado en /autodidacta exacto va a la portada de su instituto', async () => {
  await page.goto('/autodidacta')
  await page.waitForURL(new RegExp(`/i/${SLUG}$`), { timeout: 30_000 })
  await expect(page.getByRole('heading', { level: 1, name: T.instituto })).toBeVisible()
  await captura(page, '11-autodidacta-a-portada-390')
})

test('6 · IDOR: borrador y slug inexistente dan el mismo 404, con y sin invitado', async ({ playwright }) => {
  const ruta = `/api/i/${SLUG}/materias`
  const anonimo = await playwright.request.newContext({ baseURL: BASE })
  try {
    for (const quien of [anonimo, contexto.request]) {
      const borrador = await quien.post(ruta, { data: { programa: BORRADOR } })
      const inexistente = await quien.post(ruta, { data: { programa: 'noexisteprograma' } })
      expect(borrador.status()).toBe(404)
      expect(inexistente.status()).toBe(404)
      expect(await borrador.text()).toBe(await inexistente.text())
    }
    // Un instituto que no existe: lo mismo.
    const otro = await anonimo.post('/api/i/no-existe-instituto/materias', { data: { programa: 'demodidmat' } })
    expect(otro.status()).toBe(404)
  } finally {
    await anonimo.dispose()
  }
})

test('7 · escritorio 1280 × 800: la portada sin desborde horizontal', async ({ browser }) => {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 800 }, locale: 'es-AR' })
  try {
    const p = await ctx.newPage()
    await p.goto(`/i/${SLUG}`)
    await esperarHidratacion(p)
    await expect(p.getByRole('heading', { level: 1, name: T.instituto })).toBeVisible()
    await expect(p.getByRole('searchbox', { name: T.buscador })).toHaveCount(0)
    await captura(p, '12-portada-1280')
    const vistas = await recorrerPasos(p)
    for (const m of PUBLICADAS) expect(vistas, m).toContain(m)
    await sinDesborde(p)
    await captura(p, '13-portada-abierta-1280', true)
  } finally {
    await ctx.close()
  }
})

test('8 · vista docente de ejemplo a 1366 × 768: cartel «Ejemplo» y la tabla de un curso sin scroll', async ({ browser }) => {
  test.skip(!ADMIN_ID, 'BV_ADMIN_ID sin definir: hace falta el id de un usuario de staging cuyo email esté en ADMIN_EMAILS del dev server (la vista es solo para admin o coordinación).')
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 1366, height: 768 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  try {
    const p = await ctx.newPage()
    await entrarConId(p, ADMIN_ID)
    const r = await p.goto(`/teacher/institucion/seguimiento?i=${SLUG}`)
    expect(r?.status(), 'la vista devolvió 404: ¿MAESTRIA_PORTAL_INSTITUCION o el email del admin en ADMIN_EMAILS?').toBe(200)
    await esperarHidratacion(p)

    await expect(p.getByText(T.cartel)).toBeVisible()
    await expect(p.getByRole('heading', { level: 1, name: 'Seguimiento de tus alumnos' })).toBeVisible()
    await captura(p, '14-seguimiento-materias-1366')

    // Materias -> curso -> tabla. Primera materia (tarjeta con «N cursos · M alumnos»), primer curso.
    await p.getByRole('button', { name: /\d+ cursos? · \d+ alumnos?/ }).first().click()
    await captura(p, '15-seguimiento-cursos-1366')
    await p.getByRole('button', { name: /\d+ alumnos?/ }).first().click()
    const tabla = p.getByRole('table')
    await expect(tabla).toBeVisible()
    await expect(p.getByText(T.cartel), 'el cartel sigue a la vista').toBeVisible()
    await captura(p, '16-seguimiento-curso-1366')

    // Sin scroll para ver la tabla: termina dentro de la pantalla (el pie legal puede quedar abajo).
    const caja = (await tabla.boundingBox())!
    expect(caja.y + caja.height, `la tabla termina en y=${Math.round(caja.y + caja.height)} (viewport 768)`).toBeLessThanOrEqual(768)

    // La ficha del alumno abre un panel y se cierra.
    await p.getByRole('button', { name: /^Ver la ficha de / }).first().click()
    await expect(p.getByRole('complementary').or(p.getByRole('dialog')).or(p.getByRole('region', { name: /^Ficha de / })).first()).toBeVisible()
    await captura(p, '17-seguimiento-ficha-1366')
    await sinDesborde(p)
  } finally {
    await ctx.close()
  }
})

