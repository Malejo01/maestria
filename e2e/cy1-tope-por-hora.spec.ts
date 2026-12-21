import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { aparece, contenido, sqlDeStaging } from './ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'

/**
 * Tanda CY · CY1 · El aviso del tope por hora dice «por hora».
 *
 * Una invitada del portal de `instituto-demo` entra por la pantalla y abre una materia. Por SQL se le siembran 6 filas de
 * `ai_usage_log` (endpoint `autodidacta`, `is_guest`, costo 0, dentro de la última hora): con su tope de la hora (6), el
 * próximo `POST /api/generate-quiz` (que NO se ataja) tiene que cortar con 429 antes de llegar a la IA, y el texto tiene que
 * decir «6 veces por hora», no «por día».
 *
 *   npx playwright test e2e/cy1-tope-por-hora.spec.ts --workers=1        (con `npm run dev:staging` y MAESTRIA_PORTAL_INSTITUCION=1)
 *
 * Datos: la invitada se llama `stg-cy1-<sufijo>`; se borra (con sus materias y sus filas de uso) en el `afterAll`.
 * La IA no se llama: el 429 sale del guardia, antes del modelo. Se verifica por la base (siguen 6 filas, sin filas nuevas).
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const SLUG = 'instituto-demo'
const PREFIJO = 'stg-cy1-'
const NOMBRE = `${PREFIJO}${Date.now().toString(36)}`
const GRAVES = new Set(['serious', 'critical'])

let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let contexto: BrowserContext
let page: Page
let materiaId = 0
let userId = ''
let cuerpo429 = ''

async function sinDesborde(p: Page) {
  const { ancho, visible } = await p.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect(ancho, `scrollWidth ${ancho} > clientWidth ${visible}: hay desborde horizontal`).toBeLessThanOrEqual(visible)
}

async function sinGraves(p: Page, donde: string) {
  const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  expect(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), `axe en ${donde}`).toEqual([])
}

async function filasDeUso(): Promise<number> {
  const [r] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id = ${userId}`) as { n: number }[]
  return r.n
}

async function limpiar() {
  const filas = (await sql`SELECT id FROM users WHERE name LIKE ${PREFIJO + '%'} AND is_guest = TRUE`) as { id: string }[]
  for (const { id } of filas) {
    await sql`DELETE FROM ai_usage_log WHERE user_id = ${id}`.catch((e) => console.log('[cy1] limpieza de usos:', String(e).slice(0, 120)))
    await sql`DELETE FROM teacher_programs WHERE user_id = ${id} AND personal = TRUE`.catch((e) => console.log('[cy1] limpieza de materias:', String(e).slice(0, 120)))
    await sql`DELETE FROM users WHERE id = ${id} AND is_guest = TRUE`.catch((e) => console.log('[cy1] limpieza del invitado:', String(e).slice(0, 120)))
  }
}

test.beforeAll(async ({ browser }) => {
  sql = await sqlDeStaging()
  contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  page = await contexto.newPage()
})

test.afterAll(async () => {
  try {
    if (sql) {
      await limpiar()
      const [resto] = (await sql`SELECT COUNT(*)::int AS n FROM users WHERE name LIKE ${PREFIJO + '%'}`) as { n: number }[]
      console.log(`[cy1] filas stg-cy1- que quedan en users: ${resto.n}`)
    }
  } finally {
    await contexto?.close()
  }
})

test('1 · la invitada entra por el portal y abre una materia', async () => {
  await page.goto(`/i/${SLUG}`)
  await esperarHidratacion(page)
  for (const c of ['Profesorado de Educación Primaria \\(ficticio\\)', 'Profesorado de Matemática \\(ficticio\\)']) {
    const boton = page.getByRole('button', { name: new RegExp(c) })
    if ((await boton.getAttribute('aria-expanded')) !== 'true') await boton.click()
  }
  await page.getByRole('button', { name: /^Didáctica de la Matemática/ }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Tu nombre', { exact: true }).fill(NOMBRE)
  await dialogo.getByRole('button', { name: 'Entrar a Didáctica de la Matemática' }).click()
  await page.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
  materiaId = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
  expect(materiaId).toBeGreaterThan(0)
  await esperarHidratacion(page)
  await expect(page.getByRole('heading', { name: 'Practicá lo que quieras' })).toBeVisible()

  const [u] = (await sql`SELECT id FROM users WHERE name = ${NOMBRE} AND is_guest = TRUE`) as { id: string }[]
  expect(u?.id, 'la invitada no quedó en la base').toBeTruthy()
  userId = u.id
})

test('2 · con 6 usos en la hora, el corte dice «6 veces por hora» y no llega a la IA', async () => {
  expect(userId, 'depende del test 1').not.toBe('')
  await sql`
    INSERT INTO ai_usage_log (user_id, is_guest, endpoint, model, status, estimated_cost_usd, created_at)
    SELECT ${userId}, TRUE, 'autodidacta', 'stg-cy1-siembra', 'ok', 0, NOW() - make_interval(mins => g)
    FROM generate_series(1, 6) g
  `
  expect(await filasDeUso()).toBe(6)

  await page.goto(`/autodidacta/${materiaId}`)
  await esperarHidratacion(page)
  // BW2: «Todo el programa» es una casilla (en el portal ya viene tildada).
  await page.getByRole('checkbox', { name: 'Todo el programa', exact: true }).check()
  await page.getByRole('button', { name: 'Cuestionario', exact: true }).click()
  await page.getByRole('button', { name: '5 preguntas', exact: true }).click()

  const respuesta = page.waitForResponse((r) => r.url().endsWith('/api/generate-quiz') && r.request().method() === 'POST', { timeout: 30_000 })
  await page.getByRole('button', { name: /^Generar \d+ preguntas?$/ }).and(page.locator(':enabled')).click()
  const r = await respuesta
  cuerpo429 = await r.text()
  expect(r.status(), cuerpo429).toBe(429)
  expect(cuerpo429).toContain('6 veces por hora')
  expect(cuerpo429).not.toContain('por día')

  // CY6: una invitada nueva no tiene nada abajo: la pantalla dice cuándo probar de nuevo, sin mandarla a «repasar», y «Empezar» queda deshabilitado.
  expect(await aparece(contenido(page).getByText(/Probá de nuevo en/), 8_000), 'la pantalla tendría que decir «Probá de nuevo en»').toBe(true)
  await expect(contenido(page).getByText(/repasá lo que ya tenés abajo/)).toHaveCount(0)
  await expect(contenido(page).getByText(/por día/)).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Generar \d+ preguntas?$/ })).toBeDisabled()

  // El corte llegó antes de la IA: la invitada sigue con 6 filas.
  expect(await filasDeUso(), 'el corte tendría que llegar antes de la IA: sin filas nuevas').toBe(6)
})

test('3 · a 390 y 1280, sin desborde y sin problemas graves de accesibilidad', async () => {
  for (const [ancho, alto] of [[390, 844], [1280, 800]] as const) {
    await page.setViewportSize({ width: ancho, height: alto })
    await page.goto(`/autodidacta/${materiaId}`)
    await esperarHidratacion(page)
    await expect(page.getByRole('heading', { name: 'Practicá lo que quieras' })).toBeVisible()
    await sinDesborde(page)
    await sinGraves(page, `${ancho} px`)
  }
})

test('4 · limpieza: 0 filas stg-cy1- en users y en ai_usage_log', async () => {
  await limpiar()
  const [u] = (await sql`SELECT COUNT(*)::int AS n FROM users WHERE name LIKE ${PREFIJO + '%'}`) as { n: number }[]
  const [l] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE model = 'stg-cy1-siembra' OR user_id = ${userId}`) as { n: number }[]
  expect(u.n).toBe(0)
  expect(l.n).toBe(0)
})
