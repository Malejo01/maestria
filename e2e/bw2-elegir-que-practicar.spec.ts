import { expect, test } from '@playwright/test'
import { contenido, entrarConId, preguntasSimuladas, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'

/**
 * Tanda BW · BW2 y BW3 — «Elegí qué practicar» en la materia (portal y «Me preparo solo»), con la IA SIMULADA (USD 0).
 *
 * Afirma lo que llega a `/api/generate-quiz`: los temas tildados, la cantidad (escrita, hasta 30) y los tipos de pregunta,
 * y que sin tipos o con una cantidad fuera de 1 a 30 el botón no deja generar.
 *
 *   npx playwright test e2e/bw2-elegir-que-practicar.spec.ts --workers=1      (con `npm run dev:staging`)
 *
 * Sin `BW2_USER_ID` y `BW2_MATERIA_ID` siembra su propia alumna «eqa-bw2…» con una materia de dos unidades, y la borra al final.
 *
 * Los textos están copiados de `lib/textos.ts` (AUTODIDACTA.practicar) como literales, igual que en los demás e2e.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PROPIO = !process.env.BW2_USER_ID || !process.env.BW2_MATERIA_ID
const SUFIJO = Date.now().toString(36)
const usuarioId = process.env.BW2_USER_ID ?? `eqa-bw2-${SUFIJO}`
let materiaId = Number(process.env.BW2_MATERIA_ID ?? 0)
const UNIDADES = [
  { name: 'Unidad 1: La célula', topics: [{ name: 'Estructura de la célula' }, { name: 'Organelas' }] },
  { name: 'Unidad 2: Genética', topics: [{ name: 'ADN y genes' }, { name: 'Mutaciones' }] },
]

test.beforeAll(async ({ browser }) => {
  if (!PROPIO) return
  const sql = await sqlDeStaging()
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${usuarioId}, ${`${usuarioId}@example.com`}, 'Alumna Prueba EQA', 'ALUMNO', true, NOW(), NOW())
  `
  const contexto = await browser.newContext({ baseURL: test.info().project.use.baseURL })
  const p = await contexto.newPage()
  await entrarConId(p, usuarioId)
  const creada = await p.request.post('/api/autodidacta/materias', {
    data: { nombre: `eqa-bw2 Biología ${SUFIJO}`, unidades: UNIDADES, area: 'ciencias_naturales', fechaExamen: new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10) },
  })
  expect(creada.ok(), await creada.text()).toBe(true)
  materiaId = ((await creada.json()) as { id: number }).id
  await contexto.close()
})

test.afterAll(async () => {
  if (!PROPIO) return
  const sql = await sqlDeStaging()
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ${usuarioId}`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${usuarioId}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ${usuarioId}`.catch(() => {})
})

type Pedido = { questionCount?: number; questionTypes?: string[]; topics?: { id: string; name: string }[] }
const pedidos: Pedido[] = []

test.beforeEach(async ({ page }) => {
  pedidos.length = 0
  await page.route('**/api/generate-quiz', async (ruta) => {
    const pedido = ruta.request().postDataJSON() as Pedido
    pedidos.push(pedido)
    await ruta.fulfill({ json: { questions: preguntasSimuladas(Number(pedido.questionCount) || 5) } })
  })
  await sinPrimeraVez(page.context())
  await entrarConId(page, usuarioId)
  await page.goto(`/autodidacta/${materiaId}`)
  await esperarHidratacion(page)
  // Con cuenta y sin diagnóstico, «Practicá» llega plegado (BX2).
  const plegado = contenido(page).locator('summary').getByText('Prefiero practicar sin diagnóstico', { exact: true })
  const titulo = page.getByRole('heading', { name: 'Elegí qué practicar' })
  await expect(plegado.or(titulo).first()).toBeVisible()
  if (await plegado.isVisible()) await plegado.click()
  await expect(titulo).toBeVisible()
})

