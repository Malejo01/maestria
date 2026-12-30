import { createHash, randomBytes } from 'node:crypto'
import { expect, test, type BrowserContext, type Browser, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { BASE } from './base'
import { INSTITUTOS_LANDING } from '../lib/textos'

/**
 * L68-5 · El ensayo del fin del piloto en el navegador, a 390 px y sin IA: docente, coordinación, alumna, invitado y visitante.
 * El reloj no se toca: el fin del piloto se mueve con la variable del servidor. Se corre DOS veces, y el servidor de :3100 se
 * levanta cada vez con las mismas llaves institucionales (MAESTRIA_INSTITUCIONES=1, MAESTRIA_INSTITUCIONES_CURSOS=1,
 * MAESTRIA_PORTAL_INSTITUCION=1) y SIN MAESTRIA_BASICO_TOPE. `L68_PILOTO_HASTA` repite la fecha que recibió el servidor.
 *
 *   1. Piloto terminado: servidor con MAESTRIA_PILOTO_GRATIS_HASTA=2026-12-01
 *      L68_PILOTO_HASTA=2026-12-01 E2E_BASE=http://localhost:3100 npx playwright test e2e/l68-fin-del-piloto.spec.ts --workers=1 --retries=0
 *   2. En la ventana del aviso: una fecha entre hoy y hoy + 15 días (por ejemplo, con hoy 2026-12-30, 2027-01-10)
 *      L68_PILOTO_HASTA=2027-01-10 E2E_BASE=http://localhost:3100 npx playwright test e2e/l68-fin-del-piloto.spec.ts --workers=1 --retries=0
 *
 * Datos ficticios `eqa-l68-`, sembrados por SQL y borrados al final.
 */
const HASTA = process.env.L68_PILOTO_HASTA ?? ''
const HOY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date())
const TERMINADO = HASTA < HOY

test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.skip(!/^\d{4}-\d{2}-\d{2}$/.test(HASTA), 'Falta L68_PILOTO_HASTA (la misma fecha que MAESTRIA_PILOTO_GRATIS_HASTA en el servidor).')
test.describe.configure({ mode: 'serial' })

const PREFIJO = 'eqa-l68-'
const SUFIJO = Date.now().toString(36)
const P = `${PREFIJO}${SUFIJO}`
const DOCENTE = `${P}-doc`
const COORDINACION = `${P}-coo`
const ALUMNA = `${P}-alu`
const PROGRAMA = `l68${SUFIJO}`.slice(0, 15)
const INSTITUTO = `Instituto Ficticio L68 ${SUFIJO}`
const MATERIA = `Materia Ficticia L68 ${SUFIJO}`
const UNIDADES = [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema uno' }] }]
const IA = /\/api\/(generate-quiz|explain-error|curriculum\/parse-program|quiz\/grade|quiz\/pista|teacher\/programs\/extract)/

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>
let sql: Sql
let cursoId = 0
let materiaId = 0
const contextos: BrowserContext[] = []

async function limpiar() {
  const ids = `${PREFIJO}%`
  const inst = ((await sql`SELECT id FROM instituciones WHERE slug LIKE ${ids}`) as { id: number }[]).map((x) => Number(x.id))
  const prog = ((await sql`SELECT id FROM programas_compartidos WHERE creado_por LIKE ${ids}`) as { id: number }[]).map((x) => Number(x.id))
  // También las materias que creó el invitado del portal (su id no lleva el prefijo).
  await sql`DELETE FROM teacher_programs WHERE user_id LIKE ${ids} OR programa_compartido_id = ANY(${prog}::int[])`
  await sql`DELETE FROM cursos_institucion WHERE institucion_id = ANY(${inst}::int[])`
  await sql`DELETE FROM miembros_institucion WHERE institucion_id = ANY(${inst}::int[])`
  await sql`DELETE FROM programas_compartidos WHERE id = ANY(${prog}::int[])`
  await sql`DELETE FROM instituciones WHERE slug LIKE ${ids}`
  await sql`DELETE FROM users WHERE id LIKE ${ids}`
}

async function persona(id: string, nombre: string, rol: 'DOCENTE' | 'ALUMNO') {
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${id}, ${`stg-${id}@staging.invalid`}, ${nombre}, ${rol}, true, ${rol === 'DOCENTE' ? 'curso' : null}, NOW(), NOW())`
}

test.beforeAll(async () => {
  sql = await sqlDeStaging()
  await limpiar()
  await persona(DOCENTE, 'Docente Ficticia L68', 'DOCENTE')
  await persona(COORDINACION, 'Coordinación Ficticia L68', 'DOCENTE')
  await persona(ALUMNA, 'Alumna Ficticia L68', 'ALUMNO')
  const [inst] = (await sql`INSERT INTO instituciones (nombre, slug, creada_por, portal_activo) VALUES (${INSTITUTO}, ${P}, ${DOCENTE}, TRUE) RETURNING id`) as { id: number }[]
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${inst.id}, ${DOCENTE}, 'docente'), (${inst.id}, ${COORDINACION}, 'coordinacion')`
  const [prog] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el, institucion_id)
    VALUES (${PROGRAMA}, ${MATERIA}, 'Carrera Ficticia', 1, 'Superior', ${JSON.stringify(UNIDADES)}::jsonb, 'publicado', ${DOCENTE}, NOW(), ${inst.id}) RETURNING id
  `) as { id: number }[]
  // Un curso con el link ya vencido, como los armados en enero cuando llega el 16/3.
  const token = createHash('sha256').update(randomBytes(32)).digest('hex')
  const [curso] = (await sql`INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre, token_hash, vence_el)
    VALUES (${inst.id}, ${DOCENTE}, ${prog.id}, ${`Curso Ficticio L68 ${SUFIJO}`}, ${token}, NOW() - INTERVAL '1 day') RETURNING id`) as { id: number }[]
  cursoId = Number(curso.id)
  // La materia de la alumna, con las 2 prácticas gratis de siempre ya gastadas (como quien practicó durante el piloto).
  const [materia] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal, programa_compartido_id)
    VALUES (${ALUMNA}, ${MATERIA}, 'book-open', 'teal', '{}'::jsonb, ${JSON.stringify(UNIDADES)}::jsonb, 'Superior', 'manual', 'active', TRUE, ${prog.id}) RETURNING id
  `) as { id: number }[]
  materiaId = Number(materia.id)
  await sql`INSERT INTO autodidacta_usos (user_id, program_id, tipo) VALUES (${ALUMNA}, ${materiaId}, 'practica'), (${ALUMNA}, ${materiaId}, 'practica')`
})

