import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { simularGeneracion, sqlDeStaging } from './ayudas'
import { alumnaConCuenta, BASE, crearGrupoConTarea, hacerLaTarea, HAY_STAGING, invitadoEnElGrupo, limpiar, MOTIVO_SIN_STAGING, saltearPrimeraVez, sinViolacionesGraves, TEMAS, type Grupo } from './az-ayudas'

/**
 * AZ5 · Mi progreso por tema (AZ2), de punta a punta, a 390 px y con axe:
 *   - un invitado hace una tarea simulada (8 bien en un tema, 6 bien en otro, 6 mal en el tercero) y en
 *     `/aulas/progreso` ve «Bien», «Regular» y «A reforzar» sin nota ni porcentaje, de dónde sale
 *     (tareas o práctica) y «Practicar …», que arranca una práctica con la IA simulada;
 *   - una alumna con cuenta ve lo mismo en «Mi progreso» → «Por tema» (`/history?tab=temas`);
 *   - una alumna que todavía no hizo nada ve el estado vacío.
 *
 *   npx playwright test e2e/az-progreso.spec.ts      (con `npm run dev:staging`)
 *
 * Datos ficticios «E2E AZ», un docente nuevo por corrida, borrado al final. La generación de la
 * práctica va simulada en el navegador: USD 0.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })
test.use({ viewport: { width: 390, height: 844 }, baseURL: BASE })

const SUFIJO = Date.now().toString(36)
let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let grupo: Grupo
const ids: string[] = []
const contextos: BrowserContext[] = []
let invitado: BrowserContext
let alumna: BrowserContext

test.beforeAll(async ({ browser }) => {
  test.setTimeout(600_000)
  sql = await sqlDeStaging()
  grupo = await crearGrupoConTarea(browser, sql, SUFIJO)
  contextos.push(grupo.docente)

  const inv = await invitadoEnElGrupo(browser, grupo.codigo, 'Valen Prueba AZ')
  invitado = inv.contexto
  ids.push(inv.id)
  contextos.push(invitado)
  await hacerLaTarea(await invitado.newPage(), grupo.materia)

  const alu = await alumnaConCuenta(browser, sql, SUFIJO, 'Sofi', grupo.codigo)
  alumna = alu.contexto
  ids.push(alu.id)
  contextos.push(alumna)
  await hacerLaTarea(await alumna.newPage(), grupo.materia)
})

test.afterAll(async () => {
  await limpiar(sql, grupo?.docenteId ?? `stg-az-docente-${SUFIJO}`, ids, contextos)
})

/** Lo que tienen que cumplir las dos pantallas: el estado de cada tema, sin nota ni porcentaje. */
async function verLosTres(page: Page) {
  const fila = (tema: string) => page.getByRole('listitem').filter({ hasText: tema })
  await expect(fila(TEMAS.bien)).toContainText('Bien', { timeout: 30_000 })
  await expect(fila(TEMAS.regular)).toContainText('Regular')
  await expect(fila(TEMAS.flojo)).toContainText('A reforzar')
  // Sin nota ni porcentaje: ni «80 %», ni «6/10», ni «nota».
  const texto = (await page.locator('main').innerText()).replace(/\s+/g, ' ')
  expect(texto).not.toMatch(/\d\s?%/)
  expect(texto).not.toMatch(/\b\d+([.,]\d)?\s?\/\s?10\b/)
  expect(texto).not.toMatch(/nota:/i)
  // El que ya está «Bien» no necesita práctica; los otros dos sí.
  await expect(fila(TEMAS.bien).getByRole('button', { name: /^Practicar/ })).toHaveCount(0)
  await expect(fila(TEMAS.regular).getByRole('button', { name: /^Practicar/ })).toBeVisible()
  await expect(fila(TEMAS.flojo).getByRole('button', { name: /^Practicar/ })).toBeVisible()
  // De dónde sale: una tarea y ninguna práctica.
  await fila(TEMAS.flojo).getByRole('button', { name: /de dónde sale/ }).click()
  await expect(fila(TEMAS.flojo).getByText('1 tarea, 0 prácticas')).toBeVisible()
}

test('invitado: «Ver cómo voy» lleva a su progreso por tema y practica con la IA simulada', async () => {
  test.setTimeout(180_000)
  const page = await invitado.newPage()
  await simularGeneracion(page)
  await page.goto('/aulas')
  await saltearPrimeraVez(page)
  await page.getByRole('link', { name: 'Ver cómo voy' }).click()
  await page.waitForURL(/\/aulas\/progreso/)
  await expect(page.getByRole('heading', { name: 'Mi progreso', level: 1 })).toBeVisible()
  await verLosTres(page)
  await page.waitForTimeout(600) // el panel «de dónde sale» entra con un fundido de 0,2 s: axe a mitad de camino mide un contraste falso
  await sinViolacionesGraves(page, '/aulas/progreso')

  // «Practicar …» arma una práctica del tema (generación simulada) y la empieza.
  await page.getByRole('listitem').filter({ hasText: TEMAS.flojo }).getByRole('button', { name: /^Practicar/ }).click()
  await expect(page.getByText(/^1\/\d+$/)).toBeVisible({ timeout: 60_000 })
  await page.close()
})

test('alumna con cuenta: Mi progreso → Por tema', async () => {
  const page = await alumna.newPage()
  await page.goto('/aulas')
  await saltearPrimeraVez(page)
  await page.getByRole('link', { name: 'Mi progreso' }).first().click()
  await page.waitForURL(/\/history/)
  await page.getByRole('tab', { name: 'Por tema' }).click()
  await verLosTres(page)
  await page.waitForTimeout(600) // fundido del panel «de dónde sale» (0,2 s)
  await sinViolacionesGraves(page, '/history?tab=temas')
  await page.close()
})

test('alumna que todavía no hizo nada: estado vacío claro, con salida a sus tareas', async ({ browser }) => {
  const nueva = await alumnaConCuenta(browser, sql, `${SUFIJO}v`, 'Vacia', grupo.codigo)
  contextos.push(nueva.contexto)
  ids.push(nueva.id)
  const page = await nueva.contexto.newPage()
  await page.goto('/history?tab=temas')
  await expect(page.getByRole('heading', { name: 'Todavía no hay temas' })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('link', { name: 'Ir a mis tareas' })).toBeVisible()
  await sinViolacionesGraves(page, '/history?tab=temas (vacío)')
  await page.close()
})
