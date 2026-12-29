import { expect, test } from '@playwright/test'
import { BASE } from './base'

/**
 * L45 · C573: las páginas legales se leen sin JavaScript. No entra nadie ni se escribe nada.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l45-el-visitante.spec.ts --workers=1
 */
for (const [ruta, titulo, texto] of [
  ['/privacidad', 'Política de Privacidad y Tratamiento de Datos Personales', '1. Identidad del Responsable'],
  ['/terminos', 'Términos y Condiciones de Uso', '1. Aceptación de los Términos'],
] as const) {
  test(`${ruta} se lee sin JavaScript`, async ({ browser }) => {
    const contexto = await browser.newContext({ baseURL: BASE, javaScriptEnabled: false, viewport: { width: 390, height: 844 }, locale: 'es-AR' })
    const pagina = await contexto.newPage()
    await pagina.goto(ruta)
    await expect(pagina.getByRole('heading', { level: 1, name: titulo })).toBeVisible({ timeout: 60_000 })
    await expect(pagina.getByRole('heading', { level: 2, name: texto })).toBeVisible()
    await expect(pagina.getByText('Cargando la pantalla')).toHaveCount(0)
    await expect(pagina.getByRole('link', { name: 'Ingresar', exact: true })).toBeVisible()
    await contexto.close()
  })
}
