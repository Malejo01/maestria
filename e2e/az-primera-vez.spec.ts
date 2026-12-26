import { expect, test, type BrowserContext } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { alumnaConCuenta, BASE, crearGrupoConTarea, HAY_STAGING, limpiar, MOTIVO_SIN_STAGING, sinViolacionesGraves, type Grupo } from './az-ayudas'


/**
 * AZ5 · La primera vez del alumno (AZ1), de punta a punta, a 390 px y con axe:
 *   - un invitado que entra desde el link de un grupo ve los 3 pasos, los recorre y no vuelven al recargar;
 *   - otro invitado saltea desde el primero y tampoco vuelve;
 *   - una alumna con cuenta lo ve igual y su «Saltear» no vuelve;
 *   - un docente en la vista previa de alumno (`/aulas`) no lo ve.
 *
 *   npx playwright test e2e/az-primera-vez.spec.ts      (con `npm run dev:staging`)
 *
 * Datos ficticios «E2E AZ», un docente nuevo por corrida, borrado al final. Sin IA.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })
test.use({ viewport: { width: 390, height: 844 }, baseURL: BASE })

const SUFIJO = Date.now().toString(36)
const DIALOGO = 'Primeros pasos'
const PASOS = ['Esto es MaestrIA', 'Tus tareas están en «Mis tareas»', 'Si no sabés, pedí una pista']

let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let grupo: Grupo
const ids: string[] = []
const contextos: BrowserContext[] = []

test.beforeAll(async ({ browser }) => {
  test.setTimeout(180_000)
  sql = await sqlDeStaging()
  grupo = await crearGrupoConTarea(browser, sql, SUFIJO)
  contextos.push(grupo.docente)
})

test.afterAll(async () => {
  await limpiar(sql, grupo?.docenteId ?? `stg-az-docente-${SUFIJO}`, ids, contextos)
})

test('invitado desde el link del grupo: los 3 pasos, y no vuelven al recargar', async ({ browser }) => {
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 } })
  contextos.push(contexto)
  const page = await contexto.newPage()
  await page.goto(`/aula/${grupo.codigo}`)
  await page.getByLabel('¿Cómo te llamás?', { exact: true }).fill('Valen Prueba AZ')
  await page.getByRole('button', { name: /^Entrar al (grupo|curso)$/ }).click()
  await page.waitForURL(/\/aulas/)
  ids.push(((await (await page.request.get('/api/student/viewer')).json()) as { id: string }).id)

  const dialogo = page.getByRole('dialog', { name: DIALOGO })
  await expect(dialogo).toBeVisible({ timeout: 30_000 })
  await expect(dialogo.getByText('Paso 1 de 3')).toBeVisible()
  await expect(dialogo.getByRole('heading', { name: PASOS[0] })).toBeVisible()
  await expect(dialogo.getByRole('button', { name: 'Saltear' })).toBeVisible()
  // El foco queda adentro del diálogo y los botones son táctiles (44 px).
  await page.waitForTimeout(600) // la entrada del diálogo escala un instante: medir recién cuando asienta
  for (const nombre of ['Saltear', 'Siguiente']) {
    const caja = await dialogo.getByRole('button', { name: nombre }).boundingBox()
    expect(caja?.height ?? 0, nombre).toBeGreaterThanOrEqual(43.9)
  }
  await sinViolacionesGraves(page, 'primera vez (paso 1)')

  await dialogo.getByRole('button', { name: 'Siguiente' }).click()
  await expect(dialogo.getByRole('heading', { name: PASOS[1] })).toBeVisible()
  await expect(dialogo.getByRole('button', { name: 'Saltear' })).toBeVisible()
  await dialogo.getByRole('button', { name: 'Siguiente' }).click()
  await expect(dialogo.getByRole('heading', { name: PASOS[2] })).toBeVisible()
  await dialogo.getByRole('button', { name: 'Empezar' }).click()
  await expect(dialogo).toBeHidden()

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Mis tareas', level: 1 })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('dialog', { name: DIALOGO })).toHaveCount(0)
})

test('invitado que saltea desde el primer paso: no vuelve, y un clic afuera no lo cierra', async ({ browser }) => {
  const { contexto, id } = await (async () => {
    const c = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 } })
    const unido = await c.request.post('/api/classrooms/join', { data: { code: grupo.codigo, displayName: 'Vale Prueba AZ' } })
    expect(unido.ok(), await unido.text()).toBe(true)
    return { contexto: c, id: ((await (await c.request.get('/api/student/viewer')).json()) as { id: string }).id }
  })()
  contextos.push(contexto)
  ids.push(id)
  const page = await contexto.newPage()
  await page.goto('/aulas')
  const dialogo = page.getByRole('dialog', { name: DIALOGO })
  await expect(dialogo).toBeVisible({ timeout: 30_000 })
  // Un clic en la esquina (sobre el velo) no cuenta como saltear.
  await page.mouse.click(5, 5)
  await expect(dialogo).toBeVisible()
  await dialogo.getByRole('button', { name: 'Saltear' }).click()
  await expect(dialogo).toBeHidden()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Mis tareas', level: 1 })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('dialog', { name: DIALOGO })).toHaveCount(0)
})

test('alumna con cuenta: lo ve, cierra con Escape y no vuelve', async ({ browser }) => {
  const { contexto, id } = await alumnaConCuenta(browser, sql, SUFIJO, 'Sofi', grupo.codigo)
  contextos.push(contexto)
  ids.push(id)
  const page = await contexto.newPage()
  await page.goto('/aulas')
  const dialogo = page.getByRole('dialog', { name: DIALOGO })
  await expect(dialogo).toBeVisible({ timeout: 30_000 })
  await expect(dialogo.getByText('Paso 1 de 3')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialogo).toBeHidden()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Mis tareas', level: 1 })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('dialog', { name: DIALOGO })).toHaveCount(0)
})

test('un docente en la vista previa de alumno no ve la primera vez', async ({ browser }) => {
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 } })
  contextos.push(contexto)
  const page = await contexto.newPage()
  await page.goto('/')
  await entrarConId(page, grupo.docenteId)
  await page.goto('/aulas')
  await expect(page.getByRole('heading', { name: 'Mis tareas', level: 1 })).toBeVisible({ timeout: 30_000 })
  await page.waitForTimeout(1_500) // espera negativa: se prueba que el diálogo NO aparece; no hay señal de algo que no ocurre
  await expect(page.getByRole('dialog', { name: DIALOGO })).toHaveCount(0)
})
