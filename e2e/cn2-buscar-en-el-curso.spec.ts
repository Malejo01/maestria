import { mkdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, marca, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { CURSOS_INSTITUTO, SEGUIMIENTO_CURSO } from '../lib/textos'
import AxeBuilder from '@axe-core/playwright'
import { CONSENTIMIENTO_CURSO_VERSION } from '../lib/cursos-institucion'

/**
 * CN2 · «Buscar por nombre» en el seguimiento real del curso (docs/tandas/tanda-cn-2026-12-20.md). Sin IA. Mismo molde que e2e/ck3-reforzar.spec.ts.
 *
 *   1. Seis alumnas se suman y comparten; resultados por tema sembrados por SQL (flojos y tramos distintos).
 *   2. 1366 (tabla): «Más temas flojos primero» deja primera a la de más flojos; aria-sort; axe en claro y en oscuro.
 *   3. 390 (tarjetas): lo mismo; quitar a una deja el orden.
 *
 * Datos «stg-cn2-…» / @staging.invalid sobre el «Instituto Demo»; todo se borra en el `afterAll`. No se corre en CI.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cn2-orden-del-curso.spec.ts --workers=1
 */
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
const DOCENTE_VP = { width: 1366, height: 800 }
const ALUMNA_VP = { width: 390, height: 844 }
const DIR = carpetaDeCapturas('cn2-e2e')
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-cn2-docente-${SUFIJO}`
// [nombre, temas flojos, días desde la última práctica (null = nunca practicó)]. Nombres ficticios con tilde; el nombre no lleva el sufijo para que la búsqueda no choque con él.
const PERFILES: [string, number, number | null][] = [['Ana', 0, 1],['Bárbara', 2, 1],['Clara', 3, 1],['Delia', 3, 20],['Eva', 1, 1],['Flor', 0, 1],['María José', 4, 1],['Nuria', 0, 1],['Óscar', 1, 1],['Pía', 0, 1]]
const TEMAS_DEL_TEMARIO = ['Dominio', 'Gráficos', 'Lineales', 'Cuadráticas', 'Continuidad', 'Asíntotas']
const ALUMNAS = PERFILES.map(([n, flojos, dias], i) => ({ id: `stg-cn2-alumna${i + 1}-${SUFIJO}`, nombre: `${n} CN2`, materia: 0, flojos, dias }))
const DOCENTE_NOMBRE = `Docente Prueba CN2 ${SUFIJO}`
const CURSO = `E2E CN2 · Análisis I ${marca()}`
const INSTITUTO_SLUG = 'instituto-demo'
const TEMARIO = [
  { name: 'Unidad 1: Funciones', topics: [{ name: 'Dominio' }, { name: 'Gráficos' }] },
  { name: 'Unidad 2: Ecuaciones', topics: [{ name: 'Lineales' }, { name: 'Cuadráticas' }] },
  { name: 'Unidad 3: Límites', topics: [{ name: 'Continuidad' }, { name: 'Asíntotas' }] },
]

const C = CURSOS_INSTITUTO
const S = SEGUIMIENTO_CURSO

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let ctxDocente: BrowserContext
let docente: Page
let institucionId = 0
let programaId = 0
let miembroCreado = false
let cursoId = 0

const contexto = (browser: import('@playwright/test').Browser, viewport: { width: number; height: number }) =>
  browser.newContext({ baseURL: BASE, viewport, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
const foto = (p: Page, nombre: string) => p.screenshot({ path: `${DIR}/${nombre}.png`, fullPage: true })
const FALLAN = new Set(['critical', 'serious'])
async function auditar(p: Page, pantalla: string) {
  const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  const graves = violations.filter((v) => FALLAN.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)
  expect.soft(graves, `${pantalla}: accesibilidad`).toEqual([])
}
const filasVisibles = (vista: 'tabla' | 'tarjetas') => docente.locator(`[data-vista="${vista}"] [data-alumno]`)
const idsEnOrden = async (vista: 'tabla' | 'tarjetas') => (await filasVisibles(vista).evaluateAll((els) => els.map((e) => e.getAttribute('data-alumno'))))
const materiasDe = (...nombres: string[]) => nombres.map((n) => String(ALUMNAS.find((a) => a.nombre.startsWith(n))!.materia))

test.beforeAll(async ({ browser }) => {
  mkdirSync(DIR, { recursive: true })
  const sql = await sqlPromesa
  const [inst] = (await sql`SELECT id FROM instituciones WHERE slug = ${INSTITUTO_SLUG}`) as { id: number }[]
  if (!inst) throw new Error('No está el «Instituto Demo» en staging (scripts/seed-staging-instituto-demo.ts)')
  institucionId = Number(inst.id)
  const [nuevo] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, nivel, temario, estado, creado_por, institucion_id)
    VALUES (${`stgcn2${SUFIJO}`.slice(0, 20)}, ${`Programa Prueba CN2 ${SUFIJO}`}, 'Carrera ficticia', 'Superior', ${JSON.stringify(TEMARIO)}::jsonb, 'publicado', ${DOCENTE_ID}, ${institucionId})
    RETURNING id
  `) as { id: number }[]
  programaId = Number(nuevo.id)

  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, ${DOCENTE_NOMBRE}, 'DOCENTE', true, 'curso', NOW(), NOW())
  `
  for (const a of ALUMNAS) {
    await sql`
      INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
      VALUES (${a.id}, ${`${a.id}@staging.invalid`}, ${a.nombre}, 'ALUMNO', true, NULL, NOW(), NOW())
    `
  }
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${institucionId}, ${DOCENTE_ID}, 'docente')`
  miembroCreado = true

  ctxDocente = await contexto(browser, DOCENTE_VP)
  await sinPrimeraVez(ctxDocente)
  docente = await ctxDocente.newPage()
  await entrarConId(docente, DOCENTE_ID)
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await ctxDocente?.close().catch(() => {})
  const ids = ALUMNAS.map((a) => a.id)
  const log = (que: string) => (e: unknown) => console.log(`[cn2-reforzar] limpieza de ${que}:`, String(e).slice(0, 160))
  await sql`UPDATE teacher_programs SET curso_id = NULL WHERE curso_id IN (SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} OR nombre = ${CURSO})`.catch(log('materias del curso'))
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ANY(${ids})`.catch(log('resultados'))
  await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${ids})`.catch(log('materias'))
  await sql`DELETE FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} OR nombre = ${CURSO}`.catch(log('cursos'))
  if (miembroCreado) await sql`DELETE FROM miembros_institucion WHERE user_id = ${DOCENTE_ID}`.catch(log('membresía'))
  await sql`DELETE FROM programas_compartidos WHERE id = ${programaId}`.catch(log('programa'))
  await sql`DELETE FROM users WHERE id = ANY(${[DOCENTE_ID, ...ids]})`.catch(log('usuarios'))
})

