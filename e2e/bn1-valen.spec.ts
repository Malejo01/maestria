import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { marca, responderUna, simularGeneracion, sqlDeStaging } from './ayudas'
import { BASE, crearGrupoConTarea, HAY_STAGING, limpiar, MOTIVO_SIN_STAGING, saltearPrimeraVez, sinViolacionesGraves, TEMAS, type Grupo } from './az-ayudas'
import { INVITADO, MI_PROGRESO } from '../lib/textos'

/**
 * BN1 · Valen, 13 años, entra como INVITADO (sin cuenta): con el código del grupo y su nombre. En el celular
 * (390 × 844) y con la IA simulada (USD 0).
 *
 *   1. Entra por el link del grupo, con su nombre, y llega a `/aulas` (se saltea la bienvenida).
 *   2. Ve solo su grupo y su tarea.
 *   3. Practica un tema del temario del grupo y ve su progreso, sin nota.
 *   4. Ve la invitación a «Crear mi cuenta».
 *   5. axe: 0 violaciones serias o críticas en cada pantalla.
 *
 *   npx playwright test e2e/bn1-valen.spec.ts --workers=1      (con `npm run dev:staging`)
 *
 * Datos: un docente nuevo por corrida (con plan, para que haya lugar), su materia, su grupo y su tarea, y un invitado
 * «E2E · Valen <sello>». Todo se borra en el `afterAll`, aunque falle algún caso (LS12).
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })
test.use({ viewport: { width: 390, height: 844 }, baseURL: BASE })

const SUFIJO = `${Date.now().toString(36)}v`
const NOMBRE = `E2E · Valen ${marca()}`
let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let grupo: Grupo | undefined
let contexto: BrowserContext | undefined
let valenId = ''
let page: Page
const sinSimular: string[] = []

/** Las rutas con un modelo detrás: lo que no tenga simulación se anota y NO llega al servidor. */
const RUTAS_DE_IA = ['**/api/curriculum/parse-program', '**/api/quiz/pista', '**/api/quiz/grade-short-answer', '**/api/quiz/revancha', '**/api/explain-error', '**/api/ayuda/como-hago']

/** Sin nota: ni porcentaje, ni «x/10», ni Aprobado/Desaprobado. */
function sinNota(texto: string, donde: string) {
  expect(texto, `${donde}: no lleva nota`).not.toMatch(/\d\s*%|\b\d+(?:[.,]\d+)?\s*\/\s*10\b|\bAprobado\b|\bDesaprobado\b|\bnota\s*:?\s*\d/i)
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(300_000)
  sql = await sqlDeStaging()
  grupo = await crearGrupoConTarea(browser, sql, SUFIJO)
  contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  page = await contexto.newPage()
  await simularGeneracion(page)
  for (const patron of RUTAS_DE_IA) {
    await page.route(patron, async (ruta) => {
      sinSimular.push(`${ruta.request().method()} ${new URL(ruta.request().url()).pathname}`)
      await ruta.abort('blockedbyclient')
    })
  }
})

/** Red de seguridad: corre SIEMPRE y borra al docente de la corrida con su grupo y a Valen, también si un caso falló. */
test.afterAll(async () => {
  const ids = valenId ? [valenId] : []
  if (!valenId) {
    // Si el caso 1 falló antes de guardar su id, se lo busca por el nombre con el sello de la corrida.
    const filas = (await sql`SELECT id FROM users WHERE name = ${NOMBRE}`.catch(() => [])) as { id: string }[]
    ids.push(...filas.map((f) => f.id))
  }
  await limpiar(sql, grupo?.docenteId ?? `stg-az-docente-${SUFIJO}`, ids, [contexto, grupo?.docente].filter((c): c is BrowserContext => Boolean(c)))
})

