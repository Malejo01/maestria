import { mkdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, marca, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { CURSOS_INSTITUTO, SEGUIMIENTO_CURSO } from '../lib/textos'
import { CONSENTIMIENTO_CURSO_VERSION } from '../lib/cursos-institucion'

/**
 * CJ3 · «El curso por unidad», con umbral (docs/tandas/tanda-cj-2026-12-20.md, C63). Sin IA. Estilo de e2e/ci3-sugerencia.spec.ts y bz-seguimiento.
 *
 *   1. La docente crea el curso (programa de 3 unidades) y seis alumnas se suman; cinco comparten (por SQL) y la sexta no.
 *      Resultados por SQL: las 5 practican las unidades 1 y 2 (2 con algo flojo en la 1, 1 en la 2); nadie la 3.
 *   2. La docente (1366 y 390) ve «El curso por unidad»: dos líneas con números y «Con menos de 5 que la practicaron: Unidad 3».
 *      No dice cuántas hay ni cuántas no comparten, no nombra a la que no comparte y no desborda.
 *   3. Quita a una (de 5 a 4): la sección desaparece sin recargar; al recargar sigue sin estar.
 *
 * Datos «stg-cj3-…» / @staging.invalid sobre el «Instituto Demo»; todo se borra en el `afterAll`. No se corre en CI.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cj3-por-unidad.spec.ts --workers=1
 */
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
const DOCENTE_VP = { width: 1366, height: 800 }
const ALUMNA_VP = { width: 390, height: 844 }
const DIR = carpetaDeCapturas('cj3-e2e')
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-cj3-docente-${SUFIJO}`
const ALUMNAS = Array.from({ length: 6 }, (_, i) => ({ id: `stg-cj3-alumna${i + 1}-${SUFIJO}`, nombre: `Alumna ${i + 1} CJ3 ${SUFIJO}`, materia: 0 }))
const DOCENTE_NOMBRE = `Docente Prueba CJ3 ${SUFIJO}`
const CURSO = `E2E CJ3 · Análisis I ${marca()}`
const INSTITUTO_SLUG = 'instituto-demo'
const TEMARIO = [
  { name: 'Unidad 1: Funciones', topics: [{ name: 'Dominio' }, { name: 'Gráficos' }] },
  { name: 'Unidad 2: Ecuaciones', topics: [{ name: 'Lineales' }, { name: 'Cuadráticas' }] },
  { name: 'Unidad 3: Límites', topics: [{ name: 'Continuidad' }, { name: 'Asíntotas' }] },
]

const C = CURSOS_INSTITUTO
const S = SEGUIMIENTO_CURSO
const P = SEGUIMIENTO_CURSO.porUnidad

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
const sinDesborde = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
const porUnidad = () => docente.locator('[data-curso-por-unidad]')

test.beforeAll(async ({ browser }) => {
  mkdirSync(DIR, { recursive: true })
  const sql = await sqlPromesa
  const [inst] = (await sql`SELECT id FROM instituciones WHERE slug = ${INSTITUTO_SLUG}`) as { id: number }[]
  if (!inst) throw new Error('No está el «Instituto Demo» en staging (scripts/seed-staging-instituto-demo.ts)')
  institucionId = Number(inst.id)
  const [nuevo] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, nivel, temario, estado, creado_por, institucion_id)
    VALUES (${`stgcj3${SUFIJO}`.slice(0, 20)}, ${`Programa Prueba CJ3 ${SUFIJO}`}, 'Carrera ficticia', 'Superior', ${JSON.stringify(TEMARIO)}::jsonb, 'publicado', ${DOCENTE_ID}, ${institucionId})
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
  const log = (que: string) => (e: unknown) => console.log(`[cj3-por-unidad] limpieza de ${que}:`, String(e).slice(0, 160))
  await sql`UPDATE teacher_programs SET curso_id = NULL WHERE curso_id IN (SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} OR nombre = ${CURSO})`.catch(log('materias del curso'))
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ANY(${ids})`.catch(log('resultados'))
  await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${ids})`.catch(log('materias'))
  await sql`DELETE FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} OR nombre = ${CURSO}`.catch(log('cursos'))
  if (miembroCreado) await sql`DELETE FROM miembros_institucion WHERE user_id = ${DOCENTE_ID}`.catch(log('membresía'))
  await sql`DELETE FROM programas_compartidos WHERE id = ${programaId}`.catch(log('programa'))
  await sql`DELETE FROM users WHERE id = ANY(${[DOCENTE_ID, ...ids]})`.catch(log('usuarios'))
})

test('1 · la docente crea el curso, seis alumnas se suman y cinco comparten con resultados en 2 de 3 unidades', async ({ browser }) => {
  test.setTimeout(300_000)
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

  for (const [i, a] of ALUMNAS.entries()) {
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
    if (i < 5) {
      // Comparten las cinco primeras (el consentimiento vigente, como lo deja la casilla); la sexta no.
      await sql`UPDATE teacher_programs SET compartir_con_profe = TRUE, compartido_en = NOW(), retirado_en = NULL, consentimiento_version = ${CONSENTIMIENTO_CURSO_VERSION} WHERE id = ${a.materia} AND user_id = ${a.id}`
    }
    // Resultados por tema: las 6 practican las unidades 1 y 2 (la sexta no se ve); nadie la 3.
    const flojoU1 = i < 2
    const flojoU2 = i === 0
    const por = JSON.stringify([
      { tema: 'Dominio', correctas: flojoU1 ? 0 : 3, total: 3 },
      { tema: 'Lineales', correctas: flojoU2 ? 0 : 3, total: 3 },
    ])
    await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${a.id}, ${a.materia}, 'practica', ${por}::jsonb, NOW() - INTERVAL '1 day')`
  }
})

