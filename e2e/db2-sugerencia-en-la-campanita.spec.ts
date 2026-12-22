import { mkdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { CURSOS_INSTITUTO } from '../lib/textos'
import { BASE } from './base'
import { esperarHidratacion } from './az-ayudas'
import { carpetaDeCapturas } from './capturas'

/**
 * DB2 · La sugerencia de la docente del curso llega a la campanita de la alumna (docs/tandas/tanda-db-2026-12-21.md).
 * Se siembra como e2e/ci3-sugerencia.spec.ts, pero directo en la base (docente, programa, curso con sugerencia y la materia de la alumna):
 *
 *   1. Con la sugerencia vigente, la campanita muestra «{docente} sugiere practicar: …» con el nombre de la materia; tocarla lleva a la materia.
 *   2. Con `sugerida_el` de hace 8 días ya no hay aviso.
 *   3. IA en 0: las rutas de IA se atajan con `page.route` y se afirma 0 llamadas; `ai_usage_log` tiene las mismas filas antes y después.
 *
 * Requiere la migración 077 en staging. Datos «stg-db2-…» sobre el «Instituto Demo»; todo se borra en el `afterAll`. No se corre en CI.
 *
 *   E2E_BASE=http://localhost:3000 npx playwright test e2e/db2-sugerencia-en-la-campanita.spec.ts --workers=1
 */
const DIR = carpetaDeCapturas('db2-e2e')
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-db2-docente-${SUFIJO}`
const ALUMNA_ID = `stg-db2-alumna-${SUFIJO}`
const DOCENTE_NOMBRE = `Docente Prueba DB2 ${SUFIJO}`
const MATERIA = `Análisis Ficticio DB2 ${SUFIJO}`
const CURSO = `stg-db2 Curso ${SUFIJO}`
const TEMAS = ['Límites', 'Derivadas']
const VIEWPORT = { width: 390, height: 844 }

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
const llamadasDeIA: string[] = []
let contexto: BrowserContext
let page: Page
let institucionId = 0
let programaId = 0
let cursoId = 0
let materiaId = 0
let filasDeIA = 0

const filasDeUso = async () => {
  const sql = await sqlPromesa
  const [r] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log`) as { n: number }[]
  return r.n
}

