import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, preguntasSimuladas, sqlDeStaging } from './ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { llegarA } from './portal-ayudas'
import { rotuloDeUnidad } from '../lib/autodidacta'
import { AUTODIDACTA, AUTODIDACTA_PROGRESO as P, PORTAL } from '../lib/textos'

/**
 * P3-16 y P3-17 (C298 y C299) · «Elegí qué practicar» con «Todo el programa» como estado propio y la tarjeta «Tu avance». SIN IA (USD 0).
 *
 * Una invitada del portal (`/i/instituto-demo`, el instituto de `scripts/seed-staging-instituto-demo.ts`) entra a una materia, a 390 px:
 *   1. «Todo el programa» viene tildado, las unidades destildadas y «Generar» habilitado. Un toque a «Unidad 1» deja solo esa unidad,
 *      «Todo» destildado y «Generar» habilitado; la región viva (`aria-live`) anuncia «N temas elegidos»; lo que llega a
 *      `/api/generate-quiz` (atajado, con preguntas simuladas) son solo los temas de la unidad 1.
 *   2. Sin resultados no hay tarjeta «Tu avance». Con resultados sembrados por SQL, la tarjeta aparece DESPUÉS de «Elegí qué practicar»
 *      y antes de la grilla, con «N de M temas en Bien», sin desborde a 390.
 * `/api/autodidacta/<id>/trabajo-practico`, `/api/curriculum/parse-program` y `/api/quiz/grade-short-answer` se abortan y se cuentan: 0.
 *
 *   E2E_BASE=http://localhost:3000 npx playwright test e2e/p316-elegir-y-avance.spec.ts --workers=1 --retries=0   (con `npm run dev:staging`)
 *
 * Datos: solo `stg-`. La invitada se llama «stg-p316-<sufijo>» y se borra (con sus materias, resultados y usos) en el `afterAll`.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const SLUG = 'instituto-demo'
const MATERIA = 'Didáctica de la Matemática'
const NOMBRE = `stg-p316-${Date.now().toString(36)}`
const T = AUTODIDACTA.practicar
const E = PORTAL.entrar
/** El nombre accesible de la casilla de una unidad empieza con su rótulo (`rotuloDeUnidad`), seguido de «(N temas)». */
const alPrincipio = (texto: string) => new RegExp(`^${texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)

type Pedido = { topics?: { id: string; name: string }[] }
const pedidos: Pedido[] = []
const aIA: string[] = []
let sql: Awaited<ReturnType<typeof sqlDeStaging>> | undefined
let contexto: BrowserContext
let page: Page
let materiaId = 0
let invitadaId = ''
let rotulos: string[] = []
let temasDeLaUnidad1: string[] = []
let todosLosTemas: string[] = []

test.beforeAll(async ({ browser }) => {
  sql = await sqlDeStaging().catch(() => undefined)
  contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  page = await contexto.newPage()
  await page.route('**/api/generate-quiz', async (ruta) => {
    const pedido = ruta.request().postDataJSON() as (Pedido & { questionCount?: number }) | null
    pedidos.push({ topics: pedido?.topics })
    await ruta.fulfill({ json: { questions: preguntasSimuladas(Number(pedido?.questionCount) || 5) } })
  })
  for (const patron of ['**/api/autodidacta/*/trabajo-practico', '**/api/curriculum/parse-program', '**/api/quiz/grade-short-answer']) {
    await page.route(patron, async (ruta) => {
      aIA.push(`${ruta.request().method()} ${new URL(ruta.request().url()).pathname}`)
      await ruta.abort('blockedbyclient')
    })
  }
})

test.afterAll(async () => {
  try {
    if (sql) {
      const filas = (await sql`SELECT id FROM users WHERE name = ${NOMBRE} AND is_guest = TRUE`) as { id: string }[]
      // Todas las tablas con FK a `users` (scripts/*.sql: usos, resultados, teacher_programs, ai_usage_log, racha, pases, etc.) son
      // ON DELETE CASCADE o SET NULL: borrar la invitada las limpia. Sin `.catch` mudo: si el DELETE falla, el error se ve.
      for (const { id } of filas) {
        await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${id}`
        await sql`DELETE FROM autodidacta_usos WHERE user_id = ${id}`
        await sql`DELETE FROM teacher_programs WHERE user_id = ${id} AND personal = TRUE`
        await sql`DELETE FROM users WHERE id = ${id} AND is_guest = TRUE`
      }
    }
  } finally {
    await contexto?.close()
  }
})

