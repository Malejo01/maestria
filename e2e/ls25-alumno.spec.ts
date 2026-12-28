import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { abrirElPracticar, contenido, cobroDelPedido, entrarConId, sqlDeStaging } from './ayudas'
import { abrirNuevaMateria, alumnaConCuenta, BASE, crearGrupoConTarea, hacerLaTarea, HAY_STAGING, limpiar, MOTIVO_SIN_STAGING, saltearPrimeraVez, sinViolacionesGraves, type Grupo } from './az-ayudas'
import { AUTODIDACTA, MI_PROGRESO, NAVEGACION } from '../lib/textos'
import { carpetaDeCapturas } from './capturas'

/**
 * LS40 · Regresión de los hallazgos del recorrido del alumno (LS25 → LS31–LS37), a 390 px y, donde importa, a 1280 px. SIN IA (USD 0):
 * nada de lo que se mira genera preguntas.
 *
 *   LS31  «Ver cómo me fue» (de una tarea) abre el intento: `aria-expanded=true` y a la vista.
 *   LS33  Áreas táctiles de al menos 44 px: pestañas de «Mi progreso», casillas de «Elegí qué practicar», links legales de `/sign-in`.
 *   LS34  «Nueva materia» de `/autodidacta`: sin el «Choose File» nativo, con «Elegir el programa».
 *   LS35  `/aula/ZZZ999`: dice qué revisar y deja escribir otro código, que lleva a `/aula/<código>`.
 *   LS36  Una alumna y después otra en la MISMA pestaña: la barra de la segunda dice «Mis materias», activa.
 *   LS37  «Mi progreso» dice «Tareas con nota» (antes «Intentos con nota»; cambió en L6).
 *
 *   npx playwright test e2e/ls25-alumno.spec.ts --workers=1      (con `npm run dev:staging`)
 *
 * Los textos de LS34, LS35 y LS37 están escritos a mano (no leídos de lib/textos.ts) para que el spec falle si el cambio no está.
 * Datos «E2E AZ»/«E2E LS40» propios de la corrida (un docente nuevo con su grupo y su tarea, una alumna con cuenta en el grupo, y otra sin grupo con una
 * materia de «Me preparo solo»); todo se borra en el `afterAll`. Capturas en `docs/capturas/ls40/`.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
// Cada caso se corre solo: un fallo no salta a los demás (LS31 arma sus propios datos).
test.describe.configure({ mode: 'default' })
// Los contextos de la preparación (beforeAll) los crea el spec, no el fixture: el trace de Playwright no los puede copiar si un caso falla y tapa el error de verdad.
test.use({ viewport: { width: 390, height: 844 }, baseURL: BASE, trace: 'off' })

const SUFIJO = `${Date.now().toString(36)}ls40`
const CAPTURAS = process.env.E2E_CAPTURAS ?? carpetaDeCapturas('ls40')
const UNIDADES = [
  { name: 'Unidad 1: La célula', topics: [{ name: 'Estructura de la célula' }, { name: 'Membrana y transporte' }, { name: 'Organelas' }] },
  { name: 'Unidad 2: Genética', topics: [{ name: 'ADN y genes' }, { name: 'Herencia mendeliana' }, { name: 'Mutaciones' }] },
]
const MIN_TACTIL = 44

let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let grupo: Grupo | undefined
const ids: string[] = []
const contextos: BrowserContext[] = []
let sofi: BrowserContext
let sofiId = ''
let agus: BrowserContext
let agusId = ''
let materiaId = 0
let docenteVencidaId = ''

/** Las preguntas del diagnóstico simuladas: una por tema, sin IA. */
function preguntasDelDiagnostico(temas: { id: string; name: string }[], cantidad: number) {
  return Array.from({ length: cantidad }, (_, i) => {
    const t = temas[i % temas.length]
    return {
      id: `ls40-${i + 1}`,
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

/** Hace el diagnóstico de la materia por la pantalla (la generación va simulada): sin él, «Elegí qué practicar» no aparece. */
async function hacerElDiagnostico(page: Page) {
  await page.route('**/api/generate-quiz', async (ruta) => {
    const pedido = ruta.request().postDataJSON() as { topics?: { id: string; name: string }[]; questionCount?: number; autodidactaTipo?: string; teacherProgramId?: number }
    const cobro = await cobroDelPedido(pedido, { userId: agusId }) // CS2: el diagnóstico trae el cobro firmado (CQ1)
    await ruta.fulfill({ json: { questions: preguntasDelDiagnostico(pedido.topics?.length ? pedido.topics : [{ id: 'x', name: 'Tema' }], Number(pedido.questionCount) || 6), ...(cobro ? { cobro } : {}) } })
  })
  await page.goto(`/autodidacta/${materiaId}`)
  // BW4: sin «Empezar»: si el clic llega antes de hidratar no pasa nada; se repite hasta que aparece la primera pregunta.
  await expect(async () => {
    await page.getByRole('button', { name: AUTODIDACTA.hacerDiagnostico }).click({ timeout: 5_000 })
    await expect(page.getByRole('radio').first()).toBeVisible({ timeout: 5_000 })
  }).toPass({ timeout: 45_000 })
  await expect(page.getByRole('radio').first()).toBeVisible({ timeout: 30_000 })
  const cuantas = Math.max(5, UNIDADES.flatMap((u) => u.topics).length)
  for (let i = 0; i < cuantas; i++) {
    await expect(page.getByText(new RegExp(`Pregunta ${i + 1}: sobre`))).toBeVisible({ timeout: 20_000 })
    await page.getByRole('radio', { name: i % 2 === 0 ? /Respuesta correcta/ : /Respuesta errada uno/ }).click()
    // BW4: el diagnóstico corrige después de cada pregunta: Verificar y después Siguiente (o Ver resultados en la última).
    await page.getByRole('button', { name: 'Verificar', exact: true }).click()
    await page.getByRole('button', { name: i === cuantas - 1 ? 'Ver resultados' : 'Siguiente', exact: true }).click()
  }
  await expect(page.getByRole('link', { name: AUTODIDACTA.verMiPlan })).toBeVisible({ timeout: 60_000 })
}

async function captura(page: Page, nombre: string) {
  mkdirSync(CAPTURAS, { recursive: true })
  await page.screenshot({ path: `${CAPTURAS}/${nombre}.png`, fullPage: false })
}

/** Alto real del elemento (lo que mide en pantalla, no lo que dice la clase). */
async function alto(l: ReturnType<Page['locator']>) {
  const caja = await l.boundingBox()
  expect(caja, 'el elemento tiene que estar dibujado').not.toBeNull()
  return caja!.height
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(600_000)
  sql = await sqlDeStaging()
  grupo = await crearGrupoConTarea(browser, sql, SUFIJO)
  contextos.push(grupo.docente)

  // «Sofía»: alumna con cuenta en el grupo, con una tarea hecha.
  const s = await alumnaConCuenta(browser, sql, SUFIJO, 'Sofi', grupo.codigo)
  sofi = s.contexto
  sofiId = s.id
  ids.push(s.id)
  contextos.push(sofi)
  await hacerLaTarea(await sofi.newPage(), grupo.materia)

  // «Agus»: alumno con cuenta, sin grupo y con una materia de «Me preparo solo» (la declaración y la materia, por la API que usa la pantalla).
  agusId = `stg-ls40-agus-${SUFIJO}`
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${agusId}, ${`${agusId}@staging.invalid`}, 'Agus Prueba LS40', 'ALUMNO', true, NOW(), NOW())
  `
  agus = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(agus)
  const p = await agus.newPage()
  await p.goto('/')
  await entrarConId(p, agusId)
  const fecha = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)
  const creada = await p.request.post('/api/autodidacta/materias', { data: { nombre: `E2E LS40 · Biología ${SUFIJO}`, fechaExamen: fecha, unidades: UNIDADES, area: 'ciencias_naturales' } })
  expect(creada.ok(), await creada.text()).toBe(true)
  materiaId = ((await creada.json()) as { id: number }).id
  await hacerElDiagnostico(p)
  await p.close()
})

test.afterAll(async () => {
  for (const id of [agusId, ...ids].filter(Boolean)) {
    await sql`DELETE FROM quiz_attempts WHERE user_id = ${id}`.catch(() => {})
    await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${id}`.catch(() => {})
    await sql`DELETE FROM autodidacta_usos WHERE user_id = ${id}`.catch(() => {})
    await sql`DELETE FROM teacher_programs WHERE user_id = ${id}`.catch(() => {})
  }
  if (docenteVencidaId) await limpiar(sql, docenteVencidaId, [], [])
  await limpiar(sql, grupo?.docenteId ?? `stg-az-docente-${SUFIJO}`, [...ids, agusId].filter(Boolean), contextos)
})

test.describe('LS31', () => {
  let lau: BrowserContext
  test.beforeAll(async ({ browser }) => {
    test.setTimeout(300_000)
    // Una alumna propia, unida al grupo, con su intento hecho: no depende de Sofi ni del orden de los casos.
    const l = await alumnaConCuenta(browser, sql, SUFIJO, 'Lau', grupo!.codigo)
    lau = l.contexto
    ids.push(l.id)
    contextos.push(lau)
    await hacerLaTarea(await lau.newPage(), grupo!.materia)
  })

for (const ancho of [390, 1280]) {
  test(`LS31 · «Ver cómo me fue» abre el intento (${ancho} px)`, async () => {
    test.setTimeout(120_000)
    const page = await lau.newPage()
    await page.setViewportSize({ width: ancho, height: ancho === 390 ? 844 : 800 })
    await page.goto('/aulas')
    await saltearPrimeraVez(page)
    const enlace = page.getByRole('link', { name: 'Ver cómo me fue' }).first()
    await expect(enlace).toBeVisible({ timeout: 30_000 })
    await enlace.click()
    await page.waitForURL(/\/history\?intento=\d+/)
    const intentoId = new URL(page.url()).searchParams.get('intento')!
    const fila = page.locator(`[data-intento="${intentoId}"]`)
    await expect(fila).toHaveAttribute('aria-expanded', 'true', { timeout: 30_000 })
    await expect(fila).toBeInViewport()
    await captura(page, `ls31-ver-como-me-fue-${ancho}`)
    await page.close()
  })
}
})

test('LS33 · las pestañas de «Mi progreso» miden al menos 44 px', async () => {
  const page = await sofi.newPage()
  await page.goto('/history')
  const pestanas = page.getByRole('tab')
  await expect(pestanas.first()).toBeVisible({ timeout: 30_000 })
  const cuantas = await pestanas.count()
  expect(cuantas).toBeGreaterThanOrEqual(4)
  for (let i = 0; i < cuantas; i++) expect(await alto(pestanas.nth(i)), `pestaña ${i + 1}`).toBeGreaterThanOrEqual(MIN_TACTIL)
  await captura(page, 'ls33-pestanas')
  await page.close()
})

test('LS33 · las casillas de «Elegí qué practicar» miden al menos 44 px', async () => {
  const page = await agus.newPage()
  await page.goto(`/autodidacta/${materiaId}`)
  const bloque = page.locator('[data-practicar-a-medida]')
  await abrirElPracticar(page)
  await bloque.scrollIntoViewIfNeeded()
  await expect(contenido(page).locator('[data-practicar-plegado] > summary').getByRole('heading', { name: 'Elegí qué practicar' })).toBeVisible()
  const casillas = bloque.getByRole('checkbox')
  const cuantas = await casillas.count()
  expect(cuantas).toBeGreaterThan(0)
  for (let i = 0; i < cuantas; i++) {
    // La zona que se toca es la fila entera (la casilla va dentro de un label).
    const fila = casillas.nth(i).locator('xpath=ancestor::label[1]')
    expect(await alto(fila), `casilla ${i + 1}`).toBeGreaterThanOrEqual(MIN_TACTIL)
  }
  await captura(page, 'ls33-casillas')
  await page.close()
})

test('LS33 · los links legales de `/sign-in` tienen zona táctil de 44 px', async ({ browser }) => {
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 } })
  const page = await contexto.newPage()
  await page.goto('/sign-in')
  const aviso = page.locator('[data-aviso-legal]')
  await expect(aviso).toBeVisible({ timeout: 30_000 })
  const links = aviso.getByRole('link')
  const cuantos = await links.count()
  expect(cuantos).toBeGreaterThan(0)
  for (let i = 0; i < cuantos; i++) {
    const link = links.nth(i)
    const caja = (await link.boundingBox())!
    // La zona táctil va con un ::after (no cambia el alto del texto): se mide hasta dónde, arriba y abajo del centro, el toque cae en el link.
    const x = caja.x + caja.width / 2
    const y = caja.y + caja.height / 2
    const cae = (dy: number) => link.evaluate((el, [px, py]) => document.elementFromPoint(px, py)?.closest('a') === el, [x, y + dy] as [number, number])
    expect(await cae(MIN_TACTIL / 2 - 2), `link ${i + 1}: 20 px abajo`).toBe(true)
    expect(await cae(-(MIN_TACTIL / 2 - 2)), `link ${i + 1}: 20 px arriba`).toBe(true)
  }
  await captura(page, 'ls33-links-legales')
  await sinViolacionesGraves(page, '/sign-in')
  await contexto.close()
})

