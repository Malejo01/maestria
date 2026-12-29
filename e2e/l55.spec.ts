import { randomBytes } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { BASE } from './base'
import { hashDelToken } from '../lib/instituciones'
import { CURSOS_INSTITUTO } from '../lib/textos'

/**
 * L55 en el navegador, a 390. Sin IA: todo sembrado por SQL y las rutas de IA cortadas. Datos ficticios `eqa-l55-`, borrados al
 * final (solo los de esta corrida). Exige las llaves institucionales de cursos.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l55.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const SUFIJO = Date.now().toString(36)
const PREFIJO = `eqa-l55-${SUFIJO}`
const IA = /\/api\/(generate-quiz|explain-error|curriculum\/parse-program|autodidacta\/[^/]+\/trabajo-practico|quiz\/grade|quiz\/pista|teacher\/programs\/extract)/
const UNIDADES = [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema uno' }] }]

const sqlPromesa = sqlDeStaging()
type Sql = Awaited<typeof sqlPromesa>

async function limpiar(sql: Sql) {
  const ids = `${PREFIJO}%`
  const inst = ((await sql`SELECT id FROM instituciones WHERE slug LIKE ${ids}`) as { id: number }[]).map((x) => Number(x.id))
  await sql`UPDATE teacher_programs SET curso_id = NULL, compartir_con_profe = FALSE WHERE user_id LIKE ${ids} AND curso_id IS NOT NULL`
  await sql`DELETE FROM cursos_institucion WHERE institucion_id = ANY(${inst}::int[])`
  await sql`DELETE FROM teacher_programs WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM miembros_institucion WHERE institucion_id = ANY(${inst}::int[])`
  await sql`DELETE FROM programas_compartidos WHERE creado_por LIKE ${ids}`
  await sql`DELETE FROM instituciones WHERE slug LIKE ${ids}`
  await sql`DELETE FROM users WHERE id LIKE ${ids}`
}

async function persona(sql: Sql, id: string, nombre: string, rol: 'DOCENTE' | null) {
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${id}, ${`stg-${id}@staging.invalid`}, ${nombre}, ${rol}, ${rol !== null}, ${rol ? 'curso' : null}, NOW(), NOW())`
}

/** Un instituto con un curso y su link abierto. Devuelve lo que hace falta para sumarse. */
async function cursoConLink(sql: Sql, caso: string) {
  const base = `${PREFIJO}-${caso}`
  const docente = `${base}-doc`
  await persona(sql, docente, 'Docente Ficticia L55', 'DOCENTE')
  const [inst] = (await sql`INSERT INTO instituciones (nombre, slug, creada_por) VALUES (${`Instituto Ficticio L55 ${caso} ${SUFIJO}`}, ${base}, ${docente}) RETURNING id`) as { id: number }[]
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${inst.id}, ${docente}, 'docente')`
  const [prog] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el, institucion_id)
    VALUES (${`l55${caso}${SUFIJO}`.slice(0, 15)}, ${`Programa Ficticio L55 ${caso} ${SUFIJO}`}, 'Carrera Ficticia', 1, 'Superior', ${JSON.stringify(UNIDADES)}::jsonb, 'publicado', ${docente}, NOW(), ${inst.id}) RETURNING id
  `) as { id: number }[]
  const token = randomBytes(32).toString('base64url')
  const nombre = `Curso Ficticio L55 ${caso} ${SUFIJO}`
  const [c] = (await sql`INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre, token_hash, vence_el)
    VALUES (${inst.id}, ${docente}, ${prog.id}, ${nombre}, ${hashDelToken(token)}, NOW() + INTERVAL '60 days') RETURNING id`) as { id: number }[]
  return { slug: base, token, nombre, id: Number(c.id), programaId: Number(prog.id) }
}

test.beforeAll(async () => limpiar(await sqlPromesa))
test.afterAll(async () => {
  const sql = await sqlPromesa
  await limpiar(sql)
  const [q] = (await sql`SELECT COUNT(*)::int AS n FROM users WHERE id LIKE ${`${PREFIJO}%`}`) as { n: number }[]
  expect(q.n).toBe(0)
})

