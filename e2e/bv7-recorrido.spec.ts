import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page, type Locator } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { carpetaDeCapturas } from './capturas'

/**
 * Tanda BV · BV7 · El recorrido de la demo institucional CON IA REAL (staging genera con Claude Haiku).
 *
 *   1. Rectora (Android 390 × 844, táctil, sin cookies): portada -> Profesorado de Matemática -> Análisis Matemático I ->
 *      «Rectora (prueba)» -> «Elegí qué practicar» -> «Todo el programa», 5 preguntas -> responde las 5 (cualquier tipo
 *      que salga) -> resultado -> «Elegir otra materia».
 *   2. Secretaria (escritorio 1280 × 800, sin cookies): Profesorado de Educación Primaria -> Ciencias Sociales y su Didáctica ->
 *      «Secretaria (prueba)» -> «Una unidad» (la primera) -> «Trabajo práctico» -> consignas -> una respuesta corta ficticia en
 *      cada una -> entregar -> la corrección.
 *   3. Proyector (1366 × 768): con sesión de admin (BV_ADMIN_ID, como el test 8 de `bv-portal.spec.ts`): seguimiento del
 *      instituto -> una materia -> un curso -> la ficha de un alumno. Sin BV_ADMIN_ID se saltea. No usa IA.
 *
 * SOLO CORRE CON `BV7_IA_REAL=1` (gasta: ver la estimación en el informe). SIN interceptar `/api/generate-quiz` ni el trabajo práctico.
 *
 *   BV7_IA_REAL=1 npx playwright test e2e/bv7-recorrido.spec.ts --workers=1                      (con `npm run dev:staging` en :3000
 *                                                                                                  y MAESTRIA_PORTAL_INSTITUCION=1)
 *   BV7_IA_REAL=1 BV_ADMIN_ID=<id> npx playwright test e2e/bv7-recorrido.spec.ts --workers=1     (suma el proyector)
 *
 * Mide y logea (`[bv7] ...`) y escribe `docs/capturas/bv7/medidas.json`: tiempos (materia, primera pregunta con IA real,
 * corrección del TP), toques hasta la primera pregunta, palabras de cobro/pase/cuenta vistas en `main` antes de terminar la
 * primera práctica, errores de consola y respuestas 4xx/5xx de `/api/`. Capturas en `docs/capturas/bv7/`. Para versionarlas: CAPTURAS_VERSIONADAS=1 (sin la variable van a test-results/capturas/bv7/).
 * Datos ficticios: instituto-demo; los invitados «Rectora (prueba)» y «Secretaria (prueba)» se borran en el `afterAll`.
 */
const IA_REAL = process.env.BV7_IA_REAL === '1'
const ADMIN_ID = process.env.BV_ADMIN_ID ?? process.env.BR1_ADMIN_ID ?? ''

test.skip(!IA_REAL, 'BV7 gasta IA real (Claude Haiku en staging): se corre a propósito con BV7_IA_REAL=1.')
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const SLUG = 'instituto-demo'
const DIR = carpetaDeCapturas('bv7')
const PASO = 90_000 // la IA real tarda: 90 s por paso
const RECTORA = 'Rectora (prueba)'
const SECRETARIA = 'Secretaria (prueba)'
const CARRERA_MATE = 'Profesorado de Matemática (ficticio)'
const CARRERA_PRIMARIA = 'Profesorado de Educación Primaria (ficticio)'
const CARTEL = 'Así vas a ver a tus alumnos. Los nombres y los números son inventados.'

/** Lo que no se tiene que ver en `main` antes de terminar la primera práctica. */
const PALABRAS: [string, RegExp][] = [
  ['pase', /\bpase\b/i],
  ['plan', /\bplan\b/i],
  ['precio', /\bprecio\b/i],
  ['pagar', /\bpagar\b/i],
  ['suscripción', /suscripci[oó]n/i],
  ['creá tu cuenta', /cre[aá] tu cuenta/i],
]

