import { expect, test, type Page } from '@playwright/test'
import { ALUMNA, DOCENTE, entrarComo } from './ayudas'
import { saltearPrimeraVez } from './az-ayudas'
import { carpetaDeCapturas } from './capturas'

/** BO4 · En Armar, el primer toque sobre otro tipo reemplaza al de defecto; después suma y quita. Sin generar nada. */
for (const ancho of [390, 1280]) {
  test(`BO4 · selector de tipos a ${ancho} px`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 900 })
    await entrarComo(page, DOCENTE)
    await saltearPrimeraVez(page)
    await page.goto('/teacher?seccion=tareas')
    await page.getByRole('navigation', { name: 'Tareas' }).getByRole('button', { name: 'Armar' }).click()
    await page.screenshot({ path: carpetaDeCapturas(`bo4/00-armar-${ancho}.png`) })
    await page.getByRole('button', { name: /^Elegir E2E · Geografía/ }).first().click()
    await page.getByText(/^Unidad 1/).first().click()
    await page.screenshot({ path: carpetaDeCapturas(`bo4/00b-materia-${ancho}.png`) })
    await page.getByRole('button', { name: /^Generar cuestionario/ }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Cambiar', exact: true }).click()
    await page.screenshot({ path: carpetaDeCapturas(`bo4/00c-generar-${ancho}.png`) })
    const tipos = page.locator('[data-tipo-de-pregunta]').first()
    await tipos.scrollIntoViewIfNeeded()
    const pulsado = (t: string) => page.locator(`[data-tipo-de-pregunta="${t}"]`).getAttribute('aria-pressed')
    expect(await pulsado('multiple_choice')).toBe('true')
    await page.waitForTimeout(500) // deja terminar la transición de color antes de la captura
    await page.screenshot({ path: carpetaDeCapturas(`bo4/01-defecto-${ancho}.png`) })

    await page.locator('[data-tipo-de-pregunta="true_false"]').click()
    expect(await pulsado('multiple_choice')).toBe('false')
    expect(await pulsado('true_false')).toBe('true')
    await expect(page.locator('[data-aviso-de-reemplazo]')).toContainText('Elegiste Verdadero o falso')
    await page.waitForTimeout(500) // deja terminar la transición de color antes de la captura
    await page.screenshot({ path: carpetaDeCapturas(`bo4/02-primer-toque-${ancho}.png`) })

    await page.locator('[data-tipo-de-pregunta="short_answer"]').click()
    expect(await pulsado('true_false')).toBe('true')
    expect(await pulsado('short_answer')).toBe('true')
    await page.locator('[data-tipo-de-pregunta="true_false"]').click()
    await page.locator('[data-tipo-de-pregunta="short_answer"]').click() // el último no se quita
    expect(await pulsado('short_answer')).toBe('true')
    const caja = await page.locator('[data-tipo-de-pregunta="short_answer"]').boundingBox()
    expect(caja!.height).toBeGreaterThanOrEqual(44)
    await page.waitForTimeout(500) // deja terminar la transición de color antes de la captura
    await page.screenshot({ path: carpetaDeCapturas(`bo4/03-suma-y-quita-${ancho}.png`) })
  })
}

/**
 * LS172 · El bloque «Tipos de pregunta» de `components/curriculum-selector.tsx` (paso «Parámetros» de /practicar).
 * Docente (vista previa): primer toque reemplaza, región viva, 44 px. Alumna: suma desde el primer toque, sin `min-h-11`.
 * Los pasos de nivel, año, materia y temas son datos estáticos del currículo: no gasta IA ni escribe nada.
 */
async function llegarALosParametros(page: Page) {
  await page.goto('/practicar')
  const encabezado = (nombre: string | RegExp) => page.getByRole('heading', { level: 1, name: nombre })
  // Cada paso espera al encabezado del siguiente: con uno ya elegido por el perfil (nivel y año de la alumna) se saltea.
  const nivel = encabezado('¿Qué nivel querés trabajar?')
  const anio = encabezado(/^¿Qué (año|grado)\?$/)
  const materia = encabezado('¿Qué materia?')
  await expect(nivel.or(anio).or(materia)).toBeVisible({ timeout: 60_000 })
  if (await nivel.isVisible()) {
    await page.getByRole('button', { name: /Secundari/ }).first().click()
    await expect(anio.or(materia)).toBeVisible({ timeout: 30_000 })
  }
  if (await anio.isVisible()) {
    await page.getByRole('button', { name: /A[ñn]o|Grado/ }).first().click()
    await expect(materia).toBeVisible({ timeout: 30_000 })
  }
  await page.getByRole('button', { name: /^Matem[aá]tica/ }).first().click()
  await expect(encabezado('Seleccioná los temas')).toBeVisible({ timeout: 30_000 })
  // El primer eje: tilda todos sus temas. «Configurar cuestionario» solo pasa al paso de parámetros (no genera).
  await page.getByRole('button', { name: /^\S.*\d+\/\d+$/ }).first().click()
  await page.getByRole('button', { name: /Configurar cuestionario/ }).click()
  await expect(page.getByRole('heading', { name: 'Parámetros del cuestionario' })).toBeVisible({ timeout: 30_000 })
}

