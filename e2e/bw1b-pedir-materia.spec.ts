import AxeBuilder from '@axe-core/playwright'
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

/**
 * COM8a · La casilla «Avisame por mail cuando esté lista» (con la 083 corrida en staging). Con la IA interceptada, a 390 px:
 * sin tildar y deshabilitada mientras no hay email; con el email, se tilda y el cuerpo interceptado lleva `avisame`; sin tildar, no.
 * Que el servidor guarde la fila y no el email en la marca lo cubren los tests de la ruta, no este e2e. Con el aviso apagado (sin la
 * 083 o sin el envío de mail) el formulario no muestra la casilla ni pide email (L57, C682): corre el test de abajo y este se saltea.
 */
test('COM8a · la casilla «Avisame» aparece sin tildar y deshabilitada sin email; tildada, el pedido lleva avisame (IA interceptada)', async ({ page }) => {
  const cuerpos: string[] = []
  await page.route('**/api/i/instituto-demo/pedir-materia', async (route) => {
    cuerpos.push(route.request().postData() ?? '')
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) })
  })
  await page.route('**/api/i/instituto-demo/entrar', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, nombre: 'Ana', esInvitado: true, creado: true }) }))

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(RUTA)
  await esperarHidratacion(page)
  const casilla = page.getByLabel('Avisame por mail cuando esté lista', { exact: true })
  test.skip((await casilla.count()) === 0, 'Con el aviso apagado el formulario no muestra la casilla (lo cubre el test de C682)')

  await expect(casilla).not.toBeChecked()
  await expect(casilla).toBeDisabled()

  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  expect(violations.filter((v) => ['serious', 'critical'].includes(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), 'axe a 390 px').toEqual([])

  await page.getByLabel('Tu nombre', { exact: true }).fill('Ana Prueba COM8')
  await page.getByLabel('Nombre de la materia', { exact: true }).fill('stg-com8-materia (ficticia)')
  await page.getByLabel('Programa de la materia', { exact: true }).setInputFiles(PROGRAMA)
  await elegirCarreraSiLaPide(page)

  // Con email y SIN tildar: el cuerpo no lleva avisame.
  await page.getByLabel('Tu email (opcional)', { exact: true }).fill('stg-com8-1@example.com')
  await expect(casilla).toBeEnabled()
  await expect(casilla).not.toBeChecked()
  await page.getByRole('button', { name: 'Enviar el pedido' }).click()
  await expect(page.getByText('¡Gracias! Lo revisamos y, cuando esté para practicar, va a aparecer en esta página.')).toBeVisible()
  expect(cuerpos).toHaveLength(1)
  expect(cuerpos[0]).not.toContain('name="avisame"')

  // Otro pedido, con el email y TILDADA: el cuerpo lleva avisame: true.
  await page.getByRole('button', { name: 'Pedir otra materia' }).click()
  await expect(casilla).not.toBeChecked()
  await expect(casilla).toBeDisabled()
  await page.getByLabel('Nombre de la materia', { exact: true }).fill('stg-com8-materia dos (ficticia)')
  await page.getByLabel('Programa de la materia', { exact: true }).setInputFiles(PROGRAMA)
  await elegirCarreraSiLaPide(page)
  await page.getByLabel('Tu email (opcional)', { exact: true }).fill('stg-com8-1@example.com')
  await casilla.check()
  await expect(casilla).toBeChecked()
  await page.getByRole('button', { name: 'Enviar el pedido' }).click()
  await expect(page.getByText('¡Gracias! Lo revisamos y, cuando esté para practicar, va a aparecer en esta página.')).toBeVisible()
  expect(cuerpos).toHaveLength(2)
  expect(cuerpos[1]).toMatch(/name="avisame"\r?\n\r?\ntrue/)
})

test('C682 · con el aviso apagado no se pide el email, y el pedido sale igual (IA interceptada)', async ({ page }) => {
  const cuerpos: string[] = []
  await page.route('**/api/i/instituto-demo/pedir-materia', async (route) => {
    cuerpos.push(route.request().postData() ?? '')
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) })
  })
  await page.route('**/api/i/instituto-demo/entrar', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, nombre: 'Ana', esInvitado: true, creado: true }) }))

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(RUTA)
  await esperarHidratacion(page)
  test.skip((await page.getByLabel('Avisame por mail cuando esté lista', { exact: true }).count()) > 0, 'Con el aviso prendido el email se pide (lo cubre el test de COM8a)')

  await expect(page.getByLabel('Tu email (opcional)', { exact: true })).toHaveCount(0)
  await expect(page.locator('input[type="email"]')).toHaveCount(0)

  await page.getByLabel('Tu nombre', { exact: true }).fill('Ana Prueba C682')
  await page.getByLabel('Nombre de la materia', { exact: true }).fill('Lengua sin aviso (ficticia)')
  await page.getByLabel('Programa de la materia', { exact: true }).setInputFiles(PROGRAMA)
  await elegirCarreraSiLaPide(page)
  await page.getByRole('button', { name: 'Enviar el pedido' }).click()
  await expect(page.getByText('¡Gracias! Lo revisamos y, cuando esté para practicar, va a aparecer en esta página.')).toBeVisible()
  expect(cuerpos).toHaveLength(1)
  expect(cuerpos[0]).toContain('name="nombre"')
  expect(cuerpos[0]).not.toContain('name="email"')
  expect(cuerpos[0]).not.toContain('name="avisame"')
})