interface Medidas {
  fecha: string
  rectora: { hastaLaMateria_ms?: number; desdeTocarLaMateria_ms?: number; empezarAPrimeraPregunta_ms?: number; toquesHastaLaPrimeraPregunta?: number; tiposDePregunta?: string[]; resultado?: string }
  secretaria: { empezarAConsignas_ms?: number; entregarACorreccion_ms?: number; hastaLaMateria_ms?: number; consignas?: number; niveles?: string[] }
  proyector: { corrio: boolean; motivo?: string }
  palabrasVistas: { quien: string; paso: string; palabra: string; contexto: string }[]
  erroresDeConsola: { quien: string; texto: string }[]
  respuestasApiMalas: { quien: string; metodo: string; ruta: string; estado: number }[]
}
const medidas: Medidas = {
  fecha: new Date().toISOString(),
  rectora: {},
  secretaria: {},
  proyector: { corrio: false, motivo: ADMIN_ID ? undefined : 'sin BV_ADMIN_ID' },
  palabrasVistas: [],
  erroresDeConsola: [],
  respuestasApiMalas: [],
}

let sql: Awaited<ReturnType<typeof sqlDeStaging>> | undefined

function guardarMedidas() {
  mkdirSync(DIR, { recursive: true })
  writeFileSync(`${DIR}/medidas.json`, JSON.stringify(medidas, null, 2))
}

/** Errores de consola, errores de página y 4xx/5xx de /api/ de esa persona. */
function vigilar(p: Page, quien: string) {
  p.on('console', (m) => {
    if (m.type() === 'error') medidas.erroresDeConsola.push({ quien, texto: m.text().slice(0, 300) })
  })
  p.on('pageerror', (e) => medidas.erroresDeConsola.push({ quien, texto: `pageerror: ${String(e.message).slice(0, 300)}` }))
  p.on('response', (r) => {
    const url = new URL(r.url())
    if (url.pathname.startsWith('/api/') && r.status() >= 400) {
      medidas.respuestasApiMalas.push({ quien, metodo: r.request().method(), ruta: url.pathname, estado: r.status() })
    }
  })
}

/** Mira `main` y anota las palabras de cobro/pase/cuenta que se vean. Solo antes de terminar la primera práctica. */
async function mirarMain(p: Page, quien: string, paso: string) {
  const texto = await p.locator('main').first().innerText().catch(() => '')
  for (const [palabra, re] of PALABRAS) {
    const m = texto.match(re)
    if (!m) continue
    const i = m.index ?? 0
    const contexto = texto.slice(Math.max(0, i - 40), i + 60).replace(/\s+/g, ' ')
    if (!medidas.palabrasVistas.some((v) => v.quien === quien && v.paso === paso && v.palabra === palabra)) {
      medidas.palabrasVistas.push({ quien, paso, palabra, contexto })
      console.log(`[bv7] ${quien} · ${paso}: se vio «${palabra}» en main: «${contexto}»`)
    }
  }
}

async function captura(p: Page, nombre: string, completa = false) {
  await p.screenshot({ path: `${DIR}/${nombre}.png`, fullPage: completa })
}

/** Un toque (táctil si el contexto lo es), contado si hay un contador. */
function tocador(p: Page, tactil: boolean) {
  const cuenta = { toques: 0, activo: true }
  const tocar = async (l: Locator) => {
    await l.waitFor({ state: 'visible', timeout: PASO })
    if (cuenta.activo) cuenta.toques++
    if (tactil) await l.tap()
    else await l.click()
  }
  return { cuenta, tocar }
}

/** BW1: carrera -> año -> materias. Cada toque cuenta (es parte de lo que mide el recorrido). Deja la portada en el año de la materia. */
async function abrirCarrera(p: Page, tocar: (l: Locator) => Promise<void>, carrera: string, materia: string) {
  const boton = p.getByRole('button', { name: new RegExp(carrera.replace(/[()]/g, '\\$&')) })
  await boton.waitFor({ state: 'visible', timeout: 30_000 })
  await tocar(boton)
  const anios = p.getByRole('button', { name: /^(\d\.(er|º) año|Otras materias)$/ })
  const tarjetaMateria = p.getByRole('button', { name: new RegExp(`^${materia}`) })
  await anios.first().waitFor({ state: 'visible', timeout: 30_000 })
  const cuantos = await anios.count()
  for (let i = 0; i < cuantos; i++) {
    await tocar(anios.nth(i))
    await p.getByRole('button', { name: 'Volver a elegir el año' }).waitFor({ state: 'visible', timeout: 30_000 })
    if ((await tarjetaMateria.count()) > 0) return
    await tocar(p.getByRole('button', { name: 'Volver a elegir el año' }))
  }
  throw new Error(`la materia «${materia}» no aparece en ningún año de ${carrera}`)
}

