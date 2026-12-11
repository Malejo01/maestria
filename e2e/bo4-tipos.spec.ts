import { expect, test } from '@playwright/test'
import { DOCENTE, entrarComo } from './ayudas'
import { saltearPrimeraVez } from './az-ayudas'

/** BO4 · En Armar, el primer toque sobre otro tipo reemplaza al de defecto; después suma y quita. Sin generar nada. */
for (const ancho of [390, 1280]) {
  test(`BO4 · selector de tipos a ${ancho} px`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 900 })
    await entrarComo(page, DOCENTE)
    await saltearPrimeraVez(page)
    await page.goto('/teacher?seccion=tareas')
    await page.getByRole('navigation', { name: 'Tareas' }).getByRole('button', { name: 'Armar' }).click()
    await page.screenshot({ path: `docs/capturas/bo4/00-armar-${ancho}.png` })
    await page.getByRole('button', { name: /^Elegir E2E · Geografía/ }).first().click()
    await page.getByText(/^Unidad 1/).first().click()
    await page.screenshot({ path: `docs/capturas/bo4/00b-materia-${ancho}.png` })
    await page.getByRole('button', { name: /^Generar cuestionario/ }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Cambiar', exact: true }).click()
    await page.screenshot({ path: `docs/capturas/bo4/00c-generar-${ancho}.png` })
    const tipos = page.locator('[data-tipo-de-pregunta]').first()
    await tipos.scrollIntoViewIfNeeded()
    const pulsado = (t: string) => page.locator(`[data-tipo-de-pregunta="${t}"]`).getAttribute('aria-pressed')
    expect(await pulsado('multiple_choice')).toBe('true')
    await page.waitForTimeout(500) // deja terminar la transición de color antes de la captura
    await page.screenshot({ path: `docs/capturas/bo4/01-defecto-${ancho}.png` })

    await page.locator('[data-tipo-de-pregunta="true_false"]').click()
    expect(await pulsado('multiple_choice')).toBe('false')
    expect(await pulsado('true_false')).toBe('true')
    await expect(page.locator('[data-aviso-de-reemplazo]')).toContainText('Elegiste Verdadero o falso')
    await page.waitForTimeout(500) // deja terminar la transición de color antes de la captura
    await page.screenshot({ path: `docs/capturas/bo4/02-primer-toque-${ancho}.png` })

    await page.locator('[data-tipo-de-pregunta="short_answer"]').click()
    expect(await pulsado('true_false')).toBe('true')
    expect(await pulsado('short_answer')).toBe('true')
    await page.locator('[data-tipo-de-pregunta="true_false"]').click()
    await page.locator('[data-tipo-de-pregunta="short_answer"]').click() // el último no se quita
    expect(await pulsado('short_answer')).toBe('true')
    const caja = await page.locator('[data-tipo-de-pregunta="short_answer"]').boundingBox()
    expect(caja!.height).toBeGreaterThanOrEqual(44)
    await page.waitForTimeout(500) // deja terminar la transición de color antes de la captura
    await page.screenshot({ path: `docs/capturas/bo4/03-suma-y-quita-${ancho}.png` })
  })
}