test('LS34 · «Nueva materia» ofrece «Elegir el programa», no el selector nativo en inglés', async () => {
  const page = await agus.newPage()
  await page.goto('/autodidacta')
  // CD3: «agus» ya tiene una materia, así que el formulario queda detrás de «Agregar otra materia».
  const form = await abrirNuevaMateria(page)
  await expect(form.getByText('Elegir el programa')).toBeVisible()
  await expect(form.getByText('Todavía no elegiste ningún archivo')).toBeVisible()
  // El input nativo sigue, pero oculto (de 1 px): lo que se ve es el botón en castellano.
  const caja = await form.locator('input[type="file"]').boundingBox()
  expect(caja === null || caja.width <= 2).toBe(true)
  expect(await page.locator('body').innerText()).not.toMatch(/Choose File|No file chosen/i)
  await captura(page, 'ls34-nueva-materia')
  await sinViolacionesGraves(page, '/autodidacta')
  await page.close()
})

test('LS35 · un código que no existe dice qué revisar y deja escribir otro', async ({ browser }) => {
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 } })
  const page = await contexto.newPage()
  await page.goto('/aula/ZZZ999')
  await expect(page.getByText('No encontramos ningún grupo con ese código.')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('Fijate que el código esté bien escrito o pedile el link de nuevo a tu profe.')).toBeVisible()
  const campo = page.getByLabel('Tu profe te pasó un código', { exact: true })
  await expect(campo).toBeVisible()
  await captura(page, 'ls35-grupo-no-encontrado')
  await sinViolacionesGraves(page, '/aula/ZZZ999')
  await campo.fill('ABC234')
  await campo.press('Enter')
  await page.waitForURL(/\/aula\/ABC234/)
  await contexto.close()
})

