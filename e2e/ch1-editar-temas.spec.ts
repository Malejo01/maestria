import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { abrirAjustes, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { AUTODIDACTA } from '../lib/textos'
import { BASE } from './base'

/**
 * CH1 · «Editar los temas» de una materia ya creada (docs/tandas/tanda-ch-2026-12-20.md). Sin IA: todo se siembra por SQL.
 *
 *   - Una materia propia de 3 unidades con un tema basura («Instituto Ficticio de Prueba») y un resultado sobre él.
 *   - Se quita: por SQL no está en `units` y sí en `pedagogy_profile.temasQuitados`; el resultado sigue en la base.
 *   - Se vuelve a poner: queda en su lugar (unidad y posición).
 *   - Una materia de un programa compartido no muestra el botón (y el PATCH da 409).
 *
 * Datos «stg-ch1-…» / @staging.invalid, borrados al final. Hace falta `npm run dev:staging` (o :3100).
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/ch1-editar-temas.spec.ts --workers=1
 */
const VIEWPORT = { width: 390, height: 844 }
const SUFIJO = Date.now().toString(36)
const PREF = 'stg-ch1-'
const ALUMNO_ID = `${PREF}alumno-${SUFIJO}`
const SLUG = `${PREF}programa-${SUFIJO}`
const BASURA = 'Instituto Ficticio de Prueba'
const UNIDADES = [
  { id: 'u-1', name: 'Unidad 1: La perspectiva antropológica', topics: [{ id: 'u-1-t-1', name: 'El concepto de cultura' }, { id: 'u-1-t-2', name: BASURA }, { id: 'u-1-t-3', name: 'Relativismo cultural' }] },
  { id: 'u-2', name: 'Unidad 2: Parentesco y rituales', topics: [{ id: 'u-2-t-1', name: 'Familia y parentesco' }] },
  { id: 'u-3', name: 'Unidad 3: Trabajo de campo', topics: [{ id: 'u-3-t-1', name: 'La observación participante' }] },
]

test.use({ viewport: VIEWPORT, locale: 'es-AR' })
test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let contexto: BrowserContext
let page: Page
let materiaPropia = 0
let materiaCompartida = 0

type Unidad = { id: string; topics: { id: string; name: string }[] }
const leerUnidades = async () => {
  const sql = await sqlPromesa
  const [f] = (await sql`SELECT units, pedagogy_profile FROM teacher_programs WHERE id = ${materiaPropia}`) as { units: Unidad[]; pedagogy_profile: { temasQuitados?: { tema: { name: string }; unidad: { id: string } }[] } }[]
  return f
}

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ALUMNO_ID}, ${`${ALUMNO_ID}@staging.invalid`}, 'Alumno Prueba CH1', 'ALUMNO', true, NOW(), NOW())
  `
  const [p] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el)
    VALUES (${SLUG}, ${`Antropología Ficticia ${SUFIJO}`}, 'Carrera Ficticia', 1, 'Superior', ${JSON.stringify(UNIDADES)}::jsonb, 'publicado', ${PREF}, NOW())
    RETURNING id
  `) as { id: number }[]
  const insertar = async (nombre: string, programaId: number | null) =>
    Number(
      ((await sql`
        INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal, fecha_examen, programa_compartido_id, created_at, updated_at)
        VALUES (${ALUMNO_ID}, ${nombre}, 'book-open', 'teal', ${JSON.stringify({ level: 'Superior' })}::jsonb, ${JSON.stringify(UNIDADES)}::jsonb, 'Superior', 'upload', 'active', TRUE, CURRENT_DATE + 20, ${programaId}, NOW(), NOW())
        RETURNING id
      `) as { id: number }[])[0].id,
    )
  materiaPropia = await insertar(`E2E CH1 · Propia ${SUFIJO}`, null)
  materiaCompartida = await insertar(`E2E CH1 · Compartida ${SUFIJO}`, Number(p.id))
  await sql`
    INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema)
    VALUES (${ALUMNO_ID}, ${materiaPropia}, 'diagnostico', ${JSON.stringify([{ tema: BASURA, correctas: 1, total: 2 }, { tema: 'El concepto de cultura', correctas: 2, total: 2 }])}::jsonb)
  `
  contexto = await browser.newContext({ baseURL: BASE, viewport: VIEWPORT, locale: 'es-AR' })
  await sinPrimeraVez(contexto)
  page = await contexto.newPage()
  await entrarConId(page, ALUMNO_ID)
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await contexto?.close().catch((e) => console.warn('[ch1] no se pudo cerrar el contexto:', e))
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${ALUMNO_ID}`.catch((e) => console.warn('[ch1] limpieza de resultados:', e))
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ALUMNO_ID}`.catch((e) => console.warn('[ch1] limpieza de materias:', e))
  await sql`DELETE FROM programas_compartidos WHERE creado_por = ${PREF}`.catch((e) => console.warn('[ch1] limpieza del programa:', e))
  await sql`DELETE FROM users WHERE id = ${ALUMNO_ID}`.catch((e) => console.warn('[ch1] limpieza del usuario:', e))
})

