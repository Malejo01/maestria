import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { ADMIN_EL_PILOTO as T } from '../lib/textos'
import { BASE } from './base'

/**
 * CY2 · El admin mira el piloto (docs/tandas/tanda-cy-2026-12-21.md, «CY2»). Sin IA.
 *
 *   1. /admin/ai-usage: la tarjeta «Invitados (24 h)».
 *   2. /admin/instituciones/<id>: tres docentes miembro.
 *      A: un curso abierto con link vigente, 3 alumnas sumadas y 1 que comparte con el consentimiento vigente.
 *      B: sin cursos.
 *      C: un curso abierto sin link (token_hash NULL): línea «sin-link».
 *      Más: una alumna sumada con consentimiento de OTRA versión no cuenta como «comparte».
 *   3. A 390 y 1366: sin desborde y axe sin serious ni critical. IA en 0.
 *
 * Exige :3100 con MAESTRIA_INSTITUCIONES=1, MAESTRIA_INSTITUCIONES_CURSOS=1 y ADMIN_EMAILS=stg-admin-qa@staging.invalid.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cy2-el-admin-mira.spec.ts --workers=1
 */
const ADMIN_ID = 'stg-admin-qa'
const SUFIJO = Date.now().toString(36)
const PREF = `stg-cy2-${SUFIJO}`
const SLUG = `stg-cy2-${SUFIJO}`
const CONSENTIMIENTO = 'curso-2026-12-v1'
const UNIDADES = [{ id: 'u-1', name: 'Unidad 1', topics: [{ id: 'u-1-t-1', name: 'Tema uno' }] }]
const GRAVES = new Set(['serious', 'critical'])
const DOC_A = `Docente Ficticia CY2 A ${SUFIJO}`
const DOC_B = `Docente Ficticia CY2 B ${SUFIJO}`
const DOC_C = `Docente Ficticia CY2 C ${SUFIJO}`

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let ctx: BrowserContext
let admin: Page
let institutoId = 0
const aIA: string[] = []

function vigilarIA(p: Page) {
  p.on('request', (r) => {
    if (/\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/.test(new URL(r.url()).pathname)) aIA.push(r.url())
  })
}

async function sinDesborde(p: Page, donde: string) {
  const { ancho, visible } = await p.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect(ancho, `${donde}: scrollWidth ${ancho} > clientWidth ${visible}`).toBeLessThanOrEqual(visible)
}

async function sinGraves(p: Page, donde: string) {
  const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  expect(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), `${donde}: axe`).toEqual([])
}

const item = (nombre: string) => contenido(admin).locator('[data-docentes-lista] > li', { hasText: nombre })

async function abrirFicha() {
  await admin.goto(`/admin/instituciones/${institutoId}`)
  await expect(contenido(admin).locator('[data-docentes-del-instituto]')).toBeVisible({ timeout: 60_000 })
  await expect(item(DOC_A)).toBeVisible({ timeout: 60_000 })
}

async function sembrarAlumna(sql: Awaited<typeof sqlPromesa>, n: number, cursoId: number, comparte: boolean, version: string | null) {
  const id = `${PREF}-a${n}`
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${`Alumna Ficticia CY2 ${n}`}, 'ALUMNO', true, NOW(), NOW())`
  await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal,
                                  curso_id, compartir_con_profe, compartido_en, consentimiento_version, created_at, updated_at)
    VALUES (${id}, 'Materia Ficticia CY2', 'book-open', 'teal', ${JSON.stringify({ level: 'Superior' })}::jsonb, ${JSON.stringify(UNIDADES)}::jsonb, 'Superior', 'upload', 'active', TRUE,
            ${cursoId}, ${comparte}, ${comparte ? new Date().toISOString() : null}, ${version}, NOW(), NOW())
  `
}

