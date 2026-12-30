/**
 * EQG · La docente particular nueva, a 390 px: «Creá tu materia» abre el asistente (sin pasar por una lista vacía), el tema que
 * escribió sin tocar «+» cuenta, puede guardar sin marcarlas, y su alumna entra con «Entrar», sin leer «grupo».
 *
 * Docente «E2E AZ» nueva, borrada al final. Sin IA: la generación está simulada.
 *   E2E_BASE=http://localhost:3410 npx playwright test e2e/eqg1-la-docente-del-anuncio.spec.ts
 */
import { expect, test } from '@playwright/test'
import { crearDocente } from './ar1-ayudas'
import { aparece, contenido, elegirYGenerar, entrarConId, simularGeneracion, sqlDeStaging } from './ayudas'
import { BASE, HAY_STAGING, limpiar, MOTIVO_SIN_STAGING, sinViolacionesGraves } from './az-ayudas'

test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.use({ baseURL: BASE, trace: 'off', viewport: { width: 390, height: 844 } })

const SUFIJO = `${Date.now().toString(36)}eqg1`
const DOCENTE = `stg-az-docente-${SUFIJO}`
let sql: Awaited<ReturnType<typeof sqlDeStaging>>

test.beforeAll(async () => {
  sql = await sqlDeStaging()
  await crearDocente(sql, { id: DOCENTE, nombre: 'E2E AZ Marcela Prueba', modalidad: 'particular' } as Parameters<typeof crearDocente>[1])
})
test.afterAll(async () => limpiar(sql, DOCENTE, [], []))

test('de la cuenta vacía a la alumna que entra', async ({ page, browser }) => {
  test.setTimeout(300_000)
  await simularGeneracion(page)
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (boton) => void (await boton.click()))
  await page.goto('/')
  await entrarConId(page, DOCENTE)
  await page.goto('/teacher')

  // EQG4 · Un toque: el asistente.
  await contenido(page).getByRole('link', { name: 'Creá tu materia con su temario' }).click()
  await page.getByRole('dialog', { name: '¿Cómo querés armar tu temario?' }).getByRole('button', { name: /^Escribirlo yo/ }).click({ timeout: 60_000 })
  const d = page.getByRole('dialog', { name: 'Crear materia' })
  await d.getByLabel('Nombre de la materia', { exact: true }).fill(`E2E AZ Física ${SUFIJO}`)
  await d.getByRole('button', { name: 'Continuar' }).click()
  await d.getByRole('button', { name: /Unidad nueva/ }).click()

  // EQG3 · El tema queda escrito, sin «+» ni Enter.
  await d.getByPlaceholder('Nombre de la unidad').fill('Cinemática')
  await d.getByPlaceholder('Escribí un tema propio').fill('Movimiento rectilíneo')
  await sinViolacionesGraves(page, 'asistente con el tema escrito')
  await d.getByRole('button', { name: 'Continuar' }).click()
  await d.getByRole('button', { name: /Nivel Secundario/ }).click()
  await d.getByRole('button', { name: '4to Año' }).click()
  await d.getByRole('button', { name: 'Continuar' }).click()
  const crear = d.getByRole('button', { name: 'Crear materia' })
  await expect(crear).toBeVisible()
  await crear.click()
  await expect(d).toBeHidden({ timeout: 60_000 })
  const [materia] = (await sql`SELECT id, units FROM teacher_programs WHERE user_id = ${DOCENTE}`) as { id: number; units: { topics: { name: string }[] }[] }[]
  expect(materia.units[0].topics.map((t) => t.name)).toEqual(['Movimiento rectilíneo'])

  // EQG2 · Sin revisar ninguna, dice qué hace el botón.
  const armar = page.getByRole('button', { name: /^(Crear|Armar).*tarea/ }).or(page.getByRole('link', { name: /^(Crear|Armar).*tarea/ })).first()
  if (await aparece(armar, 15_000)) await armar.click()
  else await page.goto('/teacher?seccion=tareas&armar=1')
  await contenido(page).getByText('Cinemática').first().click()
  await page.getByRole('button', { name: /^Generar/ }).first().click()
  await elegirYGenerar(page, 5)
  await expect(page.getByText('Podés guardar sin marcarlas.')).toBeVisible({ timeout: 120_000 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  await page.getByRole('button', { name: 'Listo: guardar' }).click()
  await expect(page.getByRole('button', { name: 'Mandar la tarea', exact: true })).toBeVisible({ timeout: 60_000 })

  // EQG7 · La alumna de una particular: «Entrar».
  const creada = await page.request.post('/api/teacher/classrooms', { data: { teacherProgramId: Number(materia.id), name: `E2E AZ ${SUFIJO}` } })
  expect(creada.ok()).toBe(true)
  const [aula] = (await sql`SELECT c.join_code FROM classrooms c WHERE c.teacher_id = ${DOCENTE} LIMIT 1`) as { join_code: string }[]
  const alumna = await (await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 } })).newPage()
  await alumna.goto(`/aula/${aula.join_code}`)
  await alumna.getByLabel('¿Cómo te llamás?', { exact: true }).fill('Vale Prueba AZ')
  await alumna.getByRole('button', { name: 'Entrar', exact: true }).click()
  await alumna.waitForURL(/\/aulas/)
  await expect(alumna.getByText(/^Entraste sin cuenta\./)).toBeVisible({ timeout: 60_000 })
  await alumna.context().close()
})
