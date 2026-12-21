import { expect, test } from '@playwright/test'
import { contenido, entrarConId, preguntasSimuladas } from './ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'

/**
 * Tanda BW · BW2 y BW3 — «Elegí qué practicar» en la materia (portal y «Me preparo solo»), con la IA SIMULADA (USD 0).
 *
 * Afirma lo que llega a `/api/generate-quiz`: los temas tildados, la cantidad (escrita, hasta 30) y los tipos de pregunta,
 * y que sin tipos o con una cantidad fuera de 1 a 30 el botón no deja generar.
 *
 *   BW2_USER_ID=<usuario de staging> BW2_MATERIA_ID=<materia personal de ese usuario, con 2 o más unidades> \
 *     npx playwright test e2e/bw2-elegir-que-practicar.spec.ts --workers=1      (con `npm run dev:staging`)
 *
 * Los textos están copiados de `lib/textos.ts` (AUTODIDACTA.practicar) como literales, igual que en los demás e2e.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.skip(!process.env.BW2_USER_ID || !process.env.BW2_MATERIA_ID, 'Hace falta BW2_USER_ID y BW2_MATERIA_ID (ver arriba)')

type Pedido = { questionCount?: number; questionTypes?: string[]; topics?: { id: string; name: string }[] }
const pedidos: Pedido[] = []

test.beforeEach(async ({ page }) => {
  pedidos.length = 0
  await page.route('**/api/generate-quiz', async (ruta) => {
    const pedido = ruta.request().postDataJSON() as Pedido
    pedidos.push(pedido)
    await ruta.fulfill({ json: { questions: preguntasSimuladas(Number(pedido.questionCount) || 5) } })
  })
  await entrarConId(page, process.env.BW2_USER_ID as string)
  await page.goto(`/autodidacta/${process.env.BW2_MATERIA_ID}`)
  await esperarHidratacion(page)
  await expect(page.getByRole('heading', { name: 'Elegí qué practicar' })).toBeVisible()
})

test('BW2 · una unidad, 12 preguntas escritas y sin verdadero o falso: eso llega al servidor', async ({ page }) => {
  const practicar = contenido(page).locator('[data-practicar-a-medida]')
  await practicar.getByRole('checkbox').nth(1).check() // la primera unidad (el 0 es «Todo el programa»)
  const campo = practicar.getByLabel(/^Otra cantidad/)
  await campo.fill('')
  await expect(practicar.getByRole('button', { name: /^Generar/ })).toBeDisabled()
  await campo.fill('12')
  await practicar.getByRole('button', { name: /Verdadero o falso/ }).click()
  await expect(practicar.getByRole('button', { name: 'Generar 12 preguntas' })).toBeEnabled()
  await practicar.getByRole('button', { name: 'Generar 12 preguntas' }).click()
  await page.getByRole('radio').first().waitFor({ state: 'visible', timeout: 30_000 })

  expect(pedidos).toHaveLength(1)
  expect(pedidos[0].questionCount).toBe(12)
  expect(pedidos[0].questionTypes?.length).toBeGreaterThan(0)
  expect(pedidos[0].questionTypes).not.toContain('true_false')
  expect(pedidos[0].topics?.length).toBeGreaterThan(0)
})

test('BW2 · 30 es el máximo: 31 no deja generar y 30 llega entero', async ({ page }) => {
  const practicar = contenido(page).locator('[data-practicar-a-medida]')
  await practicar.getByLabel('Todo el programa', { exact: true }).check()
  const campo = practicar.getByLabel(/^Otra cantidad/)
  await campo.fill('31')
  await expect(practicar.getByRole('button', { name: /^Generar/ })).toBeDisabled()
  await expect(practicar.getByText('Elegí entre 1 y 30 preguntas.')).toBeVisible()
  await campo.fill('30')
  await practicar.getByRole('button', { name: 'Generar 30 preguntas' }).click()
  await page.getByRole('radio').first().waitFor({ state: 'visible', timeout: 30_000 })
  expect(pedidos[0].questionCount).toBe(30)
})

test('BW2 · sin ningún tipo tildado no deja generar y dice por qué', async ({ page }) => {
  const practicar = contenido(page).locator('[data-practicar-a-medida]')
  await practicar.getByLabel('Todo el programa', { exact: true }).check()
  const tipos = practicar.locator('[data-tipo-de-pregunta]')
  for (const tipo of await tipos.all()) if ((await tipo.getAttribute('aria-pressed')) === 'true') await tipo.click()
  await expect(practicar.getByText('Tildá al menos un tipo de pregunta para generar.')).toBeVisible()
  await expect(practicar.getByRole('button', { name: /^Generar/ })).toBeDisabled()
  expect(pedidos).toHaveLength(0)
})

test('BW3 · cada opción explica qué es', async ({ page }) => {
  const practicar = contenido(page).locator('[data-practicar-a-medida]')
  await expect(practicar.getByText(/Preguntas para responder rápido/)).toBeVisible()
  await expect(practicar.getByText(/Consignas para desarrollar con tus palabras|consignas para desarrollar con tus palabras/)).toBeVisible()
})