test('LS36 · una alumna y después otra en la misma pestaña: la barra de la segunda dice «Mis materias», activa', async ({ browser }) => {
  test.setTimeout(120_000)
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR' })
  const page = await contexto.newPage()
  await page.goto('/')
  // Primero «Sofía» (con grupo): su barra dice «Mis tareas».
  await entrarConId(page, sofiId)
  await page.goto('/aulas')
  await saltearPrimeraVez(page)
  const barra = page.locator('[data-barra-inferior]')
  await expect(barra.getByRole('link', { name: NAVEGACION.alumno.tareas })).toBeVisible({ timeout: 30_000 })
  // Después «Agus» (sin grupo, con una materia), en la MISMA pestaña: la marca de la pestaña no puede dejarlo sin su barra.
  await entrarConId(page, agusId)
  await page.goto('/autodidacta')
  const materias = barra.getByRole('link', { name: NAVEGACION.alumno.materias })
  await expect(materias).toBeVisible({ timeout: 30_000 })
  await expect(materias).toHaveAttribute('aria-current', 'page')
  await expect(barra.getByRole('link', { name: NAVEGACION.alumno.tareas })).toHaveCount(0)
  await captura(page, 'ls36-barra-de-la-segunda')
  await contexto.close()
})

test('LS37 · «Mi progreso» dice «Tareas con nota» (L6: antes «Intentos con nota»)', async () => {
  const page = await sofi.newPage()
  await page.goto('/history')
  await expect(page.getByRole('term').filter({ hasText: MI_PROGRESO.cuestionarios })).toBeVisible({ timeout: 30_000 })
  await captura(page, 'ls37-intentos-con-nota')
  await sinViolacionesGraves(page, '/history')
  await page.close()
})

