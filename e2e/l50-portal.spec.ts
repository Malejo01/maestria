import { expect, test, type Browser, type BrowserContext } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { BASE } from './base'
import { tarjeta } from './portal-ayudas'
import { PORTAL } from '../lib/textos'

/**
 * L50 · El portal del instituto (docs/tandas/tanda-l50-el-portal-2026-12-29.md): C604, C606, C607 y C610, a 390.
 * Dos institutos ficticios propios (uno con una materia y otro vacío), sin IA. Datos `eqa-l50-`, borrados al final.
 * Exige MAESTRIA_PORTAL_INSTITUCION=1 en el servidor.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l50-portal.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PREFIJO = 'eqa-l50-'
const SUFIJO = Date.now().toString(36)
const SLUG = `${PREFIJO}${SUFIJO}`
const SLUG_VACIO = `${PREFIJO}${SUFIJO}-v`
const MATERIA = `Materia Ficticia ${SUFIJO}`
const INVITADA = `${PREFIJO}Ana-${SUFIJO}`
const DOCENTE = `${PREFIJO}${SUFIJO}-doc`
const UNIDADES = [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema uno' }] }]

const sqlPromesa = sqlDeStaging()
type Sql = Awaited<typeof sqlPromesa>
const contextos: BrowserContext[] = []

/** Solo lo de este spec: las cuentas `eqa-l50-`, las invitadas con ese nombre y los institutos con ese slug. */
async function limpiar(sql: Sql) {
  const patron = `${PREFIJO}%`
  const ids = ((await sql`SELECT id FROM users WHERE id LIKE ${patron} OR (is_guest = TRUE AND name LIKE ${patron})`) as { id: string }[]).map((f) => f.id)
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ANY(${ids}::text[])`
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ANY(${ids}::text[])`
  await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${ids}::text[])`
  const inst = ((await sql`SELECT id FROM instituciones WHERE slug LIKE ${patron}`) as { id: number }[]).map((f) => f.id)
  await sql`DELETE FROM programas_compartidos WHERE institucion_id = ANY(${inst}::int[])`
  await sql`DELETE FROM instituciones WHERE id = ANY(${inst}::int[])`
  await sql`DELETE FROM users WHERE id = ANY(${ids}::text[])`
}

test.beforeAll(async () => {
  const sql = await sqlPromesa
  await limpiar(sql)
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${DOCENTE}, ${`stg-${DOCENTE}@staging.invalid`}, 'Docente Ficticia L50', 'DOCENTE', true, 'curso', NOW(), NOW())`
  const instituto = async (slug: string, nombre: string) =>
    Number(((await sql`INSERT INTO instituciones (nombre, slug, creada_por, portal_activo) VALUES (${nombre}, ${slug}, ${DOCENTE}, TRUE) RETURNING id`) as { id: number }[])[0].id)
  const conMateria = await instituto(SLUG, `Instituto Ficticio L50 ${SUFIJO}`)
  await instituto(SLUG_VACIO, `Instituto Ficticio Vacío L50 ${SUFIJO}`)
  await sql`INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el, institucion_id)
            VALUES (${`l50${SUFIJO}`.slice(0, 15)}, ${MATERIA}, 'Carrera Ficticia', 1, 'Superior', ${JSON.stringify(UNIDADES)}::jsonb, 'publicado', ${DOCENTE}, NOW(), ${conMateria})`
})