/**
 * Responde la pregunta en pantalla, del tipo que sea, sin importar si está bien, y sigue.
 * Soporta: opción múltiple y V/F (radio), varias correctas (casilla), emparejar y huecos (select), huecos arrastrables
 * (palabra y hueco), ordenar (ya viene ordenable: se verifica tal cual), numérica, respuesta corta y ensayo.
 * Devuelve una etiqueta del tipo que detectó.
 */
async function responderPregunta(p: Page): Promise<string> {
  const verificar = p.getByRole('button', { name: /^Verificar/ })
  const siguiente = p.getByRole('button', { name: /^(Siguiente|Ver resultados)$/ })
  await verificar.or(siguiente).first().waitFor({ state: 'visible', timeout: PASO })
  if (await siguiente.isVisible().catch(() => false)) {
    await siguiente.click()
    return 'ya-verificada'
  }
  // La práctica es una capa a pantalla completa sobre la pantalla anterior (que sigue montada, con sus casillas): se busca dentro de la capa.
  const capa = p.locator('div.fixed.inset-0.z-40')
  const main = (await capa.count()) > 0 ? capa.last() : p.locator('main')
  let tipo = 'ordenar-o-desconocido'
  if (await main.getByRole('radio').first().isVisible().catch(() => false)) {
    tipo = 'radio'
    await main.getByRole('radio').first().click()
  } else if (await main.getByRole('checkbox').first().isVisible().catch(() => false)) {
    tipo = 'casillas'
    await main.getByRole('checkbox').first().click()
  } else if (await main.locator('button[data-hueco]').first().isVisible().catch(() => false)) {
    tipo = 'huecos-arrastrar'
    const huecos = main.locator('button[data-hueco]')
    const n = await huecos.count()
    for (let i = 0; i < n; i++) {
      await main.locator('button[data-palabra]:not([disabled])').first().click()
      await huecos.nth(i).click()
    }
  } else if (await main.locator('select').first().isVisible().catch(() => false)) {
    tipo = 'selects'
    const selects = main.locator('select')
    const n = await selects.count()
    for (let i = 0; i < n; i++) await selects.nth(i).selectOption({ index: 1 })
  } else if (await main.locator('textarea').first().isVisible().catch(() => false)) {
    tipo = 'texto-largo'
    await main.locator('textarea').first().fill('Respuesta ficticia de prueba para recorrer la demo.')
  } else if (await main.locator('input[inputmode="decimal"], input[inputmode="text"], input[type="text"]').first().isVisible().catch(() => false)) {
    tipo = 'numerica-o-corta'
    await main.locator('input[inputmode="decimal"], input[inputmode="text"], input[type="text"]').first().fill('1')
  }
  await expect(verificar, `no se pudo contestar la pregunta (tipo detectado: ${tipo}); «Verificar» sigue sin habilitarse`).toBeEnabled({ timeout: 10_000 })
  await verificar.click()
  // Una de respuesta corta la corrige la IA: puede tardar.
  await siguiente.waitFor({ state: 'visible', timeout: PASO })
  await siguiente.click()
  return tipo
}

test.beforeAll(async () => {
  mkdirSync(DIR, { recursive: true })
  sql = await sqlDeStaging().catch(() => undefined)
})