test('C668 · 390: la cuenta nueva sin rol toca «Sumarme» y cae en la materia como alumna, sin la bienvenida', async ({ browser }) => {
  test.setTimeout(300_000)
  const sql = await sqlPromesa
  const curso = await cursoConLink(sql, 'n')
  const cuenta = `${PREFIJO}-nueva`
  await persona(sql, cuenta, 'Cuenta Ficticia Nueva', null)

  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  try {
    await ctx.route(IA, (r) => r.abort())
    await sinPrimeraVez(ctx)
    const page = await ctx.newPage()
    page.setDefaultTimeout(60_000)
    await entrarConId(page, cuenta)
    await page.goto(`/i/${curso.slug}/c/${curso.token}`, { timeout: 120_000 })
    await esperarHidratacion(page)
    await page.getByRole('button', { name: CURSOS_INSTITUTO.sumarse.boton, exact: true }).click()

    await expect(page).toHaveURL(/\/autodidacta\/\d+$/, { timeout: 120_000 })
    await expect(contenido(page).getByText(CURSOS_INSTITUTO.consentimiento.recienSumada.titulo(curso.nombre))).toBeVisible({ timeout: 120_000 })
    await expect(page.getByText('¿Cómo entrás?')).toHaveCount(0)
    const [u] = (await sql`SELECT role, is_onboarded FROM users WHERE id = ${cuenta}`) as { role: string | null; is_onboarded: boolean }[]
    expect(u).toEqual({ role: 'ALUMNO', is_onboarded: true })

    // La sesión quedó al día: al recargar sigue en la materia.
    await page.reload({ timeout: 120_000 })
    await expect(contenido(page).getByText(CURSOS_INSTITUTO.consentimiento.recienSumada.titulo(curso.nombre))).toBeVisible({ timeout: 120_000 })
    await expect(page.getByText('¿Cómo entrás?')).toHaveCount(0)
  } finally {
    await ctx.close()
  }
})

test('C668 · 390: quien quedó sumada y sin rol sale de ahí al volver a abrir el link', async ({ browser }) => {
  test.setTimeout(300_000)
  const sql = await sqlPromesa
  const curso = await cursoConLink(sql, 'y')
  const cuenta = `${PREFIJO}-trabada`
  await persona(sql, cuenta, 'Cuenta Ficticia Trabada', null)
  const [materia] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal, programa_compartido_id, curso_id, created_at, updated_at)
    VALUES (${cuenta}, ${`Materia Ficticia L55 ${SUFIJO}`}, 'book-open', 'teal', '{}'::jsonb, ${JSON.stringify(UNIDADES)}::jsonb, 'Superior', 'upload', 'active', TRUE, ${curso.programaId}, ${curso.id}, NOW(), NOW())
    RETURNING id`) as { id: number }[]

  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  try {
    await ctx.route(IA, (r) => r.abort())
    await sinPrimeraVez(ctx)
    const page = await ctx.newPage()
    page.setDefaultTimeout(60_000)
    await entrarConId(page, cuenta)
    await page.goto(`/i/${curso.slug}/c/${curso.token}`, { timeout: 120_000 })
    await esperarHidratacion(page)
    await page.getByRole('link', { name: CURSOS_INSTITUTO.sumarse.irAMiMateria, exact: true }).click()

    await expect(page).toHaveURL(new RegExp(`/autodidacta/${materia.id}$`), { timeout: 120_000 })
    await expect(contenido(page).getByText(CURSOS_INSTITUTO.consentimiento.recienSumada.titulo(curso.nombre))).toBeVisible({ timeout: 120_000 })
    await expect(page.getByText('¿Cómo entrás?')).toHaveCount(0)
    const [u] = (await sql`SELECT role, is_onboarded FROM users WHERE id = ${cuenta}`) as { role: string | null; is_onboarded: boolean }[]
    expect(u).toEqual({ role: 'ALUMNO', is_onboarded: true })
  } finally {
    await ctx.close()
  }
})

test('C668 · 390: quien quedó sumada y sin rol y entra directo a la materia no ve la bienvenida', async ({ browser }) => {
  test.setTimeout(300_000)
  const sql = await sqlPromesa
  const curso = await cursoConLink(sql, 'd')
  const cuenta = `${PREFIJO}-directa`
  await persona(sql, cuenta, 'Cuenta Ficticia Directa', null)
  const [materia] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal, programa_compartido_id, curso_id, created_at, updated_at)
    VALUES (${cuenta}, ${`Materia Ficticia L55 directa ${SUFIJO}`}, 'book-open', 'teal', '{}'::jsonb, ${JSON.stringify(UNIDADES)}::jsonb, 'Superior', 'upload', 'active', TRUE, ${curso.programaId}, ${curso.id}, NOW(), NOW())
    RETURNING id`) as { id: number }[]

  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  try {
    await ctx.route(IA, (r) => r.abort())
    await sinPrimeraVez(ctx)
    const page = await ctx.newPage()
    page.setDefaultTimeout(60_000)
    await entrarConId(page, cuenta)
    await page.goto(`/autodidacta/${materia.id}`, { timeout: 120_000 })

    await expect(contenido(page).getByText(CURSOS_INSTITUTO.consentimiento.recienSumada.titulo(curso.nombre))).toBeVisible({ timeout: 120_000 })
    await expect(page.getByText('¿Cómo entrás?')).toHaveCount(0)
    const [u] = (await sql`SELECT role, is_onboarded FROM users WHERE id = ${cuenta}`) as { role: string | null; is_onboarded: boolean }[]
    expect(u).toEqual({ role: 'ALUMNO', is_onboarded: true })
  } finally {
    await ctx.close()
  }
})
