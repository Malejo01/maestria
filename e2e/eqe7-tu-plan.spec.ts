/**
 * EQE7.1 (K14) en el navegador: «Tu plan» en Mi cuenta. Con plan pago, por vencer, con un pago empezado y sin pagar (no se dice nada) y
 * con uno que Mercado Pago ya informó («en revisión», sin invitar a pagar otra vez). Datos `eqe7-` creados y borrados por el spec.
 *
 *   E2E_BASE=http://localhost:3410 npx playwright test e2e/eqe7-tu-plan.spec.ts --workers=1
 */
import { expect, test, type BrowserContext } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

for (const ancho of [390, 1280]) {
  test(`Tu plan a ${ancho}`, async ({ browser }) => {
    test.setTimeout(240_000)
    const sql = await sqlDeStaging()
    const id = `eqe7-doc-${ancho}-${Date.now().toString(36)}`
    let contexto: BrowserContext | null = null
    try {
      await crearDocente(sql, { id, nombre: 'eqe7 Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 1 })
      contexto = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: ancho === 390 ? 844 : 800 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
      await sinPrimeraVez(contexto)
      const page = await contexto.newPage()
      await entrarConId(page, id)
      const abrir = async () => {
        await page.goto('/cuenta', { timeout: 120_000 })
        await esperarHidratacion(page)
      }
      const caja = contenido(page).locator('[data-tu-plan]')

      await abrir()
      await expect(caja.getByRole('heading', { name: 'Tu plan' })).toBeVisible({ timeout: 60_000 })
      await expect(caja).toContainText('Plan Particular')
      await expect(caja).toContainText(/Vence el \d/)
      await expect(caja.getByRole('link')).toHaveCount(0)

      await sql`UPDATE users SET plan_vence_el = NOW() + INTERVAL '3 days' WHERE id = ${id}`
      // Tocó «Pagar» y se fue: Mercado Pago no informó nada.
      await sql`INSERT INTO pagos (user_id, plan, forma, monto_lista, monto) VALUES (${id}, 'particular', 'mensual', 100, 100)`
      await abrir()
      await expect(caja).toContainText(/Vence en \d días/)
      await expect(caja).toContainText(/Vence el \d/)
      await expect(caja.getByRole('link', { name: 'Renovar' })).toHaveAttribute('href', '/precios')
      await expect(caja.locator('[data-pago-en-revision]')).toHaveCount(0)
      await page.screenshot({ path: `${carpetaDeCapturas('eqe')}/eqe7-por-vencer-${ancho}.png` })

      await sql`UPDATE pagos SET mp_payment_id = ${`eqe7-${id}`} WHERE user_id = ${id}`
      await abrir()
      await expect(caja.locator('[data-pago-en-revision]')).toContainText('Tu pago está en revisión')
      await expect(caja.getByRole('link', { name: 'Renovar' })).toHaveCount(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
      for (const tema of ['claro', 'oscuro']) {
        await page.evaluate((t) => { document.documentElement.dataset.theme = t }, tema)
        await page.waitForTimeout(700)
        await sinViolacionesGraves(page, `Mi cuenta a ${ancho} (${tema})`)
      }
      await page.evaluate(() => { document.documentElement.dataset.theme = 'claro' })
      await page.screenshot({ path: `${carpetaDeCapturas('eqe')}/eqe7-en-revision-${ancho}.png` })
    } finally {
      await contexto?.close().catch(() => {})
      // Antes que la cuenta: con la 086, al borrarla el pago queda sin persona.
      await sql`DELETE FROM pagos WHERE user_id = ${id}`
      await borrarTodo(sql, id)
    }
  })
}