/** Mejor esfuerzo, como `bv-portal.spec.ts`: borra a los invitados de la corrida y sus materias. */
test.afterAll(async () => {
  // El gasto se lee ANTES de borrar: ai_usage_log se va en cascada con el invitado.
  try {
    if (sql) {
      const gasto = (await sql`SELECT COUNT(*)::int AS llamadas, COALESCE(SUM(l.estimated_cost_usd), 0)::float AS usd
        FROM ai_usage_log l JOIN users u ON u.id = l.user_id
        WHERE u.is_guest = TRUE AND u.name IN (${RECTORA}, ${SECRETARIA})`) as { llamadas: number; usd: number }[]
      ;(medidas as unknown as Record<string, unknown>).gastoIA = gasto[0]
      console.log(`[bv7] gasto de IA de la corrida: ${JSON.stringify(gasto[0])}`)
    }
  } catch (e) {
    console.log('[bv7] no pude leer el gasto:', String(e).slice(0, 120))
  }
  guardarMedidas()
  try {
    if (sql) {
      for (const nombre of [RECTORA, SECRETARIA]) {
        const filas = (await sql`SELECT id FROM users WHERE name = ${nombre} AND is_guest = TRUE`) as { id: string }[]
        for (const { id } of filas) {
          await sql`DELETE FROM teacher_programs WHERE user_id = ${id} AND personal = TRUE`.catch((e) => console.log('[bv7] limpieza de materias:', String(e).slice(0, 120)))
          await sql`DELETE FROM users WHERE id = ${id} AND is_guest = TRUE`.catch((e) => console.log('[bv7] limpieza del invitado:', String(e).slice(0, 120)))
        }
      }
    }
  } catch (e) {
    console.log('[bv7] limpieza:', String(e).slice(0, 160))
  }
  console.log(`[bv7] medidas: ${JSON.stringify(medidas)}`)
})

test('1 · Rectora (Android 390 × 844): Análisis Matemático I, 5 preguntas con IA real hasta «Elegir otra materia»', async ({ browser }) => {
  test.setTimeout(10 * 60_000)
  const ctx: BrowserContext = await browser.newContext({
    baseURL: BASE,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2.75,
    userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
    locale: 'es-AR',
    timezoneId: 'America/Argentina/Buenos_Aires',
  })
  try {
    const p = await ctx.newPage()
    vigilar(p, 'rectora')
    const { cuenta, tocar } = tocador(p, true)

    const r = await p.goto(`/i/${SLUG}`)
    expect(r?.status(), 'la portada devolvió 404: falta MAESTRIA_PORTAL_INSTITUCION=1, la migración 074 o el seed del instituto').toBe(200)
    await esperarHidratacion(p)
    await expect(p.getByRole('heading', { level: 1 })).toBeVisible()
    await mirarMain(p, 'rectora', 'portada')
    await captura(p, 'rectora-01-portada')

    await abrirCarrera(p, tocar, CARRERA_MATE, 'Análisis Matemático I')
    await mirarMain(p, 'rectora', 'carrera abierta')
    await captura(p, 'rectora-02-carrera', true)

    // Tocar la materia -> nombre -> la pantalla de la materia.
    const t0 = Date.now()
    await tocar(p.getByRole('button', { name: /^Análisis Matemático I/ }))
    const dialogo = p.getByRole('dialog')
    await expect(dialogo.getByLabel('Tu nombre')).toBeVisible({ timeout: 30_000 })
    await captura(p, 'rectora-03-nombre')
    await dialogo.getByLabel('Tu nombre').fill(RECTORA)
    const tEntrar = Date.now()
    await tocar(dialogo.getByRole('button', { name: /^Entrar a / }))
    await p.waitForURL(/\/autodidacta\/\d+$/, { timeout: PASO })
    await expect(p.getByRole('heading', { name: 'Elegí qué practicar' })).toBeVisible({ timeout: PASO })
    medidas.rectora.hastaLaMateria_ms = Date.now() - tEntrar
    medidas.rectora.desdeTocarLaMateria_ms = Date.now() - t0
    console.log(`[bv7] rectora: «Entrar» -> pantalla de la materia: ${medidas.rectora.hastaLaMateria_ms} ms (desde tocar la materia, con el nombre: ${medidas.rectora.desdeTocarLaMateria_ms} ms)`)
    await mirarMain(p, 'rectora', 'materia')
    await captura(p, 'rectora-04-materia', true)

    // Elegí qué practicar -> Todo el programa (viene tildado), 5 preguntas.
    await expect(p.getByRole('checkbox', { name: 'Todo el programa' })).toBeChecked()
    await tocar(p.getByRole('button', { name: '5 preguntas', exact: true }))
    await mirarMain(p, 'rectora', 'practicar')
    await captura(p, 'rectora-05-practicar')
    const tEmpezar = Date.now()
    await tocar(p.getByRole('button', { name: 'Empezar con 5 preguntas', exact: true }))
    await p.getByRole('button', { name: /^Verificar/ }).waitFor({ state: 'visible', timeout: PASO })
    medidas.rectora.empezarAPrimeraPregunta_ms = Date.now() - tEmpezar
    medidas.rectora.toquesHastaLaPrimeraPregunta = cuenta.toques
    cuenta.activo = false
    console.log(`[bv7] rectora: «Generar» -> primera pregunta (IA real): ${medidas.rectora.empezarAPrimeraPregunta_ms} ms; toques hasta la primera pregunta: ${cuenta.toques}`)
    await mirarMain(p, 'rectora', 'primera pregunta')
    await captura(p, 'rectora-06-primera-pregunta')

    const tipos: string[] = []
    for (let i = 1; i <= 5; i++) {
      await mirarMain(p, 'rectora', `pregunta ${i}`)
      const tipo = await responderPregunta(p)
      tipos.push(tipo)
      console.log(`[bv7] rectora: pregunta ${i}: ${tipo}`)
      if (i === 1) await captura(p, 'rectora-07-despues-de-la-1')
    }
    medidas.rectora.tiposDePregunta = tipos

    // Resultado (a partir de acá la primera práctica terminó: ya no se vigilan las palabras).
    const otra = p.getByRole('link', { name: 'Elegir otra materia' }).or(p.getByRole('button', { name: 'Elegir otra materia' })).first()
    await otra.waitFor({ state: 'visible', timeout: PASO })
    medidas.rectora.resultado = (await p.locator('main').first().innerText()).replace(/\s+/g, ' ').slice(0, 300)
    await captura(p, 'rectora-08-resultado', true)

    await otra.tap()
    await p.waitForURL(new RegExp(`/i/${SLUG}$`), { timeout: 30_000 })
    await expect(p.getByRole('heading', { level: 1 })).toBeVisible()
    await captura(p, 'rectora-09-otra-materia')
  } finally {
    guardarMedidas()
    await ctx.close()
  }
})

