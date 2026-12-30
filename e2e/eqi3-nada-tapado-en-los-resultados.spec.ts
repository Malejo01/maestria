import { expect, test } from '@playwright/test'
import { alumnaNueva, borrarAlumnaNueva, marca, responderUna, simularGeneracion } from './ayudas'
import { esperarHidratacion } from './az-ayudas'
import { AUTODIDACTA, PANTALLA_DE_RESULTADOS } from '../lib/textos'

/**
 * EQI3 y EQI4 · Los resultados de una práctica de «Me preparo solo»: abajo queda fija solo la vuelta al plan, y con el teclado
 * nada de lo que toma el foco queda debajo de esa barra.
 *
 * Alumna nueva en staging, borrada al final. IA simulada.
 *   E2E_BASE=http://localhost:3410 npx playwright test e2e/eqi3-nada-tapado-en-los-resultados.spec.ts
 */
let alumna = ''
test.use({ viewport: { width: 390, height: 844 }, trace: 'off' })
test.afterAll(async () => borrarAlumnaNueva(alumna))

test('la barra mide poco y el foco nunca queda debajo, a 390 y a 1280', async ({ page }, info) => {
  test.setTimeout(300_000)
  alumna = await alumnaNueva(page, 'eqi3')
  await simularGeneracion(page, { diagnostico: { userId: alumna } })
  await page.route('**/api/curriculum/parse-program', (ruta) =>
    ruta.fulfill({ json: { units: [{ name: 'Unidad 1', topics: [{ name: 'El concepto de cultura' }, { name: 'Ritos de paso' }] }], area: 'sociales', areaConfianza: 0.9, extractionMethod: 'ai' } }),
  )
  await page.goto('/practicar')
  await page.getByRole('link', { name: new RegExp(AUTODIDACTA.entradaPracticar.titulo) }).click()
  await page.locator('input[type="file"]').setInputFiles({ name: 'programa.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 programa de prueba') })
  const nombre = `E2E · EQI3 ${marca()}`
  await page.getByLabel('Nombre de la materia', { exact: true }).fill(nombre)
  await page.getByLabel('Fecha del examen', { exact: true }).fill(new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10))
  await page.getByRole('button', { name: 'Crear mi materia' }).click()
  await expect(page.getByRole('heading', { name: nombre })).toBeVisible({ timeout: 60_000 })
  await esperarHidratacion(page)
  await page.getByRole('button', { name: 'Hacer el diagnóstico' }).click()
  for (let i = 0; i < 5; i++) await responderUna(page)
  await page.getByRole('link', { name: AUTODIDACTA.verMiPlan }).click()
  await expect(page.getByRole('heading', { name: 'Tu plan hasta el examen' })).toBeVisible({ timeout: 60_000 })
  await esperarHidratacion(page)
  await page.getByRole('button', { name: 'Práctica de hoy (10 preguntas)' }).click()
  for (let i = 0; i < 10; i++) await responderUna(page)

  const volver = page.getByRole('link', { name: AUTODIDACTA.volverAMiPlan })
  await expect(volver).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: new RegExp(`${PANTALLA_DE_RESULTADOS.volverAIntentar}|${PANTALLA_DE_RESULTADOS.revanchaDeTodo}`) })).toBeVisible({ timeout: 60_000 })
  const barra = page.getByRole('region').filter({ has: volver })

  for (const ancho of [390, 1280]) {
    await page.setViewportSize({ width: ancho, height: 844 })
    const caja = (await barra.boundingBox())!
    expect(caja.height, `alto de la barra a ${ancho}`).toBeLessThan(100)
    await page.screenshot({ path: info.outputPath(`resultado-${ancho}.png`) })
    await page.locator('h1').last().focus()
    const tapados: string[] = []
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press('Tab')
      const enfocado = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement
        const barra = document.querySelector('[data-quiz-action-bar]') as HTMLElement
        if (!el || el === document.body || barra.contains(el)) return { fin: barra.contains(el), tapado: null }
        const r = el.getBoundingClientRect()
        return { fin: false, tapado: r.bottom > barra.getBoundingClientRect().top + 1 ? (el.textContent ?? '').trim().slice(0, 60) : null }
      })
      if (enfocado.fin) break
      if (enfocado.tapado !== null) tapados.push(enfocado.tapado)
    }
    expect(tapados, `controles enfocados debajo de la barra a ${ancho}`).toEqual([])
    await page.screenshot({ path: info.outputPath(`foco-${ancho}.png`) })
  }
})
