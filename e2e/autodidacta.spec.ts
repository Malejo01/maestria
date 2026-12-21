import { expect, test } from '@playwright/test'
import { alumnaNueva, borrarAlumnaNueva, marca, responderAlFinalUna, responderUna, simularGeneracion, sqlDeStaging } from './ayudas'
import { esperarHidratacion } from './az-ayudas'
import { AUTODIDACTA } from '../lib/textos'

/**
 * Ronda T · E1: el alumno que se prepara solo. Declara que es mayor de 18 (si
 * no lo había hecho), sube un programa (la lectura, simulada: no gasta), pone
 * la fecha del examen, hace el diagnóstico, ve el plan, hace la práctica de
 * hoy y un simulacro cronometrado, y vuelve a ver su plan. IA simulada.
 *
 * Usa una alumna nueva por corrida (CP5): ya no deja materia en staging.
 */
const UNIDADES = [
  { name: 'Unidad 1: La perspectiva antropológica', topics: [{ name: 'El concepto de cultura' }, { name: 'Etnocentrismo y relativismo' }] },
  { name: 'Unidad 2: Parentesco y rituales', topics: [{ name: 'Familia y parentesco' }, { name: 'Ritos de paso' }] },
]

/** Sin devolución hasta el final (diagnóstico y simulacro): elegir y pasar. */
const responderAlFinal = responderAlFinalUna

// CP5 · CQ2: una alumna nueva por corrida (Sofía ya está en el tope de materias); se borra al final.
let alumna = ''
test.afterAll(async () => borrarAlumnaNueva(alumna))

test('autodidacta: programa, diagnóstico, plan, práctica y simulacro', async ({ page }) => {
  test.setTimeout(180_000)
  alumna = await alumnaNueva(page, 'auto')
  await simularGeneracion(page, { diagnostico: { userId: alumna } }) // CS2: el diagnóstico trae el cobro firmado, como la generación real
  await page.route('**/api/curriculum/parse-program', (ruta) => ruta.fulfill({ json: { units: UNIDADES, area: 'sociales', areaConfianza: 0.9, extractionMethod: 'ai' } }))

  await page.goto('/practicar')
  // LS219: la entrada es la tarjeta de `/practicar` (practicar-cliente.tsx), con el texto de AUTODIDACTA.entradaPracticar.titulo (CD2).
  await page.getByRole('link', { name: new RegExp(AUTODIDACTA.entradaPracticar.titulo) }).click()
  await expect(page.getByRole('heading', { name: AUTODIDACTA.titulo, level: 1 })).toBeVisible()

  // BO2: ya no hay declaración al entrar; se pide al pagar el pase.
  await expect(page.getByRole('checkbox')).toHaveCount(0)

  const nombre = `E2E · Antropología ${marca()}`
  // Con materias de corridas anteriores, el formulario está detrás de «Agregar otra materia».
  const agregarOtra = page.getByRole('button', { name: AUTODIDACTA.lista.agregarOtra })
  if (await agregarOtra.isVisible()) await agregarOtra.click()
  await page.locator('input[type="file"]').setInputFiles({ name: 'programa.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 programa de prueba') })
  await expect(page.getByText('Leímos 2 unidades y 4 temas.')).toBeVisible()
  await page.getByLabel('Nombre de la materia', { exact: true }).fill(nombre)
  const examen = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10)
  await page.getByLabel('Fecha del examen', { exact: true }).fill(examen)
  await page.getByRole('button', { name: 'Crear mi materia' }).click()

  // La materia: primero el diagnóstico.
  await expect(page.getByRole('heading', { name: nombre })).toBeVisible({ timeout: 30_000 })
  await esperarHidratacion(page)
  await page.getByRole('button', { name: 'Hacer el diagnóstico' }).click()
  // BW4: el diagnóstico corrige y explica en cada pregunta (sin «Empezar»): verificar y seguir.
  for (let i = 0; i < 5; i++) await responderUna(page)
  // LS18: el diagnóstico termina en un solo botón, «Ver mi plan».
  await page.getByRole('link', { name: AUTODIDACTA.verMiPlan }).click()

  // El plan, con lo que tiene que reforzar y la práctica de hoy.
  await expect(page.getByRole('heading', { name: 'Tu plan hasta el examen' })).toBeVisible({ timeout: 30_000 })
  // LS219: página recién abierta (viene de un link): un click antes de hidratar se pierde y el cuestionario nunca arranca.
  await esperarHidratacion(page)
  await page.getByRole('button', { name: 'Práctica de hoy (10 preguntas)' }).click()
  for (let i = 0; i < 10; i++) await responderUna(page)
  await page.getByRole('link', { name: 'Volver a mi plan' }).click()
  // Que termine de llegar al plan antes de leer la URL y recargar: si no, el reload pisa la navegación (ERR_ABORTED con trace).
  await expect(page.getByRole('heading', { name: 'Tu plan hasta el examen' })).toBeVisible({ timeout: 30_000 })
  await page.waitForLoadState('load')

  // El simulacro viene con el pase (E2; el pago está en autodidacta-pase.spec.ts):
  // acá la materia de prueba recibe el pase directo en staging.
  const materia = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
  const sql = await sqlDeStaging()
  await sql`UPDATE teacher_programs SET pase_hasta = CURRENT_DATE + 30 WHERE id = ${materia} AND user_id = ${alumna} AND personal = TRUE`
  // Una navegación nueva y no `reload()`: el plan a veces hace una navegación del cliente después de `load` y el reload sale ERR_ABORTED.
  // Aun así, el `goto` puede cruzarse con esa navegación del cliente (ERR_ABORTED): se espera a que termine y se vuelve a pedir una vez.
  await page.goto(`/autodidacta/${materia}`).catch(async (e: unknown) => {
    if (!String(e).includes('ERR_ABORTED')) throw e
    await page.waitForLoadState('load')
    await page.goto(`/autodidacta/${materia}`)
  })

  // El simulacro: cronometrado y con el aviso de que nunca usa exámenes reales.
  await expect(page.getByText('Nunca usamos preguntas de exámenes reales.')).toBeVisible({ timeout: 30_000 })
  await esperarHidratacion(page)
  await page.getByRole('button', { name: '10 preguntas en 15 minutos' }).click()
  await expect(page.getByRole('heading', { name: 'Simulacro de examen', level: 1 })).toBeVisible()
  // BW2: «Elegí qué practicar» ya no tiene «Empezar» (es «Generar N preguntas»); se sigue tomando el habilitado por si vuelve a haber dos.
  await page.getByRole('button', { name: 'Empezar' }).and(page.locator(':enabled')).click()
  await expect(page.getByRole('timer')).toHaveAccessibleName(/Tiempo restante: 1[45]:/)
  for (let i = 0; i < 10; i++) await responderAlFinal(page, i === 9)
  await expect(page.getByRole('link', { name: 'Volver a mi plan' })).toBeVisible()
  await page.getByRole('link', { name: 'Volver a mi plan' }).click()
  await expect(page.getByText('Lo que tenés que reforzar')).toBeVisible({ timeout: 30_000 })
})
