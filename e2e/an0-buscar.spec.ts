import { expect, test, type Page } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { BASE } from './base'
import { COOKIE_DE_PERFIL } from '../lib/perfil-de-inicio'

/**
 * AN0 · Encontrar a un alumno en un segundo (e2e corto).
 *
 * Docente propio y fijo de staging (`stg-an0-docente`, @staging.invalid) con una
 * materia, un grupo con dos alumnos y un particular con tilde («Mónica E2E AN0»,
 * una invitación del docente). EQD5.1: el docente trabaja con «Las dos» (modalidad curso y la
 * preferencia de inicio `ambos`), así esa invitación es «Particular»; quien sólo tiene cursos la vería
 * en su curso. Todo con el prefijo
 * «E2E AN0»; se borra y se vuelve a armar al empezar y se borra al terminar
 * (idempotente: correrlo dos veces seguidas anda igual).
 *
 * [BLOQUEADO EN EL CI DE GITHUB] Necesita `npm run dev:staging`:
 *   npx playwright test e2e/an0-buscar.spec.ts
 */
const DOCENTE_ID = 'stg-an0-docente'
const ALUMNOS_IDS = ['stg-an0-alumno-1', 'stg-an0-alumno-2', 'stg-an0-alumno-3']
const MATERIA = 'E2E AN0 Historia'
const GRUPO = 'E2E AN0 2.º A'
const TITULO_GRUPO = `${MATERIA} · ${GRUPO}`
const PARTICULAR = 'Mónica E2E AN0'
const CLAVE_DE_FILTRO = 'maestria:alumnos:filtro'
const URL_ALUMNOS = '/teacher?seccion=alumnos&vista=alumnos'

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

async function limpiar(sql: Sql) {
  // Los grupos y las materias caen en cascada con el docente.
  await sql`DELETE FROM users WHERE id = ${DOCENTE_ID} OR id = ANY(${ALUMNOS_IDS})`
}

async function armar(sql: Sql) {
  await limpiar(sql)
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba AN0', 'DOCENTE', true, 'curso', NOW(), NOW())
  `
  const [programa] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units)
    VALUES (${DOCENTE_ID}, ${MATERIA}, '{}'::jsonb, '[]'::jsonb) RETURNING id
  `) as { id: number }[]
  const [grupo] = (await sql`
    INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
    VALUES (${DOCENTE_ID}, ${programa.id}, ${GRUPO}, ${'AN0' + Math.random().toString(36).slice(2, 5).toUpperCase()}, 'open') RETURNING id
  `) as { id: number }[]
  const nombres = ['Ana E2E AN0', 'Bruno E2E AN0', 'Carla E2E AN0']
  for (const [i, id] of ALUMNOS_IDS.entries()) {
    await sql`
      INSERT INTO users (id, email, name, role, is_onboarded, is_guest, created_at, updated_at)
      VALUES (${id}, ${`${id}@staging.invalid`}, ${nombres[i]}, 'ALUMNO', true, false, NOW(), NOW())
    `
    await sql`
      INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status)
      VALUES (${grupo.id}, ${id}, ${nombres[i]}, true, 'active')
    `
  }
  // El particular: una invitación del docente que todavía no entró (tiene ficha propia).
  await sql`INSERT INTO classroom_invitations (classroom_id, nombre) VALUES (${grupo.id}, ${PARTICULAR})`
}

async function entrar(page: Page) {
  // «Las dos»: la preferencia viaja en una cookie (lib/perfil-de-inicio.ts).
  await page.context().addCookies([{ name: COOKIE_DE_PERFIL, value: 'ambos', url: BASE }])
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (boton) => boton.click())
  await page.goto('/')
  await entrarConId(page, DOCENTE_ID)
  await page.goto(URL_ALUMNOS)
  await expect(page.getByRole('heading', { name: 'Mis alumnos', level: 1 })).toBeVisible({ timeout: 60_000 })
}

let sql: Sql
test.beforeAll(async () => {
  sql = await sqlDeStaging()
  await armar(sql)
})
test.afterAll(async () => {
  await limpiar(sql)
})