test('1 · Valen entra con el código del grupo y su nombre, sin cuenta', async () => {
  test.setTimeout(120_000)
  await page.goto(`/aula/${grupo!.codigo}`)
  // El botón viene apagado en el HTML del servidor y se habilita al hidratar: axe se corre ya hidratada.
  await expect(page.getByRole('button', { name: /Entrar/ }).first()).toBeEnabled({ timeout: 30_000 })
  await sinViolacionesGraves(page, `/aula/${grupo!.codigo}`)
  await page.getByRole('textbox').first().fill(NOMBRE)
  await page.getByRole('button', { name: /Entrar/ }).first().click()
  await page.waitForURL(/\/aulas/)
  await saltearPrimeraVez(page)
  valenId = ((await (await page.request.get('/api/student/viewer')).json()) as { id: string }).id
  expect(valenId).toBeTruthy()
})

test('2 · ve solo su grupo y su tarea', async () => {
  test.skip(!valenId, 'Valen no entró')
  await page.goto('/aulas')
  await saltearPrimeraVez(page)
  const principal = page.locator('main')
  await expect(principal.getByText(new RegExp(`Tarea de fracciones ${SUFIJO}`))).toBeVisible({ timeout: 30_000 })
  await expect(principal.getByRole('button', { name: 'Empezar tarea' }), 'una sola tarea').toHaveCount(1)
  // Un solo grupo: el de su profe (con su temario) y nada de otros «E2E» ajenos.
  const texto = await principal.innerText()
  expect(texto).toContain(grupo!.materia)
  const otros = (texto.match(/E2E[^\n]*/g) ?? []).filter((t) => !t.includes(SUFIJO))
  expect(otros, 'nada de grupos o tareas de otros').toEqual([])
  await expect(principal.getByRole('button', { name: new RegExp(TEMAS.bien) })).toBeVisible()
  await sinViolacionesGraves(page, '/aulas')
})

test('3 · practica un tema del temario del grupo y ve su progreso, sin nota', async () => {
  test.skip(!valenId, 'Valen no entró')
  test.setTimeout(180_000)
  await page.goto('/aulas')
  await saltearPrimeraVez(page)
  await page.locator('main').getByRole('button', { name: new RegExp(TEMAS.bien) }).click()
  await expect(page.getByText(/^1\/\d+$/)).toBeVisible({ timeout: 60_000 })
  const total = Number((await page.getByText(/^1\/\d+$/).innerText()).split('/')[1])
  await sinViolacionesGraves(page, 'una pregunta de la práctica')
  for (let i = 1; i <= total; i++) {
    await expect(page.getByText(new RegExp(`^${i}/${total}$`))).toBeVisible()
    await responderUna(page)
  }
  await expect(page.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 60_000 })
  sinNota(await page.locator('body').innerText(), 'el resultado de la práctica')
  await sinViolacionesGraves(page, 'el resultado de la práctica')

  await page.goto('/history')
  await expect(page.getByRole('heading', { name: MI_PROGRESO.titulo, level: 1 })).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('main').getByText(TEMAS.bien).first()).toBeVisible({ timeout: 30_000 })
  sinNota(await page.locator('main').innerText(), 'Mi progreso')
  await sinViolacionesGraves(page, '/history')
})

test('4 · ve la invitación a «Crear mi cuenta»', async () => {
  test.skip(!valenId, 'Valen no entró')
  await page.goto('/aulas')
  await saltearPrimeraVez(page)
  const aviso = page.getByRole('region', { name: INVITADO.regionAria })
  await expect(aviso).toContainText(INVITADO.aviso)
  await expect(aviso.getByRole('button', { name: INVITADO.crearCuenta }).or(aviso.getByRole('link', { name: INVITADO.crearCuenta }))).toBeVisible()
  await sinViolacionesGraves(page, '/aulas con el aviso de invitado')
})

test('sin IA sin simular', () => {
  expect(sinSimular, 'rutas de IA llamadas SIN simular (habrían gastado)').toEqual([])
})