test('CH1 · se quita el tema basura, queda guardado para volver a ponerlo y los resultados no se borran', async () => {
  test.setTimeout(120_000)
  await page.goto(`/autodidacta/${materiaPropia}`)
  await abrirAjustes(page)
  await page.getByRole('button', { name: AUTODIDACTA.editarTemas.boton }).click()
  await expect(page.getByText(AUTODIDACTA.editarTemas.aviso)).toBeVisible()

  const casilla = page.getByRole('checkbox', { name: BASURA })
  await expect(casilla).toBeChecked()
  await expect(page.getByText(AUTODIDACTA.editarTemas.quedan(3, 5))).toBeVisible()
  for (const c of await page.getByRole('checkbox').all()) {
    const caja = await c.locator('xpath=ancestor::label').boundingBox()
    expect(caja?.height ?? 0).toBeGreaterThanOrEqual(44)
  }
  await casilla.uncheck()
  await expect(page.getByText(AUTODIDACTA.editarTemas.quedan(3, 4))).toBeVisible()
  await page.getByRole('button', { name: AUTODIDACTA.editarTemas.guardar }).click()
  await expect(page.getByText(AUTODIDACTA.editarTemas.guardado)).toBeVisible({ timeout: 30_000 })

  const f = await leerUnidades()
  expect(JSON.stringify(f.units)).not.toContain(BASURA)
  expect(f.pedagogy_profile.temasQuitados?.map((q) => q.tema.name)).toEqual([BASURA])
  const sql = await sqlPromesa
  const [{ n }] = (await sql`SELECT COUNT(*)::int AS n FROM autodidacta_resultados WHERE user_id = ${ALUMNO_ID} AND program_id = ${materiaPropia}`) as { n: number }[]
  expect(n).toBe(1)
})

test('CH1 · se vuelve a poner: aparece marcado con «Quitado» y vuelve a su unidad y posición', async () => {
  test.setTimeout(120_000)
  await page.goto(`/autodidacta/${materiaPropia}`)
  await abrirAjustes(page)
  await page.getByRole('button', { name: AUTODIDACTA.editarTemas.boton }).click()
  const casilla = page.getByRole('checkbox', { name: new RegExp(`^${BASURA}`) })
  await expect(casilla).not.toBeChecked()
  await expect(casilla.locator('xpath=ancestor::label').getByText(AUTODIDACTA.editarTemas.quitado)).toBeVisible()
  await casilla.check()
  await page.getByRole('button', { name: AUTODIDACTA.editarTemas.guardar }).click()
  await expect(page.getByText(AUTODIDACTA.editarTemas.guardado)).toBeVisible({ timeout: 30_000 })

  const f = await leerUnidades()
  expect(f.units[0].topics.map((t) => t.name)).toEqual(['El concepto de cultura', BASURA, 'Relativismo cultural'])
  expect(f.pedagogy_profile.temasQuitados ?? []).toEqual([])
})

test('CH1 · una materia de un programa compartido no muestra el botón y el servidor la rechaza', async () => {
  test.setTimeout(120_000)
  await page.goto(`/autodidacta/${materiaCompartida}`)
  await abrirAjustes(page)
  await expect(page.getByRole('button', { name: AUTODIDACTA.cambiarNombre })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: AUTODIDACTA.editarTemas.boton })).toHaveCount(0)
  const estado = await page.evaluate(async (id) => {
    const r = await fetch(`/api/autodidacta/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ temas: ['u-1-t-1'] }) })
    return r.status
  }, materiaCompartida)
  expect(estado).toBe(409)
})