test.afterEach(async () => {
  for (const ctx of contextos.splice(0)) await ctx.close()
})
test.afterAll(async () => {
  if (!sql) return
  await limpiar()
  const ids = `${PREFIJO}%`
  const [q] = (await sql`SELECT (SELECT COUNT(*) FROM users WHERE id LIKE ${ids})::int + (SELECT COUNT(*) FROM instituciones WHERE slug LIKE ${ids})::int AS n`) as { n: number }[]
  expect(q.n).toBe(0)
})

async function abrir(browser: Browser, userId?: string): Promise<Page> {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', reducedMotion: 'reduce' })
  contextos.push(ctx)
  await ctx.route(IA, (r) => r.abort())
  await sinPrimeraVez(ctx)
  const page = await ctx.newPage()
  page.setDefaultTimeout(60_000)
  if (userId) await entrarConId(page, userId)
  return page
}

async function ir(page: Page, ruta: string) {
  await page.goto(ruta, { timeout: 120_000 })
  await esperarHidratacion(page)
}

test('docente · «Hoy» y sus cursos', async ({ browser }) => {
  test.setTimeout(300_000)
  const page = await abrir(browser, DOCENTE)
  await ir(page, '/teacher')
  const aviso = contenido(page).locator('[data-aviso-del-piloto]')
  if (TERMINADO) await expect(aviso).toHaveCount(0)
  else {
    await expect(aviso).toBeVisible()
    await expect(aviso.getByRole('link', { name: 'Ver planes' })).toHaveAttribute('href', '/precios')
  }
  // Con el link vencido hay salida: armar uno nuevo.
  await ir(page, '/teacher/institucion/cursos')
  await expect(contenido(page).locator(`[data-curso="${cursoId}"] [data-nuevo-link]`)).toBeEnabled()
})

test('coordinación · su pantalla abre igual', async ({ browser }) => {
  test.setTimeout(300_000)
  const page = await abrir(browser, COORDINACION)
  await ir(page, '/teacher/institucion')
  await expect(contenido(page).getByRole('heading', { level: 1, name: new RegExp(INSTITUTO) })).toBeVisible()
})

test('alumna · la materia del instituto', async ({ browser }) => {
  test.setTimeout(300_000)
  const page = await abrir(browser, ALUMNA)
  await ir(page, `/autodidacta/${materiaId}`)
  await expect(contenido(page).getByRole('heading', { level: 1, name: MATERIA })).toBeVisible()
  if (TERMINADO) {
    // Sin callejón sin salida: el pase de la materia o el canje de un código.
    await expect(contenido(page).locator('a[href*="plan=pase_alumno"]').first()).toBeVisible()
  } else {
    await expect(contenido(page).locator('[data-pase]')).toHaveCount(0)
  }
})

test('invitado del portal · practica igual antes y después', async ({ browser }) => {
  test.setTimeout(300_000)
  const page = await abrir(browser)
  const respuesta = await page.request.post(`/api/i/${P}/materias`, { data: { programa: PROGRAMA } })
  expect(respuesta.status(), '404: falta MAESTRIA_PORTAL_INSTITUCION=1 en el servidor').toBe(200)
  const { id } = (await respuesta.json()) as { id: number }
  await ir(page, `/autodidacta/${id}`)
  await expect(contenido(page).getByRole('heading', { level: 1, name: MATERIA })).toBeVisible()
  await expect(contenido(page).locator('[data-pase]')).toHaveCount(0)
})

test('visitante · /institutos', async ({ browser }) => {
  test.setTimeout(300_000)
  const page = await abrir(browser)
  await ir(page, '/institutos')
  const [, mes, dia] = HASTA.split('-').map(Number)
  const linea = page.getByRole('main').getByText(INSTITUTOS_LANDING.piloto(`${dia}/${mes}`), { exact: true })
  if (TERMINADO) await expect(linea).toHaveCount(0)
  else await expect(linea).toBeVisible()
})
