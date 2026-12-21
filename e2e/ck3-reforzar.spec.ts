import { mkdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, marca, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { CURSOS_INSTITUTO, SEGUIMIENTO_CURSO } from '../lib/textos'
import { CONSENTIMIENTO_CURSO_VERSION } from '../lib/cursos-institucion'

/**
 * CK3 · «Temas para reforzar» al quitar (docs/tandas/tanda-ck-2026-12-20.md, C71). Sin IA. Mismo molde que e2e/cj3-por-unidad.spec.ts.
 *
 *   1. Seis alumnas se suman y las seis comparten; todas tienen «Dominio» flojo (3 respuestas): la sección está.
 *   2. Quita a una (quedan 5): la sección se esconde y vuelve recalculada sin recargar.
 *   3. Quita a otra (quedan 4): no vuelve, ni siquiera al recargar.
 *
 * Datos «stg-ck3-…» / @staging.invalid sobre el «Instituto Demo»; todo se borra en el `afterAll`. No se corre en CI.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/ck3-reforzar.spec.ts --workers=1
 */
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
const DOCENTE_VP = { width: 1366, height: 800 }
const ALUMNA_VP = { width: 390, height: 844 }
const DIR = carpetaDeCapturas('ck3-e2e')
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-ck3-docente-${SUFIJO}`
const ALUMNAS = Array.from({ length: 6 }, (_, i) => ({ id: `stg-ck3-alumna${i + 1}-${SUFIJO}`, nombre: `Alumna ${i + 1} CK3 ${SUFIJO}`, materia: 0 }))
const DOCENTE_NOMBRE = `Docente Prueba CK3 ${SUFIJO}`
const CURSO = `E2E CK3 · Análisis I ${marca()}`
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
const reforzar = () => docente.locator('[data-temas-para-reforzar]')

test.beforeAll(async ({ browser }) => {
  mkdirSync(DIR, { recursive: true })
  const sql = await sqlPromesa
  const [inst] = (await sql`SELECT id FROM instituciones WHERE slug = ${INSTITUTO_SLUG}`) as { id: number }[]
  if (!inst) throw new Error('No está el «Instituto Demo» en staging (scripts/seed-staging-instituto-demo.ts)')
  institucionId = Number(inst.id)
  const [nuevo] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, nivel, temario, estado, creado_por, institucion_id)
    VALUES (${`stgck3${SUFIJO}`.slice(0, 20)}, ${`Programa Prueba CK3 ${SUFIJO}`}, 'Carrera ficticia', 'Superior', ${JSON.stringify(TEMARIO)}::jsonb, 'publicado', ${DOCENTE_ID}, ${institucionId})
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
  const log = (que: string) => (e: unknown) => console.log(`[ck3-reforzar] limpieza de ${que}:`, String(e).slice(0, 160))
  await sql`UPDATE teacher_programs SET curso_id = NULL WHERE curso_id IN (SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} OR nombre = ${CURSO})`.catch(log('materias del curso'))
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ANY(${ids})`.catch(log('resultados'))
  await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${ids})`.catch(log('materias'))
  await sql`DELETE FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} OR nombre = ${CURSO}`.catch(log('cursos'))
  if (miembroCreado) await sql`DELETE FROM miembros_institucion WHERE user_id = ${DOCENTE_ID}`.catch(log('membresía'))
  await sql`DELETE FROM programas_compartidos WHERE id = ${programaId}`.catch(log('programa'))
  await sql`DELETE FROM users WHERE id = ANY(${[DOCENTE_ID, ...ids]})`.catch(log('usuarios'))
})

test('1 · la docente crea el curso y seis alumnas se suman, comparten y tienen «Dominio» flojo', async ({ browser }) => {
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
    {
      // Las seis comparten (el consentimiento vigente, como lo deja la casilla).
      await sql`UPDATE teacher_programs SET compartir_con_profe = TRUE, compartido_en = NOW(), retirado_en = NULL, consentimiento_version = ${CONSENTIMIENTO_CURSO_VERSION} WHERE id = ${a.materia} AND user_id = ${a.id}`
    }
    // Resultados por tema: las seis, «Dominio» flojo con 3 respuestas (alcanza el umbral del tema).
    const por = JSON.stringify([{ tema: 'Dominio', correctas: 0, total: 3 }])
    await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${a.id}, ${a.materia}, 'practica', ${por}::jsonb, NOW() - INTERVAL '1 day')`
  }
})


const quitar = async (i: number) => {
  const nombre = ALUMNAS[i].nombre
  await docente.locator(`[data-alumno="${ALUMNAS[i].materia}"]:visible`).getByRole('button', { name: `Quitar a ${nombre}` }).click()
  await docente.getByRole('button', { name: 'Solo quitar' }).click()
}

test('2 · con 6 que comparten la sección está; al quitar a una (quedan 5) vuelve recalculada sin recargar', async () => {
  test.setTimeout(120_000)
  await docente.goto(`/teacher/institucion/seguimiento?curso=${cursoId}`)
  await expect(contenido(docente).locator('[data-comparten]')).toHaveText(S.comparten(6), { timeout: 60_000 })
  await expect(reforzar().getByRole('heading', { name: S.reforzarTitulo })).toBeVisible()
  await expect(reforzar().getByText('Dominio')).toBeVisible()
  await foto(docente, '01-docente-reforzar-6-1366')
  await quitar(4)
  await expect(contenido(docente).locator('[data-comparten]')).toHaveText(S.comparten(5), { timeout: 30_000 })
  await expect(docente.getByText(S.quitado(ALUMNAS[4].nombre))).toBeVisible()
  // `router.refresh()` la trae de nuevo, sin recargar la página (el aviso sigue ahí).
  await expect(reforzar().getByText('Dominio')).toBeVisible({ timeout: 30_000 })
  await expect(docente.getByText(S.quitado(ALUMNAS[4].nombre))).toBeVisible()
  await foto(docente, '02-docente-reforzar-5-1366')
})

test('3 · al quitar a otra (quedan 4) la sección no vuelve, ni al recargar', async () => {
  test.setTimeout(120_000)
  await quitar(3)
  await expect(contenido(docente).locator('[data-comparten]')).toHaveText(S.comparten(4), { timeout: 30_000 })
  await expect(docente.getByText(S.quitado(ALUMNAS[3].nombre))).toBeVisible()
  await expect(reforzar()).toHaveCount(0, { timeout: 30_000 })
  await foto(docente, '03-docente-reforzar-4-1366')
  await docente.reload()
  await expect(contenido(docente).locator('[data-comparten]')).toHaveText(S.comparten(4), { timeout: 60_000 })
  await expect(reforzar()).toHaveCount(0)
})
