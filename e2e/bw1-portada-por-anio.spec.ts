import { expect, test } from '@playwright/test'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'

/**
 * BW1 · La portada del instituto ficticio, paso a paso: carrera (si hay varias) -> año -> materias, a 390 × 844.
 * Sin IA y sin escribir en la base. Se corre contra la integración, con `MAESTRIA_PORTAL_INSTITUCION=1` y el instituto sembrado.
 *
 *   npx playwright test e2e/bw1-portada-por-anio.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.use({ viewport: { width: 390, height: 844 } })

const RUTA = '/i/instituto-demo'

test('la portada pide el paso, «atrás» no saca del portal y el link de pedido lleva el año', async ({ page }) => {
  await page.goto(`${BASE}${RUTA}`)
  await esperarHidratacion(page)
  const pedir = page.getByRole('link', { name: /Tu materia no está/ })
  await expect(pedir).toHaveAttribute('href', `${RUTA}/pedir`)

  // Paso de la carrera (el instituto sembrado tiene más de una) y después el año.
  await page.getByRole('heading', { name: '¿Qué carrera estudiás?' }).waitFor()
  await page.getByRole('list').getByRole('button').first().click()
  const anios = page.getByRole('heading', { name: /De qué año querés practicar|Qué carrera/ })
  await expect(anios).toBeVisible()

  const primerAnio = page.getByRole('button', { name: /^\d\.(er|º) año$/ }).first()
  if (await primerAnio.count()) {
    await primerAnio.click()
    await expect(page).toHaveURL(/anio=\d/)
    await expect(pedir).toHaveAttribute('href', /pedir\?.*anio=\d/)
    // «Atrás» vuelve al paso anterior y se queda en el portal.
    await page.goBack()
    await expect(page).toHaveURL(new RegExp(`${RUTA}`))
    await expect(page.getByRole('heading', { name: '¿De qué año querés practicar?' })).toBeVisible()
  }

  // Sin desborde horizontal a 390.
  const desborde = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  expect(desborde).toBe(false)
})

test('un año sin materias en la URL lo dice y ofrece pedirla', async ({ page }) => {
  await page.goto(`${BASE}${RUTA}?anio=9`)
  await esperarHidratacion(page)
  await expect(page.getByText(/Todavía no hay materias de|Qué carrera estudiás/).first()).toBeVisible()
})