test('L20 (C408) · llega con «Todo el programa» elegido y «Generar» habilitado', async ({ page }) => {
  const practicar = contenido(page).locator('[data-practicar-a-medida]')
  await expect(practicar.getByLabel('Todo el programa', { exact: true })).toBeChecked()
  await expect(practicar.getByRole('button', { name: /^Empezar/ })).toBeEnabled()
})

test('BW2 · una unidad, 12 preguntas escritas y sin verdadero o falso: eso llega al servidor', async ({ page }) => {
  const practicar = contenido(page).locator('[data-practicar-a-medida]')
  await practicar.getByRole('checkbox').nth(1).check() // la primera unidad (el 0 es «Todo el programa»)
  await expect(practicar.getByLabel('Todo el programa', { exact: true })).not.toBeChecked()
  const campo = practicar.getByLabel(/^Otra cantidad/)
  await campo.fill('')
  await expect(practicar.getByRole('button', { name: /^Empezar/ })).toBeDisabled()
  await campo.fill('12')
  await practicar.getByRole('button', { name: /Verdadero o falso/ }).click()
  await expect(practicar.getByRole('button', { name: 'Empezar con 12 preguntas' })).toBeEnabled()
  await practicar.getByRole('button', { name: 'Empezar con 12 preguntas' }).click()
  await page.getByRole('radio').first().waitFor({ state: 'visible', timeout: 30_000 })

  expect(pedidos).toHaveLength(1)
  expect(pedidos[0].questionCount).toBe(12)
  expect(pedidos[0].questionTypes?.length).toBeGreaterThan(0)
  expect(pedidos[0].questionTypes).not.toContain('true_false')
  const pedidas = pedidos[0].topics?.map((t) => t.name) ?? []
  expect(pedidas.length).toBeGreaterThan(0)
  if (PROPIO) expect(UNIDADES[0].topics.map((t) => t.name), 'solo temas de la unidad 1').toEqual(expect.arrayContaining(pedidas))
})

test('BW2 · 30 es el máximo: 31 no deja generar y 30 llega entero', async ({ page }) => {
  const practicar = contenido(page).locator('[data-practicar-a-medida]')
  await practicar.getByLabel('Todo el programa', { exact: true }).check()
  const campo = practicar.getByLabel(/^Otra cantidad/)
  await campo.fill('31')
  await expect(practicar.getByRole('button', { name: /^Empezar/ })).toBeDisabled()
  await expect(practicar.getByText('Elegí entre 1 y 30 preguntas.')).toBeVisible()
  await campo.fill('30')
  await practicar.getByRole('button', { name: 'Empezar con 30 preguntas' }).click()
  await page.getByRole('radio').first().waitFor({ state: 'visible', timeout: 30_000 })
  expect(pedidos[0].questionCount).toBe(30)
})

test('BW2 · sin ningún tipo tildado no deja generar y dice por qué', async ({ page }) => {
  const practicar = contenido(page).locator('[data-practicar-a-medida]')
  await practicar.getByLabel('Todo el programa', { exact: true }).check()
  const tipos = practicar.locator('[data-tipo-de-pregunta]')
  for (const tipo of await tipos.all()) if ((await tipo.getAttribute('aria-pressed')) === 'true') await tipo.click()
  await expect(practicar.getByText('Tildá al menos un tipo de pregunta para empezar.')).toBeVisible()
  await expect(practicar.getByRole('button', { name: /^Empezar/ })).toBeDisabled()
  expect(pedidos).toHaveLength(0)
})

test('BW3 · cada opción explica qué es', async ({ page }) => {
  const practicar = contenido(page).locator('[data-practicar-a-medida]')
  await expect(practicar.getByText(/Preguntas para responder rápido/)).toBeVisible()
  await expect(practicar.getByText(/Consignas para desarrollar con tus palabras|consignas para desarrollar con tus palabras/)).toBeVisible()
})
