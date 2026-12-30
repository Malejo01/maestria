import { expect, test } from '@playwright/test'
import { alumnaNueva, borrarAlumnaNueva, marca, responderUna, simularGeneracion } from './ayudas'
import { esperarHidratacion } from './az-ayudas'
import { AUTODIDACTA, GUARDADO_DEL_RESULTADO } from '../lib/textos'

/**
 * EQH2 · «Me preparo solo»: si el diagnóstico no se pudo guardar, «Ver mi plan» no lo pierde. Lo manda otra vez; si tampoco llega se
 * queda en los resultados con «Reintentar» enfocado, y cuando llega abre el plan (antes se iba y ofrecía el diagnóstico de nuevo).
 *
 * Alumna nueva en staging, borrada al final. IA simulada.
 *   E2E_BASE=http://localhost:3410 npx playwright test e2e/eqh2-el-diagnostico-no-se-pierde.spec.ts
 */
let alumna = ''
test.use({ viewport: { width: 390, height: 844 }, trace: 'off' })
test.afterAll(async () => borrarAlumnaNueva(alumna))

test('sin conexión con el servidor se queda; cuando vuelve, llega al plan', async ({ page }) => {
  test.setTimeout(240_000)
  alumna = await alumnaNueva(page, 'eqh2')
  await simularGeneracion(page, { diagnostico: { userId: alumna } })
  await page.route('**/api/curriculum/parse-program', (ruta) =>
    ruta.fulfill({ json: { units: [{ name: 'Unidad 1', topics: [{ name: 'El concepto de cultura' }, { name: 'Ritos de paso' }] }], area: 'sociales', areaConfianza: 0.9, extractionMethod: 'ai' } }),
  )
  await page.goto('/practicar')
  await page.getByRole('link', { name: new RegExp(AUTODIDACTA.entradaPracticar.titulo) }).click()
  await page.locator('input[type="file"]').setInputFiles({ name: 'programa.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 programa de prueba') })
  const nombre = `E2E · EQH2 ${marca()}`
  await page.getByLabel('Nombre de la materia', { exact: true }).fill(nombre)
  await page.getByLabel('Fecha del examen', { exact: true }).fill(new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10))
  await page.getByRole('button', { name: 'Crear mi materia' }).click()
  await expect(page.getByRole('heading', { name: nombre })).toBeVisible({ timeout: 60_000 })

  let envios = 0
  await page.route('**/api/autodidacta/*/resultados', async (ruta) => {
    envios += 1
    if (envios <= 2) await ruta.fulfill({ status: 503, json: { error: 'x' } })
    else await ruta.continue()
  })

  await esperarHidratacion(page)
  await page.getByRole('button', { name: 'Hacer el diagnóstico' }).click()
  for (let i = 0; i < 5; i++) await responderUna(page)

  const verPlan = page.getByRole('link', { name: AUTODIDACTA.verMiPlan })
  await expect(page.getByText(GUARDADO_DEL_RESULTADO.noSeGuardoElAvance)).toBeVisible({ timeout: 30_000 })
  await verPlan.click()
  await expect.poll(() => envios).toBe(2)
  await expect(page.getByRole('button', { name: GUARDADO_DEL_RESULTADO.reintentar })).toBeFocused()

  await verPlan.click()
  await expect(page.getByRole('heading', { name: 'Tu plan hasta el examen' })).toBeVisible({ timeout: 60_000 })
  expect(envios).toBe(3)
})
