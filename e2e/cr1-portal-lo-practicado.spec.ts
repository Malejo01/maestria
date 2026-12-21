import { mkdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, preguntasSimuladas, sqlDeStaging } from './ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING, sinViolacionesGraves } from './az-ayudas'
import { carpetaDeCapturas } from './capturas'

/**
 * Tanda CR · CR1: la materia del portal muestra lo practicado sin diagnóstico. SIN IA (USD 0).
 *
 * Una invitada del portal (`/i/instituto-demo`, sin cuenta) entra a una materia y se le siembran por SQL 2 prácticas
 * (`autodidacta_resultados`), sin diagnóstico. En la materia, a 390 y a 1280 y en claro y en oscuro:
 *   - se ven la grilla («Lo que ya sabés» / «Lo que tenés que reforzar») y el progreso por unidad;
 *   - no se ven ni el pase, ni el plan, ni «Para hoy», ni el simulacro;
 *   - un solo botón de diagnóstico, después de la grilla, y «Practicá lo que quieras» antes de la grilla;
 *   - «Practicar este tema» arma la práctica: `/api/generate-quiz` se ataja con `page.route` y se cuenta en 1;
 *   - axe sin serious ni critical.
 * `/api/autodidacta/<id>/trabajo-practico`, `/api/curriculum/parse-program` y `/api/quiz/grade-short-answer` se abortan y se cuentan: 0.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cr1-portal-lo-practicado.spec.ts --workers=1
 *
 * Datos: el instituto de `scripts/seed-staging-instituto-demo.ts`. La invitada se llama «stg-cr1-<sufijo>» y se borra (con sus
 * materias y resultados) en el `afterAll`, aunque falle un caso. Capturas en `test-results/` (CO5).
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const SLUG = 'instituto-demo'
const MATERIA = 'Didáctica de la Matemática'
const NOMBRE = `stg-cr1-${Date.now().toString(36)}`
const DIR = carpetaDeCapturas('cr1')
const T = {
  sabes: 'Lo que ya sabés',
  reforzar: 'Lo que tenés que reforzar',
  practicar: 'Practicá lo que quieras',
  diagnostico: '¿Querés saber por dónde empezar?',
}

const aIA: string[] = []
let generaciones = 0
let sql: Awaited<ReturnType<typeof sqlDeStaging>> | undefined
let contexto: BrowserContext
let page: Page
let materiaId = 0
let temaFlojo = ''

async function atajarIA(p: Page) {
  await p.route('**/api/generate-quiz', async (ruta) => {
    generaciones++
    const pedido = ruta.request().postDataJSON() as { questionCount?: number } | null
    await ruta.fulfill({ json: { questions: preguntasSimuladas(Number(pedido?.questionCount) || 5) } })
  })
  for (const patron of ['**/api/autodidacta/*/trabajo-practico', '**/api/curriculum/parse-program', '**/api/quiz/grade-short-answer']) {
    await p.route(patron, async (ruta) => {
      aIA.push(`${ruta.request().method()} ${new URL(ruta.request().url()).pathname}`)
      await ruta.abort('blockedbyclient')
    })
  }
}

async function ponerModo(p: Page, modo: 'claro' | 'oscuro') {
  await p.evaluate((m) => {
    try {
      localStorage.setItem('maestria-tema', m)
    } catch {
      /* sin storage */
    }
    document.documentElement.setAttribute('data-theme', m)
  }, modo)
  await p.waitForTimeout(250)
}

test.beforeAll(async ({ browser }) => {
  mkdirSync(DIR, { recursive: true })
  sql = await sqlDeStaging().catch(() => undefined)
  contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  page = await contexto.newPage()
  await atajarIA(page)
})