test('AN0 · filtros, filtro recordado y buscador sin tildes que abre la ficha', async ({ page }) => {
  await entrar(page)
  const filtros = page.getByRole('group', { name: 'Mostrar' })
  const chip = (nombre: string | RegExp) => filtros.getByRole('button', { name: nombre, exact: typeof nombre === 'string' })

  // Los chips: Todos, Particulares y el del grupo («Materia · Grupo»).
  await expect(chip('Todos')).toBeVisible()
  await expect(chip('Particulares')).toBeVisible()
  await expect(chip(TITULO_GRUPO)).toBeVisible()
  await expect(chip('Todos')).toHaveAttribute('aria-pressed', 'true')

  // Con «Todos»: «Particulares» antes que el grupo.
  const titulos = await page.getByRole('heading', { level: 2 }).allTextContents()
  const iPart = titulos.indexOf('Particulares')
  const iGrupo = titulos.indexOf(TITULO_GRUPO)
  expect(iPart, `títulos: ${titulos.join(' | ')}`).toBeGreaterThanOrEqual(0)
  expect(iGrupo).toBeGreaterThan(iPart)

  // El chip del grupo se recuerda al recargar.
  await chip(TITULO_GRUPO).click()
  await expect(chip(TITULO_GRUPO)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Ana E2E AN0').first()).toBeVisible()
  await expect(page.getByText(PARTICULAR)).toHaveCount(0)
  await page.reload()
  await expect(chip(TITULO_GRUPO)).toHaveAttribute('aria-pressed', 'true')
  await expect(chip('Todos')).toHaveAttribute('aria-pressed', 'false')

  // El buscador busca en todos (aunque el filtro sea el grupo), sin tildes ni mayúsculas.
  const campo = page.getByRole('combobox', { name: 'Buscar alumno', exact: true })
  await campo.fill('monica')
  const opcion = page.getByRole('option', { name: /Mónica E2E AN0/ })
  await expect(opcion).toBeVisible()
  await expect(opcion.getByText('Particular', { exact: true })).toBeVisible()
  await campo.press('Enter')
  await page.waitForURL(/\/teacher\/alumnos\//, { timeout: 60_000 })
  expect(new URL(page.url()).pathname).toMatch(/^\/teacher\/alumnos\/.+/)

  // Se deja el filtro como estaba para la próxima corrida.
  await page.evaluate((k) => window.localStorage.removeItem(k), CLAVE_DE_FILTRO)
})

test('AN0 · a 390 px el buscador y los chips entran sin scroll horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await entrar(page)
  const filtros = page.getByRole('group', { name: 'Mostrar' })
  const campo = page.getByRole('combobox', { name: 'Buscar alumno', exact: true })
  await expect(filtros).toBeVisible()
  await expect(campo).toBeVisible()
  await campo.fill('monica')
  await expect(page.getByRole('option', { name: /Mónica E2E AN0/ })).toBeVisible()

  const medidas = await page.evaluate(() => ({
    pagina: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }))
  expect(medidas.pagina, 'la página no debe desbordar a los costados').toBeLessThanOrEqual(0)
  for (const el of [campo, filtros]) {
    const caja = await el.boundingBox()
    expect(caja && caja.x >= 0 && caja.x + caja.width <= 390, 'entra en 390 px').toBe(true)
  }
  // AN0b: los chips se desplazan de costado dentro de su fila (overflow-x) en vez de ensanchar la página:
  // cada uno mide lo que un chip (tope 16 rem) y el primero se ve entero; la fila no se sale de 390 px.
  const botones = await filtros.getByRole('button').all()
  for (const boton of botones) {
    const caja = await boton.boundingBox()
    expect(caja && caja.width <= 16 * 16 + 1, 'cada chip mide a lo sumo 16 rem').toBe(true)
  }
  const primero = await botones[0].boundingBox()
  expect(primero && primero.x >= 0 && primero.x + primero.width <= 390, 'el primer chip se ve entero').toBe(true)
})
