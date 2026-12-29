import { createHash, randomBytes } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { BASE } from './base'
import { CURSOS_INSTITUTO, ESTA_SEMANA, INSTITUCION } from '../lib/textos'

/**
 * L46 · El instituto (docs/tandas/tanda-l46-el-instituto-2026-12-28.md), C579: el Hoy de la docente con un curso
 * abierto y ninguna materia propia, a 390 y 1280. Sin IA. Datos ficticios `eqa-l46-`, borrados al final.
 * C580: al quitar a una docente, el aviso dice a quién.
 * Exige las llaves institucionales.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l46-el-instituto.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PREFIJO = 'eqa-l46-'
const SUFIJO = Date.now().toString(36)
const UNIDADES = [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema uno' }] }]
const T = CURSOS_INSTITUTO.docente.enHoy

const sqlPromesa = sqlDeStaging()
type Sql = Awaited<typeof sqlPromesa>

async function limpiar(sql: Sql) {
  const ids = `${PREFIJO}%`
  const inst = ((await sql`SELECT id FROM instituciones WHERE slug LIKE ${ids}`) as { id: number }[]).map((x) => x.id)
  await sql`DELETE FROM teacher_programs WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM cursos_institucion WHERE institucion_id = ANY(${inst}::int[])`
  await sql`DELETE FROM miembros_institucion WHERE institucion_id = ANY(${inst}::int[])`
  await sql`DELETE FROM programas_compartidos WHERE creado_por LIKE ${ids}`
  await sql`DELETE FROM instituciones WHERE slug LIKE ${ids}`
  await sql`DELETE FROM users WHERE id LIKE ${ids}`
}

async function sembrar(sql: Sql, w: number) {
  const p = `${PREFIJO}${SUFIJO}-${w}`
  const docente = `${p}-doc`
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${docente}, ${`${docente}@example.com`}, ${`Docente Ficticia L46 ${w}`}, 'DOCENTE', true, 'curso', NOW(), NOW())`
  const [inst] = (await sql`INSERT INTO instituciones (nombre, slug, creada_por) VALUES (${`Instituto Ficticio L46 ${w} ${SUFIJO}`}, ${p}, ${docente}) RETURNING id`) as { id: number }[]
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${inst.id}, ${docente}, 'docente')`
  const [prog] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el, institucion_id)
    VALUES (${`l46${w}${SUFIJO}`.slice(0, 15)}, ${`Programa Ficticio ${w} ${SUFIJO}`}, 'Carrera Ficticia', 1, 'Superior', ${JSON.stringify(UNIDADES)}::jsonb, 'publicado', ${docente}, NOW(), ${inst.id}) RETURNING id
  `) as { id: number }[]
  const token = createHash('sha256').update(randomBytes(32)).digest('hex')
  await sql`INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre, token_hash, vence_el)
            VALUES (${inst.id}, ${docente}, ${prog.id}, ${`Curso Ficticio ${w} ${SUFIJO}`}, ${token}, NOW() + INTERVAL '60 days')`
  return docente
}

test.beforeAll(async () => limpiar(await sqlPromesa))
test.afterAll(async () => {
  const sql = await sqlPromesa
  await limpiar(sql)
  const ids = `${PREFIJO}%`
  const [q] = (await sql`SELECT (SELECT COUNT(*) FROM users WHERE id LIKE ${ids})::int + (SELECT COUNT(*) FROM instituciones WHERE slug LIKE ${ids})::int AS n`) as { n: number }[]
  expect(q.n).toBe(0)
})

for (const ancho of [390, 1280]) {
  test(`C579 · ${ancho}: sin plan ni primeros pasos, y «Esta semana» lleva al seguimiento`, async ({ browser }) => {
    test.setTimeout(300_000)
    const docente = await sembrar(await sqlPromesa, ancho)
    const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: ancho === 390 ? 844 : 800 }, locale: 'es-AR' })
    await sinPrimeraVez(ctx)
    const page = await ctx.newPage()
    page.setDefaultTimeout(60_000)
    await entrarConId(page, docente)
    await page.goto('/teacher', { timeout: 120_000 })
    await esperarHidratacion(page)

    const hoy = contenido(page)
    await expect(hoy.getByText(T.avanceEnSeguimiento)).toBeVisible()
    await expect(hoy.getByRole('heading', { name: ESTA_SEMANA.titulo })).toBeVisible()
    await expect(hoy.getByText(/plan gratis/)).toHaveCount(0)
    await expect(hoy.getByText(/primeros pasos/i)).toHaveCount(0)

    await hoy.getByRole('link', { name: T.verSeguimiento, exact: true }).click()
    await expect(page).toHaveURL(/\/teacher\/institucion\/seguimiento/, { timeout: 120_000 })
    await expect(contenido(page).getByRole('heading', { level: 1 })).toBeVisible()
    await ctx.close()
  })
}

test('C580 · quitar a una docente: el aviso dice a quién, a 390', async ({ browser }) => {
  test.setTimeout(300_000)
  const sql = await sqlPromesa
  const p = `${PREFIJO}${SUFIJO}-q`
  const [coordinacion, docente] = [`${p}-coo`, `${p}-doc`]
  const nombre = 'Docente Ficticia Quitada'
  for (const [id, quien] of [[coordinacion, 'Coordinación Ficticia L46'], [docente, nombre]]) {
    await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
              VALUES (${id}, ${`${id}@example.com`}, ${quien}, 'DOCENTE', true, 'curso', NOW(), NOW())`
  }
  const [inst] = (await sql`INSERT INTO instituciones (nombre, slug, creada_por) VALUES (${`Instituto Ficticio L46 q ${SUFIJO}`}, ${p}, ${coordinacion}) RETURNING id`) as { id: number }[]
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${inst.id}, ${coordinacion}, 'coordinacion'), (${inst.id}, ${docente}, 'docente')`

  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR' })
  await sinPrimeraVez(ctx)
  const page = await ctx.newPage()
  page.setDefaultTimeout(60_000)
  await entrarConId(page, coordinacion)
  await page.goto('/teacher/institucion', { timeout: 120_000 })
  await esperarHidratacion(page)

  const seccion = contenido(page).locator('[data-docentes-de-la-institucion]')
  await seccion.getByRole('button', { name: INSTITUCION.gestion.docentes.quitarA(nombre) }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: INSTITUCION.gestion.confirmar.confirmar, exact: true }).click()
  await expect(seccion.getByText(INSTITUCION.gestion.confirmar.listo(nombre))).toBeVisible()
  await expect(seccion.getByRole('button', { name: INSTITUCION.gestion.docentes.quitarA(nombre) })).toHaveCount(0)
  await ctx.close()
})
