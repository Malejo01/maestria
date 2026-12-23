import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'

/**
 * E11 (tanda E22) · La coordinación del instituto que da clases arma sus propios cursos. Sin IA.
 *
 *   siembra: un instituto con slug, su coordinación (cuenta DOCENTE) y un programa Superior publicado.
 *   1. «Mi cuenta» le ofrece «Cursos del instituto», además del renglón de la coordinación.
 *   2. Crea un curso desde /teacher/institucion/cursos, lo ve en la lista y en su seguimiento (`?curso=`).
 *   3. Queda en `cursos_institucion` con su instituto. Limpieza y 0 filas `stg-e22-` después.
 *
 * Exige :3100 con MAESTRIA_INSTITUCIONES=1 y MAESTRIA_INSTITUCIONES_CURSOS=1.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/e22-coordinacion-arma-cursos.spec.ts --workers=1
 */
const SUFIJO = Date.now().toString(36)
const PREF = `stg-e22-${SUFIJO}`
const COORD = `${PREF}-coord`
const UNIDADES = [{ id: 'u-1', name: 'Unidad 1', topics: [{ id: 'u-1-t-1', name: 'Tema uno' }] }]
const PROGRAMA = `Programa Ficticio E22 ${SUFIJO}`
const CURSO = `Curso Ficticio E22 ${SUFIJO}`

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let ctx: BrowserContext
let page: Page
let institutoId = 0

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  // creada_por es FK a users(id) (hotfix #584): primero la coordinación, después el instituto con su id.
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${COORD}, ${`${COORD}@staging.invalid`}, ${`Coordinación Ficticia E22 ${SUFIJO}`}, 'DOCENTE', true, 'curso', NOW(), NOW())`
  const [inst] = (await sql`INSERT INTO instituciones (nombre, slug, creada_por) VALUES (${`Instituto Prueba E22 ${SUFIJO}`}, ${PREF}, ${COORD}) RETURNING id`) as { id: number }[]
  institutoId = Number(inst.id)
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${institutoId}, ${COORD}, 'coordinacion')`
  await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el, institucion_id)
    VALUES (${`e22p${SUFIJO}`.slice(0, 15)}, ${PROGRAMA}, 'Carrera Ficticia', 1, 'Superior', ${JSON.stringify(UNIDADES)}::jsonb, 'publicado', ${PREF}, NOW(), ${institutoId})
  `
  ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(ctx)
  page = await ctx.newPage()
  await entrarConId(page, COORD)
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await ctx?.close().catch(() => {})
  const log = (que: string) => (e: unknown) => console.log(`[e22] limpieza de ${que}:`, String(e).slice(0, 160))
  await sql`DELETE FROM cursos_institucion WHERE institucion_id = ${institutoId}`.catch(log('cursos'))
  await sql`DELETE FROM miembros_institucion WHERE user_id = ${COORD}`.catch(log('membresía'))
  await sql`DELETE FROM programas_compartidos WHERE creado_por = ${PREF}`.catch(log('programa'))
  await sql`DELETE FROM instituciones WHERE id = ${institutoId}`.catch(log('instituto'))
  await sql`DELETE FROM users WHERE id = ${COORD}`.catch(log('usuario'))
  const restos = (await sql`SELECT (SELECT COUNT(*)::int FROM users WHERE id LIKE 'stg-e22-%') + (SELECT COUNT(*)::int FROM instituciones WHERE slug LIKE 'stg-e22-%')
                                   + (SELECT COUNT(*)::int FROM programas_compartidos WHERE creado_por LIKE 'stg-e22-%') AS n`) as { n: number }[]
  expect(restos[0].n, 'filas stg-e22- después de limpiar').toBe(0)
})

test('«Mi cuenta» le ofrece la coordinación y sus cursos', async () => {
  await page.goto('/cuenta')
  await expect(contenido(page).locator('[data-cuenta-institucion]')).toBeVisible({ timeout: 60_000 })
  await expect(contenido(page).locator('[data-cuenta-cursos]')).toBeVisible()
})

test('crea un curso, lo ve en la lista y en su seguimiento', async () => {
  await page.goto('/teacher/institucion/cursos')
  const pantalla = contenido(page).locator('[data-cursos-del-instituto]')
  await pantalla.getByLabel('Nombre del curso', { exact: true }).fill(CURSO)
  await pantalla.getByLabel('Programa', { exact: true }).selectOption({ label: PROGRAMA })
  await pantalla.getByRole('button', { name: 'Crear curso' }).click()
  await expect(pantalla.getByRole('heading', { name: CURSO })).toBeVisible({ timeout: 60_000 })
  await expect(pantalla.getByLabel('Link del curso', { exact: true })).toBeVisible()

  const sql = await sqlPromesa
  const filas = (await sql`SELECT id, institucion_id FROM cursos_institucion WHERE docente_id = ${COORD}`) as { id: number; institucion_id: number }[]
  expect(filas.map((f) => Number(f.institucion_id))).toEqual([institutoId])

  await page.goto(`/teacher/institucion/seguimiento?curso=${filas[0].id}`)
  await expect(contenido(page).locator('[data-seguimiento-real]')).toBeVisible({ timeout: 60_000 })
})