test('2 · Secretaria (escritorio 1280 × 800): Ciencias Sociales, una unidad, trabajo práctico con IA real', async ({ browser }) => {
  test.setTimeout(10 * 60_000)
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 800 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  try {
    const p = await ctx.newPage()
    vigilar(p, 'secretaria')
    const { tocar } = tocador(p, false)

    await p.goto(`/i/${SLUG}`)
    await esperarHidratacion(p)
    await expect(p.getByRole('heading', { level: 1 })).toBeVisible()
    await mirarMain(p, 'secretaria', 'portada')
    await captura(p, 'secretaria-01-portada')

    await abrirCarrera(p, tocar, CARRERA_PRIMARIA, 'Ciencias Sociales y su Didáctica')
    await captura(p, 'secretaria-02-carrera', true)

    await tocar(p.getByRole('button', { name: /^Ciencias Sociales y su Didáctica/ }))
    const dialogo = p.getByRole('dialog')
    await expect(dialogo.getByLabel('Tu nombre')).toBeVisible({ timeout: 30_000 })
    await dialogo.getByLabel('Tu nombre').fill(SECRETARIA)
    await captura(p, 'secretaria-03-nombre')
    const tEntrar = Date.now()
    await tocar(dialogo.getByRole('button', { name: /^Entrar a / }))
    await p.waitForURL(/\/autodidacta\/\d+$/, { timeout: PASO })
    await expect(p.getByRole('heading', { name: 'Elegí qué practicar' })).toBeVisible({ timeout: PASO })
    medidas.secretaria.hastaLaMateria_ms = Date.now() - tEntrar
    console.log(`[bv7] secretaria: «Entrar» -> pantalla de la materia: ${medidas.secretaria.hastaLaMateria_ms} ms`)
    await mirarMain(p, 'secretaria', 'materia')
    await captura(p, 'secretaria-04-materia', true)

    // Una unidad (la primera) -> Trabajo práctico.
    await p.getByRole('checkbox', { name: 'Todo el programa' }).uncheck()
    await p.getByRole('checkbox').nth(1).check() // la primera unidad (el 0 es «Todo el programa»)
    await tocar(p.getByRole('button', { name: 'Trabajo práctico', exact: true }))
    await mirarMain(p, 'secretaria', 'practicar')
    await captura(p, 'secretaria-05-trabajo-practico', true)
    const tEmpezar = Date.now()
    await tocar(p.getByRole('button', { name: 'Empezar el trabajo práctico', exact: true }))
    await expect(p.getByRole('heading', { name: 'Trabajo práctico', level: 1 })).toBeVisible({ timeout: PASO })
    const campos = p.getByRole('textbox', { name: /^Consigna \d+ de \d+/ })
    await campos.first().waitFor({ state: 'visible', timeout: PASO })
    medidas.secretaria.empezarAConsignas_ms = Date.now() - tEmpezar
    const n = await p.getByRole('textbox', { name: /^Consigna \d+ de \d+/, includeHidden: true }).count() // BW5: de a una consigna, las otras ocultas
    medidas.secretaria.consignas = n
    console.log(`[bv7] secretaria: «Empezar el trabajo práctico» -> ${n} consignas (IA real): ${medidas.secretaria.empezarAConsignas_ms} ms`)
    await mirarMain(p, 'secretaria', 'consignas')
    await captura(p, 'secretaria-06-consignas', true)

    for (let i = 0; i < n; i++) {
      await campos.fill(`Respuesta ficticia ${i + 1}: lo explico con mis palabras, con un ejemplo de aula y la razón de por qué ocurre.`)
      if (i < n - 1) await p.getByRole('button', { name: 'Siguiente', exact: true }).click()
    }
    const entregar = p.getByRole('button', { name: 'Entregar para corregir' })
    await expect(entregar).toBeEnabled()
    await captura(p, 'secretaria-07-respondido', true)
    const tEntregar = Date.now()
    await tocar(entregar)
    await expect(p.getByRole('heading', { name: 'La devolución de tu trabajo' })).toBeVisible({ timeout: PASO })
    medidas.secretaria.entregarACorreccion_ms = Date.now() - tEntregar
    console.log(`[bv7] secretaria: «Entregar» -> corrección (IA real): ${medidas.secretaria.entregarACorreccion_ms} ms`)

    // La primera práctica terminó: desde acá no se vigilan las palabras.
    const devolucion = p.locator('section[aria-labelledby="tp-devolucion"]')
    const texto = await devolucion.innerText()
    medidas.secretaria.niveles = [...texto.matchAll(/Nivel: (Logrado|En proceso|Inicial)/g)].map((m) => m[1])
    expect(texto, 'la devolución no lleva nota').not.toMatch(/\bnota\s*:?\s*\d|\b\d+(?:[.,]\d+)?\s*\/\s*10\b|\b\d+\s*puntos?\b/i)
    await captura(p, 'secretaria-08-correccion', true)
  } finally {
    guardarMedidas()
    await ctx.close()
  }
})