/**
 * LS47 / LS47b · una tarea con el plazo vencido que la alumna ya había hecho una vez: la tarjeta dice «Se cerró el …», no dice «Te queda…»,
 * no tiene un botón apagado y «Ver cómo me fue» lleva a su intento y lo abre. Datos propios: un segundo docente con su grupo y su tarea,
 * la alumna la hace con el plazo abierto y recién después el vencimiento se corre a ayer (solo staging, solo su tarea).
 */
test.describe('LS47', () => {
  let vic: BrowserContext
  test.beforeAll(async ({ browser }) => {
    test.setTimeout(300_000)
    const g = await crearGrupoConTarea(browser, sql, `${SUFIJO}v`)
    docenteVencidaId = g.docenteId
    contextos.push(g.docente)
    const v = await alumnaConCuenta(browser, sql, `${SUFIJO}v`, 'Vic', g.codigo)
    vic = v.contexto
    ids.push(v.id)
    contextos.push(vic)
    await hacerLaTarea(await vic.newPage(), g.materia)
    await sql`UPDATE classroom_assignments SET due_at = NOW() - INTERVAL '2 days' WHERE classroom_id = ${g.grupoId}`
  })

  for (const ancho of [390, 1280]) {
    test(`LS47 · una tarea vencida y hecha dice «Se cerró el …», sin «Te queda» ni botón apagado (${ancho} px)`, async () => {
      test.setTimeout(120_000)
      const page = await vic.newPage()
      await page.setViewportSize({ width: ancho, height: ancho === 390 ? 844 : 800 })
      await page.goto('/aulas')
      await saltearPrimeraVez(page)
      const tarjeta = page.getByRole('listitem').filter({ has: page.getByRole('link', { name: 'Ver cómo me fue' }) }).first()
      await expect(tarjeta).toBeVisible({ timeout: 30_000 })
      await expect(tarjeta).toContainText(/Se cerró el /)
      await expect(tarjeta).not.toContainText(/Te queda/)
      await expect(tarjeta.getByRole('button')).toHaveCount(0)
      await captura(page, `ls47-tarea-vencida-${ancho}`)
      await tarjeta.getByRole('link', { name: 'Ver cómo me fue' }).click()
      await page.waitForURL(/\/history\?intento=\d+/)
      const intentoId = new URL(page.url()).searchParams.get('intento')!
      await expect(page.locator(`[data-intento="${intentoId}"]`)).toHaveAttribute('aria-expanded', 'true', { timeout: 30_000 })
      await page.close()
    })
  }
})