async function sembrarDocente(sql: Awaited<typeof sqlPromesa>, letra: string, nombre: string) {
  const id = `${PREF}-doc${letra}`
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, 'DOCENTE', true, 'curso', NOW(), NOW())`
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${institutoId}, ${id}, 'docente')`
  return id
}

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  const [inst] = (await sql`INSERT INTO instituciones (nombre, slug, creada_por) VALUES (${`Instituto Prueba CY2 ${SUFIJO}`}, ${SLUG}, ${ADMIN_ID}) RETURNING id`) as { id: number }[]
  institutoId = Number(inst.id)
  const [prog] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el, institucion_id)
    VALUES (${`cy2${SUFIJO}`.slice(0, 15)}, ${`Programa Ficticio CY2 ${SUFIJO}`}, 'Carrera Ficticia', 1, 'Superior', ${JSON.stringify(UNIDADES)}::jsonb, 'publicado', ${PREF}, NOW(), ${institutoId})
    RETURNING id
  `) as { id: number }[]
  const docA = await sembrarDocente(sql, 'A', DOC_A)
  await sembrarDocente(sql, 'B', DOC_B)
  const docC = await sembrarDocente(sql, 'C', DOC_C)
  const [cA] = (await sql`
    INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre, token_hash, vence_el)
    VALUES (${institutoId}, ${docA}, ${prog.id}, ${`Curso Ficticio CY2 A ${SUFIJO}`}, ${`stg-cy2-hash-${SUFIJO}-a`}, NOW() + INTERVAL '5 days') RETURNING id
  `) as { id: number }[]
  await sql`
    INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre, token_hash, vence_el)
    VALUES (${institutoId}, ${docC}, ${prog.id}, ${`Curso Ficticio CY2 C ${SUFIJO}`}, NULL, NULL)
  `
  await sembrarAlumna(sql, 1, Number(cA.id), true, CONSENTIMIENTO)
  await sembrarAlumna(sql, 2, Number(cA.id), false, null)
  await sembrarAlumna(sql, 3, Number(cA.id), true, 'curso-version-vieja')
  ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 1366, height: 900 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(ctx)
  admin = await ctx.newPage()
  vigilarIA(admin)
  await entrarConId(admin, ADMIN_ID)
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await ctx?.close().catch(() => {})
  const log = (que: string) => (e: unknown) => console.log(`[cy2] limpieza de ${que}:`, String(e).slice(0, 160))
  const patron = `${PREF}-%`
  // teacher_programs.curso_id es ON DELETE RESTRICT: primero las materias.
  await sql`DELETE FROM teacher_programs WHERE user_id LIKE ${patron}`.catch(log('materias'))
  await sql`DELETE FROM cursos_institucion WHERE institucion_id = ${institutoId}`.catch(log('cursos'))
  await sql`DELETE FROM miembros_institucion WHERE user_id LIKE ${patron}`.catch(log('miembros'))
  await sql`DELETE FROM programas_compartidos WHERE creado_por = ${PREF}`.catch(log('programas'))
  await sql`DELETE FROM instituciones WHERE id = ${institutoId} OR slug LIKE 'stg-cy2-%'`.catch(log('instituto'))
  await sql`DELETE FROM users WHERE id LIKE ${patron}`.catch(log('usuarios'))
  const restos = (await sql`SELECT (SELECT COUNT(*)::int FROM users WHERE id LIKE 'stg-cy2-%') + (SELECT COUNT(*)::int FROM instituciones WHERE slug LIKE 'stg-cy2-%')
                                   + (SELECT COUNT(*)::int FROM programas_compartidos WHERE creado_por LIKE 'stg-cy2-%') + (SELECT COUNT(*)::int FROM teacher_programs WHERE user_id LIKE 'stg-cy2-%')
                                   + (SELECT COUNT(*)::int FROM miembros_institucion WHERE user_id LIKE 'stg-cy2-%')
                                   + (SELECT COUNT(*)::int FROM cursos_institucion WHERE nombre LIKE 'Curso Ficticio CY2 %') AS n`) as { n: number }[]
  expect(restos[0].n, 'filas stg-cy2- después de limpiar').toBe(0)
})

test('/admin/ai-usage muestra la tarjeta «Invitados (24 h)»', async () => {
  await admin.goto('/admin/ai-usage')
  await expect(contenido(admin).getByText(T.invitados.etiqueta, { exact: true })).toBeVisible({ timeout: 60_000 })
  await expect(contenido(admin).getByText(/\d+ % de /).first()).toBeVisible()
})

test('la docente con curso ve el resumen con sus números; sin nombres de alumnas', async () => {
  await abrirFicha()
  const a = item(DOC_A)
  await expect(a.locator('[data-docente-cursos="resumen"]')).toHaveText(T.cursos.resumen(1, 3, 1))
  await expect(a.locator('[data-docente-cursos="sin-link"]')).toHaveCount(0)
  await expect(contenido(admin).locator('[data-docentes-del-instituto]')).not.toContainText('Alumna Ficticia CY2')
})

test('la docente sin cursos dice que todavía no armó ninguno', async () => {
  await abrirFicha()
  const b = item(DOC_B)
  await expect(b.locator('[data-docente-cursos="sin-cursos"]')).toHaveText(T.cursos.sinCursos)
  await expect(b.locator('[data-docente-cursos="resumen"]')).toHaveCount(0)
})

test('la docente con un curso sin link vigente tiene el resumen y la línea sin-link', async () => {
  await abrirFicha()
  const c = item(DOC_C)
  await expect(c.locator('[data-docente-cursos="resumen"]')).toHaveText(T.cursos.resumen(1, 0, 0))
  await expect(c.locator('[data-docente-cursos="sin-link"]')).toHaveText(T.cursos.sinLinkVigente)
})

test('a 390 y 1366 px no desborda y axe no marca nada grave', async () => {
  for (const ancho of [390, 1366]) {
    await admin.setViewportSize({ width: ancho, height: 900 })
    await abrirFicha()
    await sinDesborde(admin, `ficha ${ancho}`)
    await sinGraves(admin, `ficha ${ancho}`)
    await admin.goto('/admin/ai-usage')
    await expect(contenido(admin).getByText(T.invitados.etiqueta, { exact: true })).toBeVisible({ timeout: 60_000 })
    await sinDesborde(admin, `ai-usage ${ancho}`)
    await sinGraves(admin, `ai-usage ${ancho}`)
  }
})

test('no se pidió ninguna ruta de IA', () => {
  expect(aIA).toEqual([])
})