test.beforeAll(async ({ browser }) => {
  mkdirSync(DIR, { recursive: true })
  const sql = await sqlPromesa
  filasDeIA = await filasDeUso()
  const [inst] = (await sql`SELECT id FROM instituciones WHERE slug = 'instituto-demo'`) as { id: number }[]
  if (!inst) throw new Error('No está el «Instituto Demo» en staging (scripts/seed-staging-instituto-demo.ts)')
  institucionId = Number(inst.id)
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at) VALUES
      (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, ${DOCENTE_NOMBRE}, 'DOCENTE', true, 'curso', NOW(), NOW()),
      (${ALUMNA_ID}, ${`${ALUMNA_ID}@staging.invalid`}, 'Alumna Prueba DB2', 'ALUMNO', true, NULL, NOW(), NOW())
  `
  const temario = [{ id: 'db2-u-1', name: 'Unidad 1', topics: TEMAS.map((name, i) => ({ id: `db2-u-1-t-${i + 1}`, name })) }]
  const [p] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, nivel, temario, estado, creado_por, institucion_id)
    VALUES (${`stgdb2${SUFIJO}`.slice(0, 20)}, ${`stg-db2 Programa ficticio ${SUFIJO}`}, 'Carrera ficticia', 'Superior', ${JSON.stringify(temario)}::jsonb, 'publicado', ${DOCENTE_ID}, ${institucionId})
    RETURNING id
  `) as { id: number }[]
  programaId = Number(p.id)
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${institucionId}, ${DOCENTE_ID}, 'docente')`
  const sugerencia = { temas: TEMAS.map((nombre, i) => ({ id: `db2-u-1-t-${i + 1}`, nombre })) }
  const [c] = (await sql`
    INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre, sugerencia, sugerida_el)
    VALUES (${institucionId}, ${DOCENTE_ID}, ${programaId}, ${CURSO}, ${JSON.stringify(sugerencia)}::jsonb, NOW() - INTERVAL '1 day')
    RETURNING id
  `) as { id: number }[]
  cursoId = Number(c.id)
  const unidades = [{ id: 'u1', name: 'Unidad 1', topics: TEMAS.map((name, i) => ({ id: `t${i + 1}`, name })) }]
  const [m] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal, curso_id, compartir_con_profe, created_at, updated_at)
    VALUES (${ALUMNA_ID}, ${MATERIA}, 'book-open', 'teal', ${JSON.stringify({ level: 'Superior' })}::jsonb, ${JSON.stringify(unidades)}::jsonb, 'Superior', 'upload', 'active', TRUE, ${cursoId}, FALSE, NOW(), NOW())
    RETURNING id
  `) as { id: number }[]
  materiaId = Number(m.id)

  contexto = await browser.newContext({ baseURL: BASE, viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', reducedMotion: 'reduce' })
  await sinPrimeraVez(contexto)
  await contexto.route(/\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|quiz\/grade-short-answer)/, async (ruta) => {
    llamadasDeIA.push(ruta.request().url())
    await ruta.abort()
  })
  page = await contexto.newPage()
  await entrarConId(page, ALUMNA_ID)
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await contexto?.close().catch(() => {})
  const log = (que: string) => (e: unknown) => console.log(`[db2] limpieza de ${que}:`, String(e).slice(0, 160))
  await sql`UPDATE teacher_programs SET curso_id = NULL WHERE user_id = ${ALUMNA_ID}`.catch(log('materia (curso)'))
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ALUMNA_ID}`.catch(log('materia'))
  await sql`DELETE FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID}`.catch(log('curso'))
  await sql`DELETE FROM miembros_institucion WHERE user_id = ${DOCENTE_ID}`.catch(log('membresía'))
  await sql`DELETE FROM programas_compartidos WHERE id = ${programaId}`.catch(log('programa'))
  await sql`DELETE FROM users WHERE id = ANY(${[DOCENTE_ID, ALUMNA_ID]})`.catch(log('usuarios'))
})

const campanita = () => page.getByRole('banner').getByRole('button', { name: /^Avisos/ })
const panel = () => page.getByRole('dialog') // el panel de la campanita (Popover de Radix) vive fuera de #contenido, en el encabezado
const aviso = () => panel().getByRole('listitem').filter({ hasText: MATERIA }) // el aviso de la sugerencia: es el que nombra la materia de la alumna

test('1 · la campanita muestra la sugerencia vigente y tocarla lleva a la materia', async () => {
  test.setTimeout(120_000)
  await page.goto('/autodidacta') // /aulas redirige acá: se va directo para que el clic no caiga en medio de la redirección
  await expect(campanita()).toBeVisible({ timeout: 60_000 })
  await esperarHidratacion(page)
  await campanita().click()
  await expect(aviso()).toHaveCount(1, { timeout: 30_000 })
  await expect(aviso()).toContainText(CURSOS_INSTITUTO.sugerencia.titulo(DOCENTE_NOMBRE, TEMAS))
  await expect(aviso()).toContainText(MATERIA)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'sin desborde horizontal a 390').toBe(true)
  await page.screenshot({ path: `${DIR}/01-campanita-390.png` })
  await aviso().getByRole('link').click()
  await page.waitForURL(new RegExp(`/autodidacta/${materiaId}$`), { timeout: 60_000 })
})

test('2 · con la sugerencia de hace 8 días no hay aviso', async () => {
  test.setTimeout(120_000)
  const sql = await sqlPromesa
  await sql`UPDATE cursos_institucion SET sugerida_el = NOW() - INTERVAL '8 days' WHERE id = ${cursoId}`
  await page.goto('/autodidacta') // /aulas redirige acá: se va directo para que el clic no caiga en medio de la redirección
  await expect(campanita()).toBeVisible({ timeout: 60_000 })
  await esperarHidratacion(page)
  await campanita().click()
  await expect(panel()).toBeVisible({ timeout: 30_000 })
  await expect(aviso()).toHaveCount(0)
  await page.screenshot({ path: `${DIR}/02-sin-aviso-390.png` })
})

test('3 · IA en 0', async () => {
  expect(llamadasDeIA).toEqual([])
  expect(await filasDeUso(), 'ai_usage_log igual que antes').toBe(filasDeIA)
})
