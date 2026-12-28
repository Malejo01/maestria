import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { alumnaNueva, borrarAlumnaNueva, contenido, marca, responderUna, simularGeneracion, sqlDeStaging } from './ayudas'
import { abrirNuevaMateria, esperarHidratacion } from './az-ayudas'
import { AUTODIDACTA } from '../lib/textos'
import { carpetaDeCapturas } from './capturas'
import { BASE } from './base'

/**
 * Ronda T · E2: el pase por materia. Gratis, el diagnóstico y dos prácticas;
 * la tercera práctica y los simulacros piden el pase. El pase se paga con
 * Mercado Pago SIMULADO (scripts/qa/simular-pago.ts, sólo staging) y abre todo
 * hasta el examen + 7. IA simulada.
 *
 * Deja en staging una materia personal "E2E · Economía …" de Sofía, con su
 * pago simulado y su pase.
 */
const UNIDADES = [
  { name: 'Unidad 1: Mercados', topics: [{ name: 'Oferta y demanda' }, { name: 'Elasticidad' }] },
  { name: 'Unidad 2: Macroeconomía', topics: [{ name: 'Inflación' }, { name: 'Política monetaria' }] },
]
// CP5 · CQ2: una alumna nueva por test (Sofía ya está en el tope de materias); se borra al final.
let SOFIA_ID = ''
const creadas: string[] = []
test.afterAll(async () => {
  for (const id of creadas) await borrarAlumnaNueva(id)
})

/** El texto tal como lo ve la persona: sin la copia `sr-only` que repite el aviso para el lector de pantalla (Playwright la da por visible con 1 px). */
function visible(page: Page, texto: string) {
  return page.getByText(texto).and(page.locator(':not(.sr-only):not(.sr-only *)')).first()
}

/** LS18: al terminar el diagnóstico el único botón es «Ver mi plan»; en la práctica y el simulacro sigue «Volver a mi plan». */
async function volverAlPlan(page: Page, nombre: string = AUTODIDACTA.verMiPlan) {
  await page.getByRole('link', { name: nombre }).click()
  await expect(page.getByRole('heading', { name: 'Tu plan hasta el examen' })).toBeVisible({ timeout: 30_000 })
}