test('2 · la docente ve «El curso por unidad» a 1366 y a 390, sin números de menos de 5 ni de quien no comparte', async () => {
  test.setTimeout(120_000)
  await docente.goto(`/teacher/institucion/seguimiento?curso=${cursoId}`)
  await expect(contenido(docente).locator('[data-comparten]')).toHaveText(S.comparten(5), { timeout: 60_000 })
  await expect(porUnidad().getByRole('heading', { name: P.titulo })).toBeVisible()
  await expect(porUnidad().getByText(P.linea('Unidad 1: Funciones', 5, 2), { exact: true })).toBeVisible()
  await expect(porUnidad().getByText(P.linea('Unidad 2: Ecuaciones', 5, 1), { exact: true })).toBeVisible()
  await expect(porUnidad().getByText(P.conPocos(['Unidad 3: Límites']), { exact: true })).toBeVisible()
  await expect(porUnidad().locator('li')).toHaveCount(2)
  const texto = (await porUnidad().innerText()).toLowerCase()
  expect(texto, 'ni porcentajes, ni «de N», ni quién no comparte').not.toMatch(/%|\b\d+ de \d|no comparten|entraron|inscript/)
  expect(texto).not.toContain(ALUMNAS[5].nombre.toLowerCase())
  expect(await sinDesborde(docente), 'sin scroll horizontal a 1366').toBe(true)
  await foto(docente, '01-docente-por-unidad-1366')

  await docente.setViewportSize(ALUMNA_VP)
  await expect(porUnidad()).toBeVisible()
  expect(await sinDesborde(docente), 'sin scroll horizontal a 390').toBe(true)
  await foto(docente, '02-docente-por-unidad-390')
  await docente.setViewportSize(DOCENTE_VP)
})

test('3 · al quitar a una (de 5 a 4) la sección desaparece sin recargar, y sigue sin estar al recargar', async () => {
  test.setTimeout(120_000)
  await docente.goto(`/teacher/institucion/seguimiento?curso=${cursoId}`)
  await expect(porUnidad()).toBeVisible({ timeout: 60_000 })
  const nombre = ALUMNAS[4].nombre
  await docente.locator(`[data-alumno="${ALUMNAS[4].materia}"]:visible`).getByRole('button', { name: `Quitar a ${nombre}` }).click()
  await docente.getByRole('button', { name: 'Solo quitar' }).click()
  await expect(contenido(docente).locator('[data-comparten]')).toHaveText(S.comparten(4), { timeout: 30_000 })
  await expect(porUnidad(), 'con 4 que comparten, sin sección').toHaveCount(0)
  await foto(docente, '03-docente-quito-a-una-1366')
  await docente.reload()
  await expect(contenido(docente).locator('[data-comparten]')).toHaveText(S.comparten(4), { timeout: 60_000 })
  await expect(porUnidad()).toHaveCount(0)
})
