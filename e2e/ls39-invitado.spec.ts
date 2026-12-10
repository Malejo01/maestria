import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { marca, simularGeneracion, sqlDeStaging } from './ayudas'
import { BASE, crearGrupoConTarea, HAY_STAGING, limpiar, MOTIVO_SIN_STAGING, saltearPrimeraVez, type Grupo } from './az-ayudas'
import { ATAJOS, AVISOS, CUESTIONARIO_ACCESIBLE, GRUPO } from '../lib/textos'

/**
 * LS48 · Regresión del recorrido de Valen como INVITADO (hallazgos de LS39), a 390 × 844 y con la IA simulada (USD 0).
 *
 *   1. `/aula/ZZZ999` (código que no existe): dice qué pasó, qué revisar y deja escribir otro código (LS35).
 *   2. Entra al grupo con el código y un nombre «E2E · Invitado LS48 …».
 *   3. La campana mide al menos 44 px (LS46).
 *   4. Un invitado recién unido no tiene avisos «sin leer» de antes de entrar (LS45).
 *   5. Abre una tarea ya armada (sin generar nada): la X abre «¿Salís del cuestionario?»; «Seguir respondiendo» sigue (hoy),
 *      y es el primario con el foco y la X mide 44 px (LS46).
 *
 *   npx playwright test e2e/ls39-invitado.spec.ts --workers=1      (con `npm run dev:staging`)
 *
 * Los casos de LS45 y LS46 se marcan «espera LS45/LS46» (`test.fail`) mientras :3000 no tenga esos cambios: la corrida
 * queda en verde y, apenas se mergean, Playwright avisa «se esperaba que fallara y pasó»: ahí se sacan los marcadores
 * (o se corre con E2E_LS45=1 / E2E_LS46=1 para exigirlos desde ya).
 *
 * Datos: un docente nuevo por corrida (con plan), su materia, su grupo y su tarea, y un invitado «E2E · Invitado LS48 …».
 * Todo se borra en el `afterAll`, aunque falle algún caso.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })
test.use({ viewport: { width: 390, height: 844 }, baseURL: BASE })

const SUFIJO = `${Date.now().toString(36)}l`
const NOMBRE = `E2E · Invitado LS48 ${marca()}`
const LS45_EN_STAGING = process.env.E2E_LS45 === '1'
const LS46_EN_STAGING = process.env.E2E_LS46 === '1'
let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let grupo: Grupo | undefined
let contexto: BrowserContext | undefined
let invitadoId = ''
let page: Page
const sinSimular: string[] = []

/** Las rutas con un modelo detrás: lo que no tenga simulación se anota y NO llega al servidor. */
const RUTAS_DE_IA = ['**/api/generate-quiz', '**/api/curriculum/parse-program', '**/api/quiz/pista', '**/api/quiz/grade-short-answer', '**/api/quiz/revancha', '**/api/explain-error', '**/api/ayuda/como-hago']

test.beforeAll(async ({ browser }) => {
  test.setTimeout(300_000)
  sql = await sqlDeStaging()
  grupo = await crearGrupoConTarea(browser, sql, SUFIJO)
  contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  page = await contexto.newPage()
  await simularGeneracion(page)
  for (const patron of RUTAS_DE_IA.filter((p) => !p.endsWith('/generate-quiz'))) {
    await page.route(patron, async (ruta) => {
      sinSimular.push(`${ruta.request().method()} ${new URL(ruta.request().url()).pathname}`)
      await ruta.abort('blockedbyclient')
    })
  }
})

/** Red de seguridad: corre SIEMPRE y borra al docente de la corrida con su grupo y al invitado, también si un caso falló. */
test.afterAll(async () => {
  const ids = invitadoId ? [invitadoId] : []
  if (!invitadoId) {
    const filas = (await sql`SELECT id FROM users WHERE name = ${NOMBRE}`.catch(() => [])) as { id: string }[]
    ids.push(...filas.map((f) => f.id))
  }
  await limpiar(sql, grupo?.docenteId ?? `stg-az-docente-${SUFIJO}`, ids, [contexto, grupo?.docente].filter((c): c is BrowserContext => Boolean(c)))
})

test('1 · un código que no existe dice qué revisar y deja escribir otro (LS35)', async () => {
  await page.goto('/aula/ZZZ999')
  await expect(page.getByRole('alert').filter({ hasText: GRUPO.noEncontrado })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText(GRUPO.queRevisar)).toBeVisible()
  await expect(page.getByRole('textbox')).toBeVisible()
  await expect(page.getByRole('link', { name: GRUPO.volverAlInicio })).toBeVisible()
})