test('pase por materia: lo gratis, lo que pide el pase y el pase pagado', async ({ page }) => {
  test.setTimeout(240_000)
  SOFIA_ID = await alumnaNueva(page, 'pase')
  creadas.push(SOFIA_ID)
  await simularGeneracion(page, { diagnostico: { userId: SOFIA_ID } }) // CS2: el diagnóstico trae el cobro firmado, como la generación real
  await page.route('**/api/curriculum/parse-program', (ruta) => ruta.fulfill({ json: { units: UNIDADES, area: 'economia', areaConfianza: 0.9, extractionMethod: 'ai' } }))

  await page.goto('/autodidacta')
  // BO2: ya no hay declaración al entrar; se pide al pagar el pase.
  await expect(page.getByRole('checkbox')).toHaveCount(0)
  const nombre = `E2E · Economía ${marca()}`
  // CD3: Sofía ya tiene materias de otras corridas, así que el formulario queda detrás de «Agregar otra materia».
  await abrirNuevaMateria(page)
  await page.locator('input[type="file"]').setInputFiles({ name: 'programa.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 programa de prueba') })
  await expect(page.getByText('Leímos 2 unidades y 4 temas.')).toBeVisible()
  await page.getByLabel('Nombre de la materia', { exact: true }).fill(nombre)
  await page.getByLabel('Fecha del examen', { exact: true }).fill(new Date(Date.now() + 12 * 86_400_000).toISOString().slice(0, 10))
  await page.getByRole('button', { name: 'Crear mi materia' }).click()
  await expect(page.getByRole('heading', { name: nombre })).toBeVisible({ timeout: 30_000 })
  const materia = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
  expect(materia).toBeGreaterThan(0)

  // Gratis: lo dice, y los simulacros están cerrados.
  await expect(page.getByText(/Gratis: el diagnóstico y 2 prácticas/)).toBeVisible()
  await expect(page.getByText('Los simulacros vienen con el pase.')).toBeVisible()
  // L30 (C461): sin pase los botones del simulacro no se dibujan (antes, apagados).
  await expect(page.getByRole('button', { name: '10 preguntas en 15 minutos' })).toHaveCount(0)

  // El diagnóstico, gratis.
  // LS219b: página recién abierta (viene de crear la materia): un click antes de hidratar se pierde y el cuestionario nunca arranca.
  await esperarHidratacion(page)
  await page.getByRole('button', { name: 'Hacer el diagnóstico' }).click()
  // BW4: el diagnóstico corrige y explica en cada pregunta (sin «Empezar»): verificar y seguir.
  for (let i = 0; i < 5; i++) await responderUna(page)
  await volverAlPlan(page)
  await expect(page.getByRole('button', { name: 'Práctica de hoy (10 preguntas)' })).toBeEnabled()

  // Las dos prácticas gratis: con la IA simulada en el navegador el servidor no
  // las cuenta, así que se anotan en staging como las anotaría él.
  const sql = await sqlDeStaging()
  await sql`INSERT INTO autodidacta_usos (user_id, program_id, tipo) VALUES (${SOFIA_ID}, ${materia}, 'practica'), (${SOFIA_ID}, ${materia}, 'practica')`
  // Una navegación nueva y no `reload()`, como en autodidacta.spec.ts:77: el plan a veces navega desde el cliente después de `load` y el reload sale ERR_ABORTED.
  await page.goto(`/autodidacta/${materia}`)

  // La tercera práctica pide el pase.
  // La tarjeta del pase (`[data-pase]`) lo dice a la vista; el aviso de abajo y la copia para el lector de pantalla no cuentan.
  await expect(contenido(page).locator('[data-pase="gratis"]')).toBeVisible({ timeout: 30_000 })
  // L30 (C461): el motivo se dice una sola vez, en «Para hoy» (abajo): la caja del pase no lo repite.
  await expect(contenido(page).locator('[data-pase="gratis"]')).not.toContainText('Ya usaste')
  // L18-a (C396): sin cupo no hay botón deshabilitado; «Para hoy» dice por qué y a dónde ir.
  const sinCupo = contenido(page).locator('[data-para-hoy] [data-sin-cupo-hoy]')
  await expect(sinCupo).toContainText(AUTODIDACTA.sinCupoHoy(false).trim())
  await expect(sinCupo.getByRole('link', { name: AUTODIDACTA.sinCupoHoyEnlace })).toHaveAttribute('href', '/history?tab=materias')
  await expect(page.getByRole('button', { name: 'Práctica de hoy (10 preguntas)' })).toHaveCount(0)
  // Y el servidor frena el simulacro sin el pase (402, sin llamar a la IA).
  const res = await page.request.post('/api/generate-quiz', {
    data: { subject: nombre, topics: [{ id: 'x', name: 'Inflación' }], mode: 'mixto', questionCount: 10, nivel: 'Superior', teacherProgramId: materia, autodidactaTipo: 'simulacro' },
  })
  expect(res.status()).toBe(402)

  // "Sacar el pase" lleva al resumen de pago, como alumno.
  // El enlace de la tarjeta del pase (hay otro en el aviso de arriba): se valida ése.
  await page.locator('[data-pase="gratis"]').getByRole('link', { name: /^Sacar el pase/ }).click()
  await expect(page).toHaveURL(/\/precios\/pagar\?plan=pase_alumno/)
  // El resumen, como alumno (no le pide entrar como docente). Sin
  // MAESTRIA_PRECIO_PASE_ALUMNO en staging dice que no hay precio: es la válvula.
  await expect(page.getByRole('heading', { name: 'Pagar', level: 1 })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('textbox', { name: '¿Tenés un código?' })).toBeVisible({ timeout: 30_000 })

  // El pago, con Mercado Pago simulado (sólo staging): acredita el pase.
  // El script lee `.env.staging.local` del directorio donde corre: en un worktree el archivo está en la raíz del repo principal (como en `sqlDeStaging`).
  const dirDelEnv = ['.', '../../..'].find((d) => existsSync(join(d, '.env.staging.local'))) ?? '.'
  execFileSync('npx', ['tsx', '--tsconfig', `"${resolve('tsconfig.json')}"`, `"${resolve('scripts/qa/simular-pago.ts')}"`, '--env=staging', `--base=${BASE}`, `--docente=${SOFIA_ID}`, `--materia=${materia}`], { stdio: 'pipe', shell: true, cwd: resolve(dirDelEnv) })

  await page.goto(`/autodidacta/${materia}`)
  await expect(page.getByText(/Tenés el pase de esta materia hasta el/)).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('button', { name: 'Práctica de hoy (10 preguntas)' })).toBeEnabled()
  await esperarHidratacion(page)
  await page.getByRole('button', { name: '10 preguntas en 15 minutos' }).click()
  await page.getByRole('button', { name: 'Empezar' }).and(page.locator(':enabled')).click()
  await expect(page.getByRole('timer')).toBeVisible()
})

