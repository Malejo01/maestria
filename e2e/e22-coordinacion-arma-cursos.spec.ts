import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion } from './az-ayudas'
import { BASE } from './base'
import { CURSOS_INSTITUTO as C, SEGUIMIENTO_CURSO as S } from '../lib/textos'

/**
 * E11 (tanda E22) · La coordinación del instituto que da clases arma sus propios cursos. Sin IA.
 *
 *   siembra: un instituto con slug, su coordinación (cuenta DOCENTE) y un programa Superior publicado.
 *   1. «Mi cuenta» le ofrece «Cursos del instituto», además del renglón de la coordinación.
 *   2. Crea un curso desde /teacher/institucion/cursos, lo ve en la lista y en su seguimiento (`?curso=`).
 *   3. Queda en `cursos_institucion` con su instituto.
 *   4. Una alumna con cuenta se suma por el link, lee la variante del consentimiento (su docente además coordina) y la acepta; en la
 *      base queda `consentimiento_version` = 'curso-2026-12-v1-coord'.
 *   5. La coordinación la ve en el seguimiento, con la nota de privacidad de su caso. Limpieza y 0 filas `stg-e22-` después.
 *
 * Exige :3100 con MAESTRIA_INSTITUCIONES=1, MAESTRIA_INSTITUCIONES_CURSOS=1 y MAESTRIA_PORTAL_INSTITUCION=1.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/e22-coordinacion-arma-cursos.spec.ts --workers=1
 */
