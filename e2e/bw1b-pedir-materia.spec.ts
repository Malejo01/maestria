import { expect, test } from '@playwright/test'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'

/**
 * Tanda BW · BW1b · e2e de «Pedí tu materia» (`/i/instituto-demo/pedir`), con la lectura de la IA INTERCEPTADA (USD 0).
 *
 *   npx playwright test e2e/bw1b-pedir-materia.spec.ts --workers=1   (con el servidor de staging y MAESTRIA_PORTAL_INSTITUCION=1)
 *
 * Se intercepta `POST /api/i/instituto-demo/pedir-materia`: el e2e prueba el formulario (año precargado desde `?anio`, validaciones,
 * el mensaje de gracias y los errores), no la lectura real ni el borrador (eso lo cubren los tests de la ruta y el recorrido BW6).
 * Instituto sembrado por `scripts/seed-staging-instituto-demo.ts` (ficticio).
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const RUTA = '/i/instituto-demo/pedir?anio=2'
const PROGRAMA = { name: 'programa-ficticio.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 ficticio') }

/** El Instituto Demo tiene más de una carrera: el formulario la pide. */
async function elegirCarreraSiLaPide(page: import('@playwright/test').Page) {
  const carrera = page.getByLabel('Carrera', { exact: true })
  if ((await carrera.count()) === 0) return
  const opciones = await carrera.locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value).filter(Boolean))
  await carrera.selectOption(opciones[0])
}

test('el año viene precargado, valida y muestra el agradecimiento (IA interceptada)', async ({ page }) => {
  let pedidos = 0
  await page.route('**/api/i/instituto-demo/pedir-materia', async (route) => {
    pedidos++
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) })
  })
  await page.route('**/api/i/instituto-demo/entrar', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, nombre: 'Ana', esInvitado: true, creado: true }) }))

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(RUTA)
  await esperarHidratacion(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Pedí tu materia' })).toBeVisible()
  await expect(page.getByLabel('Año', { exact: true })).toHaveValue('2')

  // Sin nada completo: avisa y no manda.
  await page.getByRole('button', { name: 'Enviar el pedido' }).click()
  await expect(page.getByText('Escribí el nombre de la materia.')).toBeVisible()
  await expect(page.getByText('Elegí el programa en PDF o Word.')).toBeVisible()
  expect(pedidos).toBe(0)

  // Un archivo que no es PDF ni Word.
  await page.getByLabel('Programa de la materia', { exact: true }).setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from('x') })
  await expect(page.getByText('Tiene que ser un PDF o un Word (.doc o .docx).')).toBeVisible()

  await page.getByLabel('Tu nombre', { exact: true }).fill('Ana Prueba BW1b')
  await page.getByLabel('Nombre de la materia', { exact: true }).fill('Lengua y Literatura (ficticia)')
  await page.getByLabel('Programa de la materia', { exact: true }).setInputFiles(PROGRAMA)
  await elegirCarreraSiLaPide(page)
  await page.getByRole('button', { name: 'Enviar el pedido' }).click()
  await expect(page.getByText('¡Gracias! Lo revisamos y, cuando esté para practicar, va a aparecer en esta página.')).toBeVisible()
  expect(pedidos).toBe(1)
})

test('un tope del servidor se muestra como mensaje, sin romper el formulario', async ({ page }) => {
  await page.route('**/api/i/instituto-demo/pedir-materia', (route) =>
    route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: 'Ya pediste 3 materias hoy. Mañana podés pedir más.' }) }),
  )
  await page.route('**/api/i/instituto-demo/entrar', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) }))
  await page.goto(RUTA)
  await esperarHidratacion(page)
  await page.getByLabel('Tu nombre', { exact: true }).fill('Ana Prueba BW1b')
  await page.getByLabel('Nombre de la materia', { exact: true }).fill('Historia (ficticia)')
  await page.getByLabel('Programa de la materia', { exact: true }).setInputFiles(PROGRAMA)
  await elegirCarreraSiLaPide(page)
  await page.getByRole('button', { name: 'Enviar el pedido' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Ya pediste 3 materias hoy' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Enviar el pedido' })).toBeEnabled()
})