test('3 · Proyector (1366 × 768): seguimiento de ejemplo -> materia -> curso -> ficha', async ({ browser }) => {
  test.skip(!ADMIN_ID, 'BV_ADMIN_ID sin definir: hace falta el id de un usuario de staging cuyo email esté en ADMIN_EMAILS del dev server.')
  test.setTimeout(3 * 60_000)
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 1366, height: 768 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  try {
    const p = await ctx.newPage()
    vigilar(p, 'proyector')
    await entrarConId(p, ADMIN_ID)
    const r = await p.goto(`/teacher/institucion/seguimiento?i=${SLUG}`)
    expect(r?.status(), 'la vista devolvió 404: ¿MAESTRIA_PORTAL_INSTITUCION o el email del admin en ADMIN_EMAILS?').toBe(200)
    await esperarHidratacion(p)
    await expect(p.getByText(CARTEL)).toBeVisible()
    await captura(p, 'proyector-01-materias')

    await p.getByRole('button', { name: /\d+ cursos? · \d+ alumnos?/ }).first().click()
    await captura(p, 'proyector-02-cursos')
    await p.getByRole('button', { name: /\d+ alumnos?/ }).first().click()
    await expect(p.getByRole('table')).toBeVisible()
    await expect(p.getByText(CARTEL), 'el cartel sigue a la vista').toBeVisible()
    await captura(p, 'proyector-03-curso')

    await p.getByRole('button', { name: /^Ver la ficha de / }).first().click()
    await expect(p.getByRole('complementary').or(p.getByRole('dialog')).or(p.getByRole('region', { name: /^Ficha de / })).first()).toBeVisible()
    await captura(p, 'proyector-04-ficha')
    medidas.proyector = { corrio: true }
  } finally {
    if (!medidas.proyector.corrio) medidas.proyector = { corrio: false, motivo: 'falló antes de terminar' }
    guardarMedidas()
    await ctx.close()
  }
})