test('1 · la docente crea el curso y diez alumnas se suman, comparten y tienen resultados por tema', async ({ browser }) => {
  test.setTimeout(480_000)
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

  for (const a of ALUMNAS) {
    const ctx = await contexto(browser, ALUMNA_VP)
    try {
      await sinPrimeraVez(ctx)
      const p = await ctx.newPage()
      await entrarConId(p, a.id)
      await p.goto(link.pathname)
      await p.getByRole('button', { name: C.sumarse.boton }).click()
      await p.waitForURL(/\/autodidacta\/\d+/, { timeout: 60_000 })
      a.materia = Number(new URL(p.url()).pathname.split('/').pop())
    } finally {
      await ctx.close().catch(() => {})
    }
    await sql`UPDATE teacher_programs SET compartir_con_profe = TRUE, compartido_en = NOW(), retirado_en = NULL, consentimiento_version = ${CONSENTIMIENTO_CURSO_VERSION} WHERE id = ${a.materia} AND user_id = ${a.id}`
    if (a.dias === null) continue
    const por = JSON.stringify(TEMAS_DEL_TEMARIO.map((tema, i) => ({ tema, correctas: i < a.flojos ? 0 : 3, total: 3 })))
    await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${a.id}, ${a.materia}, 'practica', ${por}::jsonb, NOW() - make_interval(days => ${a.dias}))`
  }
})

async function abrir(ancho: number) {
  await docente.setViewportSize({ width: ancho, height: ancho > 600 ? 800 : 844 })
  await docente.goto(`/teacher/institucion/seguimiento?curso=${cursoId}`)
  await expect(contenido(docente).locator('[data-comparten]')).toHaveText(S.comparten(10), { timeout: 60_000 })
}

test('2 · a 1366 buscar con y sin tilde, ordenar y buscar, y sin resultados', async () => {
  test.setTimeout(120_000)
  await abrir(DOCENTE_VP.width)
  const buscar = docente.getByLabel(S.buscar.etiqueta, { exact: true })
  await expect(buscar).toBeVisible()
  await expect(buscar).toHaveAttribute('type', 'search')
  expect((await buscar.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  expect(await idsEnOrden('tabla')).toHaveLength(10)

  await buscar.fill('maria')
  await expect.poll(() => idsEnOrden('tabla')).toEqual(materiasDe('María José'))
  await expect(docente.locator('[data-buscar-mostrando]')).toHaveText(S.buscar.mostrando(1, 10))
  await buscar.fill('MARÍA')
  await expect.poll(() => idsEnOrden('tabla')).toEqual(materiasDe('María José'))
  await expect(contenido(docente).locator('[data-comparten]')).toHaveText(S.comparten(10))

  // Ordenar y buscar: las que tienen «ra» en el nombre, con más temas flojos primero (Clara 3, Bárbara 2).
  await buscar.fill('ra')
  await docente.getByLabel(S.orden.etiqueta, { exact: true }).selectOption('flojos')
  await expect.poll(() => idsEnOrden('tabla')).toEqual(materiasDe('Clara', 'Bárbara'))
  await foto(docente, '01-docente-buscar-1366')
  await auditar(docente, 'seguimiento con búsqueda (claro)')

  await buscar.fill('zzz')
  await expect(docente.getByText(S.buscar.ninguno('zzz'))).toBeVisible()
  await docente.getByRole('button', { name: S.buscar.borrar }).click()
  await expect(buscar).toBeFocused()
  await expect(buscar).toHaveValue('')
  expect(await idsEnOrden('tabla')).toHaveLength(10)
})

test('3 · a 390 las tarjetas filtran y quitar a una deja la búsqueda', async () => {
  test.setTimeout(120_000)
  await abrir(390)
  const buscar = docente.getByLabel(S.buscar.etiqueta, { exact: true })
  await buscar.fill('ra')
  await expect.poll(() => idsEnOrden('tarjetas')).toEqual(materiasDe('Bárbara', 'Clara'))
  await foto(docente, '02-docente-buscar-390')
  await auditar(docente, 'seguimiento con búsqueda 390')

  const clara = ALUMNAS.find((a) => a.nombre.startsWith('Clara'))!
  await docente.locator(`[data-vista="tarjetas"] [data-alumno="${clara.materia}"]`).getByRole('button', { name: `Quitar a ${clara.nombre}` }).click()
  await docente.getByRole('button', { name: 'Solo quitar' }).click()
  await expect(contenido(docente).locator('[data-comparten]')).toHaveText(S.comparten(9), { timeout: 30_000 })
  await expect(buscar).toHaveValue('ra')
  expect(await idsEnOrden('tarjetas')).toEqual(materiasDe('Bárbara'))
})