const SUFIJO = Date.now().toString(36)
const PREF = `stg-e22-${SUFIJO}`
const COORD = `${PREF}-coord`
const COORD_NOMBRE = `Coordinación Ficticia E22 ${SUFIJO}`
const ALUMNA = `${PREF}-alumna`
const ALUMNA_NOMBRE = `Alumna Ficticia E22 ${SUFIJO}`
const IA = /\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/
const UNIDADES = [{ id: 'u-1', name: 'Unidad 1', topics: [{ id: 'u-1-t-1', name: 'Tema uno' }] }]
const PROGRAMA = `Programa Ficticio E22 ${SUFIJO}`
const CURSO = `Curso Ficticio E22 ${SUFIJO}`

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let ctx: BrowserContext
let page: Page
let institutoId = 0
let cursoId = 0
let materiaId = 0
let urlDelLink = ''
let ctxAlumna: BrowserContext | undefined

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  // creada_por es FK a users(id) (hotfix #584): primero la coordinación, después el instituto con su id.
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${COORD}, ${`${COORD}@staging.invalid`}, ${COORD_NOMBRE}, 'DOCENTE', true, 'curso', NOW(), NOW())`
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${ALUMNA}, ${`${ALUMNA}@staging.invalid`}, ${ALUMNA_NOMBRE}, NULL, true, NULL, NOW(), NOW())`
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
  await ctxAlumna?.close().catch(() => {})
  const log = (que: string) => (e: unknown) => console.log(`[e22] limpieza de ${que}:`, String(e).slice(0, 160))
  // La materia de la alumna apunta al curso: se borra antes que el curso.
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ALUMNA}`.catch(log('materia de la alumna'))
  await sql`DELETE FROM cursos_institucion WHERE institucion_id = ${institutoId}`.catch(log('cursos'))
  await sql`DELETE FROM miembros_institucion WHERE user_id = ${COORD}`.catch(log('membresía'))
  await sql`DELETE FROM programas_compartidos WHERE creado_por = ${PREF}`.catch(log('programa'))
  await sql`DELETE FROM instituciones WHERE id = ${institutoId}`.catch(log('instituto'))
  await sql`DELETE FROM users WHERE id = ANY(${[ALUMNA, COORD]})`.catch(log('usuarios'))
  const restos = (await sql`SELECT (SELECT COUNT(*)::int FROM users WHERE id LIKE 'stg-e22-%') + (SELECT COUNT(*)::int FROM instituciones WHERE slug LIKE 'stg-e22-%')
                                   + (SELECT COUNT(*)::int FROM programas_compartidos WHERE creado_por LIKE 'stg-e22-%')
                                   + (SELECT COUNT(*)::int FROM teacher_programs WHERE user_id LIKE 'stg-e22-%')
                                   + (SELECT COUNT(*)::int FROM miembros_institucion WHERE user_id LIKE 'stg-e22-%') AS n`) as { n: number }[]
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
  const campo = pantalla.getByLabel('Link del curso', { exact: true })
  await expect(campo).toBeVisible()
  urlDelLink = new URL(await campo.inputValue()).pathname

  const sql = await sqlPromesa
  const filas = (await sql`SELECT id, institucion_id FROM cursos_institucion WHERE docente_id = ${COORD}`) as { id: number; institucion_id: number }[]
  expect(filas.map((f) => Number(f.institucion_id))).toEqual([institutoId])

  cursoId = Number(filas[0].id)
  await page.goto(`/teacher/institucion/seguimiento?curso=${cursoId}`)
  await expect(contenido(page).locator('[data-seguimiento-real]')).toBeVisible({ timeout: 60_000 })
})

test('la alumna se suma, lee la variante del consentimiento y la acepta', async ({ browser }) => {
  test.skip(!cursoId || !urlDelLink, 'depende del curso creado')
  test.setTimeout(180_000)
  ctxAlumna = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(ctxAlumna)
  const alumna = await ctxAlumna.newPage()
  await alumna.route(IA, (ruta) => ruta.abort('blockedbyclient'))
  await entrarConId(alumna, ALUMNA)
  await alumna.goto(urlDelLink)
  await expect(contenido(alumna).getByRole('heading', { name: C.sumarse.sumarte(CURSO, COORD_NOMBRE), level: 1 })).toBeVisible({ timeout: 60_000 })
  await esperarHidratacion(alumna)
  const respuesta = alumna.waitForResponse((r) => new URL(r.url()).pathname === `/api/i/${PREF}/cursos` && r.request().method() === 'POST', { timeout: 60_000 })
  await contenido(alumna).getByRole('button', { name: C.sumarse.boton, exact: true }).click()
  expect((await respuesta).status(), 'sumarse al curso').toBe(200)

  const sql = await sqlPromesa
  const [materia] = (await sql`SELECT id FROM teacher_programs WHERE user_id = ${ALUMNA} AND curso_id = ${cursoId}`) as { id: number }[]
  expect(materia, 'su materia quedó en el curso').toBeTruthy()
  materiaId = Number(materia.id)

  await alumna.goto(`/autodidacta/${materiaId}`)
  const tarjeta = contenido(alumna).locator('[data-compartir-con-el-docente]')
  const casilla = tarjeta.getByRole('checkbox', { name: C.consentimiento.casilla, exact: true })
  await expect(casilla).toBeVisible({ timeout: 60_000 })
  await expect(casilla).not.toBeChecked()
  await expect(tarjeta).toContainText('Tu docente además coordina el instituto: fuera de tu docente, nadie del instituto ve esto.')
  await expect(tarjeta).not.toContainText('La coordinación del instituto no ve nada')
  await esperarHidratacion(alumna)
  const guardado = alumna.waitForResponse((r) => new URL(r.url()).pathname === `/api/autodidacta/${materiaId}/curso` && r.request().method() === 'PUT', { timeout: 60_000 })
  await casilla.click()
  expect((await guardado).status(), 'guardar el consentimiento').toBe(200)
  await expect(casilla).toBeChecked()

  const [fila] = (await sql`SELECT compartir_con_profe, consentimiento_version FROM teacher_programs WHERE id = ${materiaId}`) as { compartir_con_profe: boolean; consentimiento_version: string }[]
  expect(fila).toEqual({ compartir_con_profe: true, consentimiento_version: 'curso-2026-12-v1-coord' })
})

test('la coordinación la ve en el seguimiento, con la nota de su caso', async () => {
  test.skip(!materiaId, 'depende de la alumna')
  await page.goto(`/teacher/institucion/seguimiento?curso=${cursoId}`)
  const vista = contenido(page).locator('[data-seguimiento-del-curso]')
  await expect(vista).toBeVisible({ timeout: 60_000 })
  await expect(vista.locator('[data-comparten]')).toHaveText(S.comparten(1))
  await expect(vista.getByText(S.noEsAnonimoSiCoordina, { exact: true })).toBeVisible()
  await expect(vista.locator(`[data-alumno="${materiaId}"]:visible`).getByText(ALUMNA_NOMBRE, { exact: true })).toBeVisible()
})
