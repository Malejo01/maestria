import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, marca, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { CURSOS_INSTITUTO, SEGUIMIENTO_CURSO } from '../lib/textos'
import { BASE } from './base'

/**
 * CO2 · La docente ve en el seguimiento la sugerencia que venció (docs/tandas/tanda-co-2026-12-20.md). Sin IA.
 *
 *   1. La docente crea el curso y una alumna se suma.
 *   2. Se siembra una sugerencia con `sugerida_el` de hace 8 días: el seguimiento (1366 y 390) abre desplegado con «venció el…»;
 *      la alumna no ve nada.
 *   3. «Sugerir de nuevo» la deja vigente «hasta el…» y la alumna la ve después y no antes.
 *   4. Con la vencida, «Elegir otros temas» abre las casillas. Axe sin serious ni critical.
 *
 * Requiere la migración 077 en staging. Datos «stg-co2-…» / @staging.invalid sobre el «Instituto Demo»; todo se borra en el `afterAll`.
 * Las capturas van a `test-results/` (no a docs/). No se corre en CI.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/co2-sugerencia-vencida.spec.ts --workers=1
 */
const DOCENTE_VP = { width: 1366, height: 800 }
const MOVIL_VP = { width: 390, height: 844 }
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-co2-docente-${SUFIJO}`
const ALUMNA_ID = `stg-co2-alumna-${SUFIJO}`
const DOCENTE_NOMBRE = `Docente Prueba CO2 ${SUFIJO}`
const CURSO = `E2E CO2 · Análisis I ${marca()}`
const INSTITUTO_SLUG = 'instituto-demo'

const C = CURSOS_INSTITUTO
const Q = SEGUIMIENTO_CURSO.sugerir
const V = CURSOS_INSTITUTO.sugerencia

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let ctxDocente: BrowserContext
let ctxAlumna: BrowserContext
let docente: Page
let alumna: Page
let institucionId = 0
let programaId = 0
let programaCreado = false
let miembroCreado = false
let cursoId = 0
let materia = 0
let temas: { id: string; nombre: string }[] = []

const contexto = (browser: import('@playwright/test').Browser, viewport: { width: number; height: number }) =>
  browser.newContext({ baseURL: BASE, viewport, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
const foto = (p: Page, nombre: string) => p.screenshot({ path: test.info().outputPath(`${nombre}.png`), fullPage: true })
const bloque = () => docente.locator('#contenido [data-sugerir-al-curso]') // la copia oculta del streaming queda fuera de #contenido

async function sinGraves(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
}

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  const [inst] = (await sql`SELECT id FROM instituciones WHERE slug = ${INSTITUTO_SLUG}`) as { id: number }[]
  if (!inst) throw new Error('No está el «Instituto Demo» en staging (scripts/seed-staging-instituto-demo.ts)')
  institucionId = Number(inst.id)
  // Programa propio de la prueba, con ids de tema conocidos (no se depende del temario del demo).
  const temario = [{ name: 'Unidad 1', topics: [{ id: 'co2-t1', name: 'Límites' }, { id: 'co2-t2', name: 'Derivadas' }] }, { name: 'Unidad 2', topics: [{ id: 'co2-t3', name: 'Integrales' }, { id: 'co2-t4', name: 'Series' }] }]
  temas = temario.flatMap((u) => u.topics).map((t) => ({ id: t.id, nombre: t.name }))
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at) VALUES
      (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, ${DOCENTE_NOMBRE}, 'DOCENTE', true, 'curso', NOW(), NOW()),
      (${ALUMNA_ID}, ${`${ALUMNA_ID}@staging.invalid`}, ${`Alumna Prueba CO2 ${SUFIJO}`}, 'ALUMNO', true, NULL, NOW(), NOW())
  `
  const [nuevo] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, nivel, temario, estado, creado_por, institucion_id)
    VALUES (${`stgco2${SUFIJO}`.slice(0, 20)}, ${`Programa Prueba CO2 ${SUFIJO}`}, 'Carrera ficticia', 'Superior', ${JSON.stringify(temario)}::jsonb, 'publicado', ${DOCENTE_ID}, ${institucionId})
    RETURNING id
  `) as { id: number }[]
  programaId = Number(nuevo.id)
  programaCreado = true
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${institucionId}, ${DOCENTE_ID}, 'docente')`
  miembroCreado = true

  ctxDocente = await contexto(browser, DOCENTE_VP)
  ctxAlumna = await contexto(browser, MOVIL_VP)
  for (const c of [ctxDocente, ctxAlumna]) await sinPrimeraVez(c)
  docente = await ctxDocente.newPage()
  alumna = await ctxAlumna.newPage()
  await entrarConId(docente, DOCENTE_ID)
  await entrarConId(alumna, ALUMNA_ID)
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  for (const c of [ctxDocente, ctxAlumna]) await c?.close().catch(() => {})
  const log = (que: string) => (e: unknown) => console.log(`[co2-sugerencia-vencida] limpieza de ${que}:`, String(e).slice(0, 160))
  await sql`UPDATE teacher_programs SET curso_id = NULL WHERE curso_id IN (SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} OR nombre = ${CURSO})`.catch(log('materias del curso'))
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${ALUMNA_ID}`.catch(log('resultados'))
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ALUMNA_ID}`.catch(log('materias'))
  await sql`DELETE FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} OR nombre = ${CURSO}`.catch(log('cursos'))
  if (miembroCreado) await sql`DELETE FROM miembros_institucion WHERE user_id = ${DOCENTE_ID}`.catch(log('membresía'))
  if (programaCreado) await sql`DELETE FROM programas_compartidos WHERE id = ${programaId}`.catch(log('programa'))
  await sql`DELETE FROM users WHERE id = ANY(${[DOCENTE_ID, ALUMNA_ID]})`.catch(log('usuarios'))
})

