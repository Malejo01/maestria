import { mkdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { INSTITUCION } from '../lib/textos'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'

/**
 * CP2 · «Buscar un curso» en la coordinación (docs/tandas/tanda-cp-2026-12-21.md). Sin IA, con MAESTRIA_INSTITUCIONES=1 en :3100.
 *
 *   1. La coordinación del «Instituto Demo» con 3 docentes inventadas y 10 cursos sembrados por SQL (uno con 2 alumnas).
 *   2. 1366 y 390, en claro y en oscuro: buscar por materia, el curso chico sigue oculto o en rango y no hay fila de totales; borrar vuelve a la tabla entera.
 *   3. axe sin serious ni critical. Ninguna llamada a las rutas de IA.
 *
 * Datos «stg-cp2-…» / @staging.invalid; todo se borra en el `afterAll`. No se corre en CI.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cp2-buscar-en-la-coordinacion.spec.ts --workers=1
 */
const T = INSTITUCION.coordinacion
const DIR = carpetaDeCapturas('cp2-e2e')
const SUFIJO = Date.now().toString(36)
const COORD_ID = `stg-cp2-coord-${SUFIJO}`
const DOCENTES = [1, 2, 3].map((n) => ({ id: `stg-cp2-docente${n}-${SUFIJO}`, nombre: ['Ana Docente CP2', 'Bruno Docente CP2', 'Celia Docente CP2'][n - 1] }))
const ALUMNAS = Array.from({ length: 6 }, (_, i) => ({ id: `stg-cp2-alumna${i + 1}-${SUFIJO}`, nombre: `Alumna ${i + 1} CP2` }))
const MATERIAS = ['Álgebra CP2', 'Física CP2', 'Historia CP2']
const MATERIA_CHICA = 'Geometría Chica CP2'
const INSTITUTO_SLUG = 'instituto-demo'
const RUTAS_DE_IA = /\/api\/(curriculum\/parse-program|generate-quiz|autodidacta\/[^/]+\/trabajo-practico|quiz\/grade-short-answer)/

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let ctx: BrowserContext
let pagina: Page
let institucionId = 0
let miembros: string[] = []
const programas: number[] = []
const llamadasDeIA: string[] = []

const FALLAN = new Set(['critical', 'serious'])
async function auditar(p: Page, pantalla: string) {
  const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  const graves = violations.filter((v) => FALLAN.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)
  expect.soft(graves, `${pantalla}: accesibilidad`).toEqual([])
}
const modo = (p: Page, m: 'claro' | 'oscuro') =>
  p.evaluate((x) => {
    if (x === 'oscuro') document.documentElement.dataset.theme = 'oscuro'
    else delete document.documentElement.dataset.theme
  }, m)
const filas = (p: Page) => p.locator('[data-coordinacion] tbody tr[data-curso]')

test.beforeAll(async ({ browser }) => {
  mkdirSync(DIR, { recursive: true })
  const sql = await sqlPromesa
  const [inst] = (await sql`SELECT id FROM instituciones WHERE slug = ${INSTITUTO_SLUG}`) as { id: number }[]
  if (!inst) throw new Error('No está el «Instituto Demo» en staging (scripts/seed-staging-instituto-demo.ts)')
  institucionId = Number(inst.id)

  const usuarios: [string, string, string][] = [
    [COORD_ID, 'Coordinación CP2', 'DOCENTE'],
    ...DOCENTES.map((d) => [d.id, d.nombre, 'DOCENTE'] as [string, string, string]),
    ...ALUMNAS.map((a) => [a.id, a.nombre, 'ALUMNO'] as [string, string, string]),
  ]
  for (const [id, nombre, rol] of usuarios) {
    await sql`INSERT INTO users (id, email, name, role, is_onboarded, is_guest, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, ${rol}, true, false, NOW(), NOW())`
  }
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${institucionId}, ${COORD_ID}, 'coordinacion')`
  miembros = [COORD_ID]
  for (const d of DOCENTES) {
    await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${institucionId}, ${d.id}, 'docente')`
    miembros.push(d.id)
  }

  // 10 cursos: 9 con 6 alumnas (3 materias × 3 docentes) y uno con 2 alumnas.
  let n = 0
  for (const [i, d] of DOCENTES.entries()) {
    for (const [j, materia] of [...MATERIAS, ...(i === 0 ? [MATERIA_CHICA] : [])].entries()) {
      const chico = materia === MATERIA_CHICA
      const [prog] = (await sql`
        INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units)
        VALUES (${d.id}, ${materia}, '{}'::jsonb, ${JSON.stringify([{ name: 'Unidad 1', topics: [{ id: 't', name: 'Tema' }] }])}::jsonb) RETURNING id
      `) as { id: number }[]
      programas.push(Number(prog.id))
      n++
      const [aula] = (await sql`
        INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
        VALUES (${d.id}, ${prog.id}, ${`${j + 1}.º ${'ABC'[i]} CP2 ${String(n).padStart(2, '0')}`}, ${`CP${Math.random().toString(36).slice(2, 6).toUpperCase()}`}, 'open') RETURNING id
      `) as { id: number }[]
      for (const a of chico ? ALUMNAS.slice(0, 2) : ALUMNAS) {
        await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status) VALUES (${aula.id}, ${a.id}, ${a.nombre}, true, 'active')`
      }
    }
  }

  ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 1366, height: 800 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(ctx)
  pagina = await ctx.newPage()
  pagina.on('request', (r) => {
    if (RUTAS_DE_IA.test(r.url())) llamadasDeIA.push(r.url())
  })
  await pagina.route(RUTAS_DE_IA, (ruta) => ruta.abort())
  await entrarConId(pagina, COORD_ID)
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await ctx?.close().catch(() => {})
  const ids = [COORD_ID, ...DOCENTES.map((d) => d.id), ...ALUMNAS.map((a) => a.id)]
  const log = (que: string) => (e: unknown) => console.log(`[cp2] limpieza de ${que}:`, String(e).slice(0, 160))
  await sql`DELETE FROM classrooms WHERE teacher_id = ANY(${DOCENTES.map((d) => d.id)})`.catch(log('cursos'))
  await sql`DELETE FROM teacher_programs WHERE id = ANY(${programas})`.catch(log('materias'))
  await sql`DELETE FROM miembros_institucion WHERE user_id = ANY(${miembros})`.catch(log('membresías'))
  await sql`DELETE FROM users WHERE id = ANY(${ids})`.catch(log('usuarios'))
})

for (const [ancho, alto] of [[1366, 800], [390, 844]] as const) {
  for (const m of ['claro', 'oscuro'] as const) {
    test(`buscar un curso a ${ancho} px en ${m}`, async () => {
      test.setTimeout(120_000)
      await pagina.setViewportSize({ width: ancho, height: alto })
      await pagina.goto('/teacher/institucion')
      await expect(pagina.getByRole('heading', { name: INSTITUCION.coordinacion.cursosTitulo, level: 2 })).toBeVisible({ timeout: 60_000 })
      await modo(pagina, m)

      const buscar = pagina.getByLabel(T.buscar.etiqueta, { exact: true })
      await expect(buscar).toBeVisible()
      await expect(buscar).toHaveAttribute('type', 'search')
      expect((await buscar.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      await expect(pagina.getByText(T.buscar.ayuda)).toBeVisible()
      const total = await filas(pagina).count()
      expect(total).toBeGreaterThanOrEqual(10)
      await expect(pagina.locator('tfoot')).toHaveCount(1)
      const status = pagina.locator('[data-buscar-mostrando]')
      await expect(status).toHaveText('')

      // Por materia: una sola materia «Física CP2» en 3 cursos.
      await buscar.fill('fisica cp2')
      await expect(status).toHaveText(T.buscar.mostrando(3, total))
      await expect(filas(pagina)).toHaveCount(3)
      await expect(pagina.locator('tfoot')).toHaveCount(0)
      await pagina.screenshot({ path: `${DIR}/buscar-${ancho}-${m}.png`, fullPage: true })
      await auditar(pagina, `coordinación con búsqueda ${ancho} ${m}`)

      // El curso chico queda solo y no se destapa: dice lo mismo que sin filtrar.
      await buscar.fill('')
      const fila = pagina.locator('[data-coordinacion] tbody tr[data-curso]', { hasText: 'Geometría Chica CP2' })
      await expect(fila).toHaveCount(1)
      const antes = (await fila.locator('td').allTextContents()).join('|')
      await buscar.fill('geometria chica')
      await expect(status).toHaveText(T.buscar.mostrando(1, total))
      await expect(filas(pagina)).toHaveCount(1)
      expect((await filas(pagina).locator('td').allTextContents()).join('|')).toBe(antes)
      await expect(pagina.locator('tfoot')).toHaveCount(0)
      await expect(pagina.locator('[data-ocultos-conteo], [data-en-rango-conteo]').first()).toBeVisible()

      // Sin resultados y borrar.
      await buscar.fill('zzz')
      await expect(pagina.getByText(T.buscar.ninguno('zzz'))).toBeVisible()
      await pagina.getByRole('button', { name: T.buscar.borrar }).click()
      await expect(buscar).toBeFocused()
      await expect(buscar).toHaveValue('')
      await expect(filas(pagina)).toHaveCount(total)
      await expect(pagina.locator('tfoot')).toHaveCount(1)
      await auditar(pagina, `coordinación sin búsqueda ${ancho} ${m}`)
      await modo(pagina, 'claro')
    })
  }
}

test('ninguna llamada a las rutas de IA', async () => {
  expect(llamadasDeIA).toEqual([])
})