for (const ancho of [390, 1280]) {
  test(`LS172 · tipos de pregunta de /practicar, docente, a ${ancho} px`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 900 })
    await entrarComo(page, DOCENTE)
    await saltearPrimeraVez(page)
    await llegarALosParametros(page)
    const pulsado = (t: string) => page.locator(`[data-tipo-de-pregunta="${t}"]`).getAttribute('aria-pressed')
    await page.locator('[data-tipo-de-pregunta]').first().scrollIntoViewIfNeeded()
    const viva = page.locator('[data-aviso-de-reemplazo]')
    await expect(viva).toHaveCount(1) // montada desde el principio
    await expect(viva).toHaveText('')
    expect(await pulsado('multiple_choice')).toBe('true')
    await page.waitForTimeout(500)
    await page.screenshot({ path: carpetaDeCapturas(`bo4/ls172-docente-defecto-${ancho}.png`) })

    await page.locator('[data-tipo-de-pregunta="true_false"]').click()
    expect(await pulsado('multiple_choice')).toBe('false')
    expect(await pulsado('true_false')).toBe('true')
    await expect(viva).toContainText('Elegiste Verdadero o falso')
    await page.waitForTimeout(500)
    await page.screenshot({ path: carpetaDeCapturas(`bo4/ls172-docente-primer-toque-${ancho}.png`) })

    await page.locator('[data-tipo-de-pregunta="short_answer"]').click()
    expect(await pulsado('true_false')).toBe('true')
    expect(await pulsado('short_answer')).toBe('true')
    for (const tipo of await page.locator('[data-tipo-de-pregunta]').evaluateAll((els) => els.map((e) => e.getAttribute('data-tipo-de-pregunta')))) {
      const caja = await page.locator(`[data-tipo-de-pregunta="${tipo}"]`).boundingBox()
      expect(caja!.height, `${tipo} mide al menos 44 px`).toBeGreaterThanOrEqual(44)
    }
    await page.screenshot({ path: carpetaDeCapturas(`bo4/ls172-docente-suma-${ancho}.png`) })
  })

  test(`LS172 · tipos de pregunta de /practicar, alumna, a ${ancho} px`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 900 })
    await entrarComo(page, ALUMNA)
    await saltearPrimeraVez(page)
    await llegarALosParametros(page)
    const pulsado = (t: string) => page.locator(`[data-tipo-de-pregunta="${t}"]`).getAttribute('aria-pressed')
    await page.locator('[data-tipo-de-pregunta]').first().scrollIntoViewIfNeeded()
    expect(await pulsado('multiple_choice')).toBe('true')
    // La alumna no usa `min-h-11` (el alto lo da el contenido) y no tiene el «más tipos» del docente.
    for (const clase of await page.locator('[data-tipo-de-pregunta]').evaluateAll((els) => els.map((e) => e.classList.contains('min-h-11')))) expect(clase).toBe(false)
    await page.waitForTimeout(500)
    await page.screenshot({ path: carpetaDeCapturas(`bo4/ls172-alumna-defecto-${ancho}.png`) })
    // Sin «primer toque reemplaza»: el primer toque SUMA y no hay anuncio.
    await page.locator('[data-tipo-de-pregunta="true_false"]').click()
    expect(await pulsado('multiple_choice')).toBe('true')
    expect(await pulsado('true_false')).toBe('true')
    await expect(page.locator('[data-aviso-de-reemplazo]')).toHaveText('')
    await page.waitForTimeout(500)
    await page.screenshot({ path: carpetaDeCapturas(`bo4/ls172-alumna-primer-toque-${ancho}.png`) })
  })
}