test('1 · la docente crea el curso y una alumna se suma', async () => {
  test.setTimeout(180_000)
  await docente.goto('/teacher/institucion/cursos')
  await expect(docente.getByRole('heading', { name: C.docente.titulo, level: 1 })).toBeVisible({ timeout: 60_000 })
  await contenido(docente).getByLabel(C.docente.crear.nombre, { exact: true }).fill(CURSO)
  await docente.getByLabel(C.docente.crear.programa, { exact: true }).selectOption(String(programaId))
  await docente.getByRole('button', { name: C.docente.crear.boton }).click()
  const campo = docente.getByRole('textbox', { name: C.docente.link.etiqueta })
  await expect(campo).toBeVisible({ timeout: 60_000 })
  const link = new URL(await campo.inputValue())
  const sql = await sqlPromesa
  const [c] = (await sql`SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} AND nombre = ${CURSO}`) as { id: number }[]
  cursoId = Number(c.id)
  await alumna.goto(link.pathname)
  await alumna.getByRole('button', { name: C.sumarse.boton }).click()
  await alumna.waitForURL(/\/autodidacta\/\d+/, { timeout: 60_000 })
  materia = Number(new URL(alumna.url()).pathname.split('/').pop())
})

test('2 · una sugerencia de hace 8 días: la docente ve «venció el…» y la alumna no ve nada', async () => {
  test.setTimeout(180_000)
  const sql = await sqlPromesa
  const guardada = JSON.stringify({ temas: [temas[0], temas[1], { id: 'co2-borrado', nombre: 'Tema que ya no está' }] })
  await sql`UPDATE cursos_institucion SET sugerencia = ${guardada}::jsonb, sugerida_el = NOW() - INTERVAL '8 days' WHERE id = ${cursoId}`
  const vencio = await sql`SELECT to_char((sugerida_el + INTERVAL '7 days') AT TIME ZONE 'America/Argentina/Buenos_Aires', 'FMDD') AS dia FROM cursos_institucion WHERE id = ${cursoId}`

  for (const vp of [DOCENTE_VP, MOVIL_VP]) {
    await docente.setViewportSize(vp)
    await docente.goto(`/teacher/institucion/seguimiento?curso=${cursoId}`)
    await expect(bloque()).toBeVisible({ timeout: 60_000 })
    await expect(bloque().locator('details')).toHaveAttribute('open', '')
    const linea = bloque().locator('[data-sugerencia-vencida] p').first()
    await expect(linea).toContainText(`Tu última sugerencia (${temas[0].nombre} · ${temas[1].nombre}) venció el ${String(vencio[0].dia)} de `)
    await expect(linea).not.toContainText('Tema que ya no está')
    await expect(bloque().locator('[data-sugerencia-vigente]')).toHaveCount(0)
    for (const nombre of [Q.sugerirDeNuevo, Q.elegirOtros]) {
      const caja = await bloque().getByRole('button', { name: nombre, exact: true }).boundingBox()
      expect(caja!.height, `${nombre} a ${vp.width}`).toBeGreaterThanOrEqual(44)
    }
    expect(await docente.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `sin desborde a ${vp.width}`).toBe(true)
    await foto(docente, `01-venció-${vp.width}`)
  }
  await sinGraves(docente)

  // La alumna no ve la vencida, ni por la página ni por la API.
  const api = await (await alumna.request.get(`/api/autodidacta/${materia}/curso`)).json()
  expect(api.sugerencia).toBeUndefined()
  await alumna.goto(`/autodidacta/${materia}`)
  await expect(alumna.getByRole('heading', { name: C.consentimiento.titulo(CURSO) })).toBeVisible({ timeout: 60_000 })
  await expect(contenido(alumna).locator('[data-sugerencia-del-docente]')).toHaveCount(0)
})