test('1 · un toque a la Unidad 1 deja solo esa unidad, «Todo» destildado y «Generar» habilitado; se anuncia y se pide solo eso', async () => {
  test.skip(!sql, 'sin conexión a staging')
  test.setTimeout(120_000)
  await page.goto(`/i/${SLUG}`)
  await esperarHidratacion(page)
  await llegarA(page, MATERIA)
  await page.getByRole('button', { name: new RegExp(`^${MATERIA}`) }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel(E.campo, { exact: true }).fill(NOMBRE)
  await dialogo.getByRole('button', { name: E.boton(MATERIA), exact: true }).click()
  await page.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
  materiaId = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
  expect(materiaId).toBeGreaterThan(0)
  const [invitada] = (await sql!`SELECT id FROM users WHERE name = ${NOMBRE} AND is_guest = TRUE`) as { id: string }[]
  expect(invitada, 'la invitada del portal tiene que existir').toBeTruthy()
  invitadaId = invitada.id
  const [prog] = (await sql!`SELECT units FROM teacher_programs WHERE id = ${materiaId}`) as { units: { topics: { name: string }[] }[] | string }[]
  const unidades = (typeof prog.units === 'string' ? JSON.parse(prog.units) : prog.units) as { name: string; topics: { name: string }[] }[]
  expect(unidades.length, 'hace falta una materia con 2 o más unidades').toBeGreaterThanOrEqual(2)
  rotulos = unidades.map((u, i) => rotuloDeUnidad(i + 1, u.name))
  temasDeLaUnidad1 = unidades[0].topics.map((t) => t.name)
  todosLosTemas = unidades.flatMap((u) => u.topics.map((t) => t.name))

  await expect(page.getByRole('heading', { name: T.titulo })).toBeVisible({ timeout: 60_000 })
  const form = contenido(page).locator('[data-practicar-a-medida]')
  const todo = form.getByRole('checkbox', { name: T.todoElPrograma, exact: true })
  const unidad1 = form.getByRole('checkbox', { name: alPrincipio(rotulos[0]) })
  const unidad2 = form.getByRole('checkbox', { name: alPrincipio(rotulos[1]) })
  const generar = form.getByRole('button', { name: /^Generar/ })
  const viva = form.locator('[data-temas-elegidos]')

  // De entrada: todo el programa, las unidades se ven destildadas (las cubre «Todo») y se puede generar.
  await expect(todo).toBeChecked()
  await expect(unidad1).not.toBeChecked()
  await expect(unidad2).not.toBeChecked()
  await expect(generar).toBeEnabled()
  await expect(viva).toHaveText(T.temasElegidos(todosLosTemas.length))
  await expect(viva).toHaveAttribute('aria-live', 'polite')

  // Un toque.
  await unidad1.click()
  await expect(unidad1).toBeChecked()
  await expect(unidad2).not.toBeChecked()
  await expect(todo).not.toBeChecked()
  await expect(generar).toBeEnabled()
  await expect(viva).toHaveText(T.temasElegidos(temasDeLaUnidad1.length))

  // Lo que se pide son solo los temas de la unidad 1.
  await generar.click()
  await expect.poll(() => pedidos.length, { timeout: 60_000 }).toBe(1)
  expect(pedidos[0].topics?.map((t) => t.name).sort()).toEqual([...temasDeLaUnidad1].sort())
})

test('2 · sin resultados no hay «Tu avance»; con resultados sembrados va después del formulario y antes de la grilla (390)', async () => {
  test.skip(!materiaId || !invitadaId, 'depende del caso 1')
  test.setTimeout(120_000)
  // Sin resultados todavía: ni la práctica simulada guardó filas (la IA está atajada).
  await page.goto(`/autodidacta/${materiaId}`)
  await esperarHidratacion(page)
  await expect(page.getByRole('heading', { name: T.titulo })).toBeVisible({ timeout: 60_000 })
  await expect(contenido(page).locator('[data-resumen-de-avance]')).toHaveCount(0)

  const [bien, flojo] = todosLosTemas
  const por = JSON.stringify([
    { tema: bien, correctas: 3, total: 3 },
    { tema: flojo, correctas: 0, total: 2 },
  ])
  await sql!`
    INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES
      (${invitadaId}, ${materiaId}, 'practica', ${por}::jsonb, NOW() - INTERVAL '1 day')
  `
  await page.goto(`/autodidacta/${materiaId}`)
  await esperarHidratacion(page)
  const avance = contenido(page).locator('[data-resumen-de-avance]')
  await expect(avance.getByRole('heading', { name: P.avance.titulo })).toBeVisible({ timeout: 60_000 })
  await expect(avance.getByText(P.resumen(1, todosLosTemas.length))).toBeVisible()
  await expect(avance.getByRole('link', { name: P.avance.verPorUnidad })).toHaveAttribute('href', '#progreso-unidades')
  // La barra es decorativa: el dato está en texto.
  await expect(avance.locator('[data-avance-barra]')).toHaveAttribute('aria-hidden', 'true')

  // Orden: «Elegí qué practicar» -> «Tu avance» -> la grilla.
  const yPracticar = (await page.getByRole('heading', { name: T.titulo }).boundingBox())!.y
  const yAvance = (await avance.boundingBox())!.y
  const ySabes = (await page.getByRole('heading', { name: AUTODIDACTA.loQueSabes }).boundingBox())!.y
  expect(yPracticar, '«Tu avance» va después de «Elegí qué practicar»').toBeLessThan(yAvance)
  expect(yAvance, '«Tu avance» va antes de la grilla').toBeLessThan(ySabes)

  const { ancho, visible } = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect(ancho, 'desborde horizontal a 390').toBeLessThanOrEqual(visible)
  expect(aIA, 'rutas de IA pedidas').toEqual([])
})