test('2 · entra al grupo con el código y su nombre, sin cuenta', async () => {
  test.setTimeout(120_000)
  await page.goto(`/aula/${grupo!.codigo}`)
  await expect(page.getByRole('button', { name: /Entrar/ }).first()).toBeEnabled({ timeout: 30_000 })
  await page.getByRole('textbox').first().fill(NOMBRE)
  await page.getByRole('button', { name: /Entrar/ }).first().click()
  await page.waitForURL(/\/aulas/)
  await saltearPrimeraVez(page)
  invitadoId = ((await (await page.request.get('/api/student/viewer')).json()) as { id: string }).id
  expect(invitadoId).toBeTruthy()
})

test('3 · la campana mide al menos 44 px (espera LS46)', async () => {
  test.skip(!invitadoId, 'El invitado no entró')
  test.fail(!LS46_EN_STAGING, 'espera LS46: hoy la campana mide 40 px a 390')
  await page.goto('/aulas')
  await saltearPrimeraVez(page)
  const campana = page.getByRole('button', { name: /^Avisos/ })
  await expect(campana).toBeVisible()
  const caja = (await campana.boundingBox())!
  expect(caja.width, 'ancho de la campana').toBeGreaterThanOrEqual(44)
  expect(caja.height, 'alto de la campana').toBeGreaterThanOrEqual(44)
})

test('4 · un invitado recién unido no tiene avisos «sin leer» de antes de entrar (espera LS45)', async () => {
  test.skip(!invitadoId, 'El invitado no entró')
  test.fail(!LS45_EN_STAGING, 'espera LS45: hoy el aviso de la tarea mandada antes de entrar cuenta como sin leer')
  await page.goto('/aulas')
  await saltearPrimeraVez(page)
  // La tarea ya estaba mandada cuando entró: no es una novedad para él. «Avisos» sin «sin leer» = cero.
  await expect(page.getByRole('button', { name: AVISOS.boton(0), exact: true })).toBeVisible()
  await page.getByRole('button', { name: /^Avisos/ }).click()
  await expect(page.locator('[data-aviso="tareaNueva"]').filter({ hasText: grupo!.materia })).toHaveCount(0)
})

test('5a · la X de una tarea abre «¿Salís del cuestionario?» y «Seguir respondiendo» sigue en la misma pregunta', async () => {
  test.skip(!invitadoId, 'El invitado no entró')
  test.setTimeout(120_000)
  await page.goto('/aulas')
  await saltearPrimeraVez(page)
  await page.getByRole('listitem').filter({ hasText: grupo!.materia }).first().getByRole('button', { name: 'Empezar tarea' }).click()
  await expect(page.getByText(/^1\/\d+$/)).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: CUESTIONARIO_ACCESIBLE.salir }).click()
  const dialogo = page.getByRole('dialog', { name: ATAJOS.salir.titulo })
  await expect(dialogo).toBeVisible()
  await dialogo.getByRole('button', { name: ATAJOS.salir.quedarme }).click()
  await expect(dialogo).toBeHidden()
  await expect(page.getByText(/^1\/\d+$/)).toBeVisible()
})

test('5b · en el diálogo de salir, «Seguir respondiendo» es el primario con el foco, y la X mide 44 px (espera LS46)', async () => {
  test.skip(!invitadoId, 'El invitado no entró')
  test.fail(!LS46_EN_STAGING, 'espera LS46: hoy «Salir» es el primario y la X mide 36 px')
  const x = page.getByRole('button', { name: CUESTIONARIO_ACCESIBLE.salir })
  await expect(x).toBeVisible()
  const caja = (await x.boundingBox())!
  expect(caja.width, 'ancho de la X').toBeGreaterThanOrEqual(44)
  expect(caja.height, 'alto de la X').toBeGreaterThanOrEqual(44)
  await x.click()
  const dialogo = page.getByRole('dialog', { name: ATAJOS.salir.titulo })
  const seguir = dialogo.getByRole('button', { name: ATAJOS.salir.quedarme })
  await expect(seguir).toBeFocused()
  // El primario lleva el relleno de acción; «Salir», no.
  await expect(seguir).toHaveClass(/bg-accion/)
  await expect(dialogo.getByRole('button', { name: ATAJOS.salir.confirmar })).not.toHaveClass(/bg-accion/)
  await seguir.click()
  await expect(page.getByText(/^1\/\d+$/)).toBeVisible()
})

test('sin IA sin simular', () => {
  expect(sinSimular, 'rutas de IA llamadas SIN simular (habrían gastado)').toEqual([])
})