test('U2 · cambiar la fecha del examen corre el pase una sola vez y nunca lo acorta', async ({ page }, info) => {
  test.setTimeout(120_000)
  SOFIA_ID = await alumnaNueva(page, 'pase')
  creadas.push(SOFIA_ID)
  const dia = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10)
  const enTexto = (fecha: string) => new Date(`${fecha}T12:00:00`).toLocaleDateString('es-AR')
  const nombre = `E2E · Fecha ${marca()}`
  const creada = await page.request.post('/api/autodidacta/materias', { data: { nombre, fechaExamen: dia(10), unidades: UNIDADES } })
  expect(creada.ok()).toBe(true)
  const materia = Number((await creada.json()).id)
  // El pase pagado, como lo dejaría el webhook: examen + 7.
  const sql = await sqlDeStaging()
  await sql`UPDATE teacher_programs SET pase_hasta = ${dia(17)}::date, pase_corrido_el = NULL WHERE id = ${materia} AND user_id = ${SOFIA_ID}`

  await page.goto(`/autodidacta/${materia}`)
  await expect(page.getByRole('heading', { name: nombre })).toBeVisible({ timeout: 30_000 })
  await esperarHidratacion(page)

  const cambiar = async (fecha: string) => {
    await page.getByRole('button', { name: 'Cambiar la fecha' }).click()
    await page.getByLabel('Fecha nueva del examen', { exact: true }).fill(fecha)
    await page.getByRole('button', { name: 'Guardar' }).click()
  }

  // Para adelante: el pase se corre a la fecha nueva + 7.
  await cambiar(dia(20))
  await expect(visible(page, `Tu pase se corrió con la fecha: ahora vale hasta el ${enTexto(dia(27))}.`)).toBeVisible()
  await expect(page.getByText(`Tenés el pase de esta materia hasta el ${enTexto(dia(27))}.`)).toBeVisible({ timeout: 30_000 })
  await page.screenshot({ path: carpetaDeCapturas(`ronda-u/u2/pase-corrido-${info.project.name}-1280.png`) })
  await page.setViewportSize({ width: 390, height: 800 })
  await page.screenshot({ path: carpetaDeCapturas(`ronda-u/u2/pase-corrido-${info.project.name}-390.png`) })
  await page.setViewportSize({ width: 1280, height: 800 })

  // Una sola vez: el segundo cambio no lo mueve.
  await cambiar(dia(40))
  await expect(visible(page, `El pase ya se corrió una vez con la fecha del examen: sigue hasta el ${enTexto(dia(27))}.`)).toBeVisible()
  await expect(page.getByText(`Examen el ${enTexto(dia(40))}`)).toBeVisible({ timeout: 30_000 })
})