test.afterAll(async () => {
  try {
    if (sql) {
      const filas = (await sql`SELECT id FROM users WHERE name = ${NOMBRE} AND is_guest = TRUE`) as { id: string }[]
      for (const { id } of filas) {
        await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${id}`.catch(() => {})
        await sql`DELETE FROM autodidacta_usos WHERE user_id = ${id}`.catch(() => {})
        await sql`DELETE FROM teacher_programs WHERE user_id = ${id} AND personal = TRUE`.catch(() => {})
        await sql`DELETE FROM users WHERE id = ${id} AND is_guest = TRUE`.catch(() => {})
      }
    }
  } finally {
    await contexto?.close()
  }
})

test('1 · la invitada entra y se siembran 2 prácticas sin diagnóstico', async () => {
  test.skip(!sql, 'sin conexión a staging para sembrar')
  await page.goto(`/i/${SLUG}`)
  await esperarHidratacion(page)
  for (const nombre of ['Profesorado de Educación Primaria (ficticio)', 'Profesorado de Matemática (ficticio)']) {
    const boton = page.getByRole('button', { name: new RegExp(nombre.replace(/[()]/g, '\\$&')) })
    if ((await boton.getAttribute('aria-expanded')) !== 'true') await boton.click()
  }
  await page.getByRole('button', { name: new RegExp(`^${MATERIA}`) }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Tu nombre', { exact: true }).fill(NOMBRE)
  await dialogo.getByRole('button', { name: `Entrar a ${MATERIA}` }).click()
  await page.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
  materiaId = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
  expect(materiaId).toBeGreaterThan(0)

  const [invitada] = (await sql!`SELECT id FROM users WHERE name = ${NOMBRE} AND is_guest = TRUE`) as { id: string }[]
  expect(invitada, 'la invitada del portal tiene que existir').toBeTruthy()
  const [prog] = (await sql!`SELECT units FROM teacher_programs WHERE id = ${materiaId}`) as { units: { topics: { name: string }[] }[] | string }[]
  const unidades = typeof prog.units === 'string' ? JSON.parse(prog.units) : prog.units
  const temas = unidades.flatMap((u: { topics: { name: string }[] }) => u.topics.map((t) => t.name))
  expect(temas.length).toBeGreaterThanOrEqual(2)
  const [bien, flojo] = temas
  temaFlojo = flojo
  const por = (a: [string, number, number][]) => JSON.stringify(a.map(([tema, correctas, total]) => ({ tema, correctas, total })))
  await sql!`
    INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES
      (${invitada.id}, ${materiaId}, 'practica', ${por([[bien, 3, 3], [flojo, 0, 2]])}::jsonb, NOW() - INTERVAL '2 days'),
      (${invitada.id}, ${materiaId}, 'practica', ${por([[bien, 2, 2], [flojo, 0, 2]])}::jsonb, NOW() - INTERVAL '1 day')
  `
})

for (const ancho of [390, 1280] as const) {
  for (const modo of ['claro', 'oscuro'] as const) {
    test(`2 · la materia muestra lo practicado, sin pase ni plan (${ancho} px, ${modo})`, async () => {
      test.skip(!materiaId || !temaFlojo, 'depende del test 1')
      test.setTimeout(120_000)
      await page.setViewportSize({ width: ancho, height: ancho === 390 ? 844 : 800 })
      await page.goto(`/autodidacta/${materiaId}`)
      await esperarHidratacion(page)
      await ponerModo(page, modo)

      const sabes = page.getByRole('heading', { name: T.sabes })
      await expect(sabes).toBeVisible({ timeout: 60_000 })
      await expect(page.getByRole('heading', { name: T.reforzar })).toBeVisible()
      await expect(page.getByText(temaFlojo).first()).toBeVisible()
      const progreso = contenido(page).locator('[data-progreso-unidades]')
      await expect(progreso).toBeVisible()

      // Lo que sigue apagado en el portal.
      await expect(contenido(page).locator('[data-para-hoy]')).toHaveCount(0)
      await expect(page.locator('#plan')).toHaveCount(0)
      await expect(contenido(page).locator('[data-pase]')).toHaveCount(0)
      await expect(page.locator('#simulacro')).toHaveCount(0)
      await expect(contenido(page).locator('[data-post-examen]')).toHaveCount(0)

      // «Practicá lo que quieras» antes de la grilla; un solo diagnóstico, después.
      const yPracticar = (await page.getByRole('heading', { name: T.practicar }).boundingBox())!.y
      const ySabes = (await sabes.boundingBox())!.y
      const yProgreso = (await progreso.boundingBox())!.y
      const diag = page.getByRole('heading', { name: T.diagnostico })
      await expect(diag).toBeVisible()
      const yDiag = (await diag.boundingBox())!.y
      expect(yPracticar, 'Practicá lo que quieras va antes de la grilla').toBeLessThan(ySabes)
      expect(yDiag, 'el diagnóstico opcional va después de la grilla').toBeGreaterThan(ySabes)
      expect(yDiag, 'el diagnóstico opcional va después del progreso por unidad').toBeGreaterThan(yProgreso)
      await expect(page.getByRole('button', { name: /diagn[oó]stico/i })).toHaveCount(1)

      await page.screenshot({ path: `${DIR}/materia-${ancho}-${modo}.png`, fullPage: true })
      await sinViolacionesGraves(page, `portal con prácticas (${modo})`)
    })
  }
}

test('3 · «Practicar este tema» arma la práctica con la IA atajada (1 pedido)', async () => {
  test.skip(!materiaId || !temaFlojo, 'depende del test 1')
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/autodidacta/${materiaId}`)
  await esperarHidratacion(page)
  const antes = generaciones
  await page.getByRole('button', { name: `Practicar este tema: ${temaFlojo}` }).click()
  await page.getByRole('radio').first().waitFor({ state: 'visible', timeout: 30_000 })
  expect(generaciones - antes, 'un solo pedido de generación').toBe(1)
  await page.screenshot({ path: `${DIR}/practica-del-tema-390.png` })
  expect(aIA, 'ninguna otra ruta de IA recibió pedidos').toEqual([])
})