test('3 · «Sugerir de nuevo» la deja vigente y la alumna la ve después', async () => {
  test.setTimeout(180_000)
  await docente.setViewportSize(DOCENTE_VP)
  await docente.goto(`/teacher/institucion/seguimiento?curso=${cursoId}`)
  await expect(bloque().locator('[data-sugerencia-vencida]')).toBeVisible({ timeout: 60_000 })
  await bloque().getByRole('button', { name: Q.sugerirDeNuevo, exact: true }).click()
  await expect(bloque().locator('[data-sugerencia-vigente]')).toContainText(`Sugeriste: ${temas[0].nombre} · ${temas[1].nombre} (hasta el `, { timeout: 30_000 })
  await expect(docente.getByText(Q.guardada)).toBeVisible()
  await expect(bloque().locator('[data-sugerencia-vencida]')).toHaveCount(0)
  await foto(docente, '02-sugerida-de-nuevo-1366')
  await sinGraves(docente)

  const api = await (await alumna.request.get(`/api/autodidacta/${materia}/curso`)).json()
  expect(api.sugerencia.temas).toEqual([temas[0].nombre, temas[1].nombre])
  await alumna.goto(`/autodidacta/${materia}`)
  await expect(alumna.getByText(V.titulo(DOCENTE_NOMBRE, [temas[0].nombre, temas[1].nombre]))).toBeVisible({ timeout: 60_000 })
})

test('4 · «Elegir otros temas» abre las casillas', async () => {
  test.setTimeout(120_000)
  const sql = await sqlPromesa
  await sql`UPDATE cursos_institucion SET sugerida_el = NOW() - INTERVAL '8 days' WHERE id = ${cursoId}`
  await docente.setViewportSize(MOVIL_VP)
  await docente.goto(`/teacher/institucion/seguimiento?curso=${cursoId}`)
  await expect(bloque().locator('[data-sugerencia-vencida]')).toBeVisible({ timeout: 60_000 })
  await bloque().getByRole('button', { name: Q.elegirOtros, exact: true }).click()
  await expect(bloque().getByRole('checkbox')).toHaveCount(4)
  await expect(bloque().locator('[data-sugerencia-vencida]')).toHaveCount(0)
  await foto(docente, '03-elegir-otros-390')
  await sinGraves(docente)
})
