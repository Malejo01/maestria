import { expect, test } from '@playwright/test'
import { alumnaNueva, borrarAlumnaNueva, marca, simularGeneracion } from './ayudas'
import { esperarHidratacion } from './az-ayudas'
import { AUTODIDACTA } from '../lib/textos'

/**
 * BW4 · El diagnóstico de «Me preparo solo» corrige y explica después de cada pregunta, sin Revancha.
 * IA simulada (generación y lectura del programa con page.route): no gasta. Usa una alumna nueva por corrida y la borra al final.
 * Sin correr en la rama: lo corre el lead contra la integración.
 */
const UNIDADES = [
  { name: 'Unidad 1: La perspectiva antropológica', topics: [{ name: 'El concepto de cultura' }, { name: 'Etnocentrismo y relativismo' }] },
  { name: 'Unidad 2: Parentesco y rituales', topics: [{ name: 'Familia y parentesco' }, { name: 'Ritos de paso' }] },
]

// Una alumna nueva por corrida (Sofía ya está en el tope de materias y no dibuja el formulario); se borra al final.
let alumna = ''
test.afterAll(async () => borrarAlumnaNueva(alumna))

test('el diagnóstico dice si acertaste y explica, sin Revancha', async ({ page }) => {
  test.setTimeout(120_000)
  alumna = await alumnaNueva(page, 'bw4')
  await simularGeneracion(page, { diagnostico: { userId: alumna } })
  await page.route('**/api/curriculum/parse-program', (ruta) => ruta.fulfill({ json: { units: UNIDADES, area: 'sociales', areaConfianza: 0.9, extractionMethod: 'ai' } }))

  await page.goto('/practicar')
  await page.getByRole('link', { name: new RegExp(AUTODIDACTA.entradaPracticar.titulo) }).click()
  await page.locator('input[type="file"]').setInputFiles({ name: 'programa.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 programa de prueba') })
  await expect(page.getByText('Leímos 2 unidades y 4 temas.')).toBeVisible()
  const nombre = `E2E · Diagnóstico ${marca()}`
  await page.getByLabel('Nombre de la materia', { exact: true }).fill(nombre)
  await page.getByLabel('Fecha del examen', { exact: true }).fill(new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10))
  await page.getByRole('button', { name: 'Crear mi materia' }).click()
  await expect(page.getByRole('heading', { name: nombre })).toBeVisible({ timeout: 30_000 })
  await esperarHidratacion(page)

  await page.getByRole('button', { name: 'Hacer el diagnóstico' }).click()
  // Sin el aviso de «sin devolución»: la primera pregunta ya está.
  // La IA simulada marca la primera opción como correcta: se elige la segunda para errar («Explicar con IA» solo aparece al errar).
  await page.getByRole('radio').nth(1).click()
  await page.getByRole('button', { name: 'Verificar' }).click()
  // Se ve si está bien o mal, la explicación y «Explicar con IA»; nunca la Revancha.
  await expect(page.getByText('Respuesta incorrecta').first()).toBeVisible()
  await expect(page.getByText(/^2 \+ 2 = 4\./)).toBeVisible()
  await expect(page.getByRole('button', { name: /Explicar con IA/ }).first()).toBeVisible()
  await expect(page.getByText(/revancha/i)).toHaveCount(0)
})