test.afterAll(async () => {
  for (const c of contextos) await c.close().catch(() => {})
  const sql = await sqlPromesa
  const patron = `${PREFIJO}%`
  // Contado antes de borrar (`ai_usage_log` se va en cascada).
  const [uso] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log l JOIN users u ON u.id = l.user_id WHERE u.id LIKE ${patron} OR u.name LIKE ${patron}`) as { n: number }[]
  await limpiar(sql)
  const [quedan] = (await sql`SELECT (SELECT COUNT(*) FROM users WHERE id LIKE ${patron} OR name LIKE ${patron})::int
                                   + (SELECT COUNT(*) FROM instituciones WHERE slug LIKE ${patron})::int AS n`) as { n: number }[]
  expect(uso.n, 'IA en 0').toBe(0)
  expect(quedan.n).toBe(0)
})

async function pagina(browser: Browser) {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', reducedMotion: 'reduce' })
  contextos.push(ctx)
  await sinPrimeraVez(ctx)
  // Ninguna ruta con un modelo detrás llega al servidor.
  for (const patron of ['**/api/generate-quiz', '**/api/curriculum/**', '**/api/autodidacta/*/trabajo-practico', '**/api/quiz/**']) {
    await ctx.route(patron, (ruta) => ruta.abort())
  }
  const page = await ctx.newPage()
  page.setDefaultTimeout(60_000)
  return page
}

const materiasDe = async (usuario: string) => {
  const sql = await sqlPromesa
  const [f] = (await sql`SELECT COUNT(*)::int AS n FROM teacher_programs t JOIN users u ON u.id = t.user_id WHERE (u.id = ${usuario} OR u.name = ${usuario}) AND t.status = 'active'`) as { n: number }[]
  return f.n
}

test('C604 · «Empezar de nuevo» con una materia empezada pide confirmar, y «Seguir como» no borra nada', async ({ browser }) => {
  test.setTimeout(300_000)
  const page = await pagina(browser)
  await page.goto(`/i/${SLUG}`, { timeout: 120_000 })
  await esperarHidratacion(page)
  await tarjeta(page, MATERIA).click()
  const entrada = page.getByRole('dialog')
  await entrada.getByLabel(PORTAL.entrar.campo, { exact: true }).fill(INVITADA)
  await entrada.getByRole('button', { name: PORTAL.entrar.boton(MATERIA), exact: true }).click()
  await page.waitForURL(/\/autodidacta\/\d+$/, { timeout: 120_000 })
  expect(await materiasDe(INVITADA)).toBe(1)

  await page.goto(`/i/${SLUG}`, { timeout: 120_000 })
  await esperarHidratacion(page)
  const noSoy = contenido(page).getByRole('button', { name: PORTAL.portada.noSoy })
  await noSoy.click()
  const dialogo = page.getByRole('alertdialog')
  await expect(dialogo.getByRole('heading', { name: PORTAL.portada.empezarDeNuevo.titulo(INVITADA) })).toBeVisible()
  await expect(dialogo.getByText(PORTAL.portada.empezarDeNuevo.detalle(INVITADA))).toBeVisible()
  const seguir = dialogo.getByRole('button', { name: PORTAL.portada.empezarDeNuevo.seguir(INVITADA), exact: true })
  await seguir.click()
  await expect(dialogo).toHaveCount(0)
  await expect(noSoy).toBeFocused()

  // Ni la sesión ni lo practicado: al recargar sigue siendo ella, con su materia.
  await page.reload()
  await esperarHidratacion(page)
  await expect(contenido(page).getByText(PORTAL.portada.hola(INVITADA))).toBeVisible()
  await expect(contenido(page).getByRole('heading', { name: PORTAL.portada.seguiCon })).toBeVisible()
  expect(await materiasDe(INVITADA)).toBe(1)
})

test('C606 · una docente ve «Así lo ven tus alumnos.» y no se le crea ninguna materia', async ({ browser }) => {
  test.setTimeout(300_000)
  const page = await pagina(browser)
  await entrarConId(page, DOCENTE)
  await page.goto(`/i/${SLUG}`, { timeout: 120_000 })
  await esperarHidratacion(page)
  const main = contenido(page)
  await expect(main.getByText(PORTAL.portada.asiLoVen)).toBeVisible()
  await expect(main.getByRole('link', { name: PORTAL.portada.volverAMiPanel, exact: true })).toHaveAttribute('href', '/teacher')
  await expect(main.getByText(MATERIA, { exact: true })).toBeVisible()
  // La materia se ve, pero no es un botón: no hay cómo crearla.
  await expect(tarjeta(page, MATERIA)).toHaveCount(0)
  expect(await materiasDe(DOCENTE)).toBe(0)
})

test('C607 · el portal sin materias ofrece «Pedí tu materia»', async ({ browser }) => {
  test.setTimeout(300_000)
  const page = await pagina(browser)
  await page.goto(`/i/${SLUG_VACIO}`, { timeout: 120_000 })
  await esperarHidratacion(page)
  const main = contenido(page)
  await expect(main.getByText(PORTAL.portada.vacio)).toBeVisible()
  await expect(main.getByText(PORTAL.portada.sinCuenta)).toHaveCount(0)
  await main.getByRole('link', { name: PORTAL.pasos.pedirAnioVacio, exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/i/${SLUG_VACIO}/pedir$`), { timeout: 120_000 })
})

test('C610 · /i/<Slug-Con-Mayúsculas> redirige a las minúsculas', async ({ browser }) => {
  test.setTimeout(300_000)
  const page = await pagina(browser)
  const conMayusculas = SLUG.replace(/(^|-)([a-z])/g, (_, guion: string, letra: string) => `${guion}${letra.toUpperCase()}`)
  expect(conMayusculas).not.toBe(SLUG)
  await page.goto(`/i/${conMayusculas}`, { timeout: 120_000 })
  await expect(page).toHaveURL(new RegExp(`/i/${SLUG}$`))
  await expect(contenido(page).getByRole('heading', { level: 1, name: `Instituto Ficticio L50 ${SUFIJO}` })).toBeVisible()
})
