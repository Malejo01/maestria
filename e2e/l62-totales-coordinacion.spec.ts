import { randomBytes } from 'node:crypto'
import { expect, test, type Browser } from '@playwright/test'
import { contenido, entrarConId } from './ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { contexto, institutoConCurso, limpiar, persona, sqlPromesa, UNIDADES, type Sql } from './l59-ayudas'
import { CONSENTIMIENTO_CURSO_VERSION_TOTALES } from '../lib/cursos-institucion'
import { hashDelToken } from '../lib/instituciones'
import { INSTITUCION } from '../lib/textos'

/**
 * L62 · Los totales de los cursos con link, con el servidor PRENDIDO: sin cursos, con un curso donde nadie compartió y con tres
 * cursos donde comparten cinco en cada uno. En los tres, ningún alumno (nombre ni mail) aparece en el HTML de la coordinación.
 *
 * Datos ficticios `eqa-e2e-tot` / @staging.invalid; se borran en el `afterAll` y se comprueba que no queda nadie. Sin IA.
 *
 *   E2E_BASE=http://localhost:3100 E2E_TOTALES_LINK=1 npx playwright test e2e/l62-totales-coordinacion.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.skip(process.env.E2E_TOTALES_LINK !== '1', 'Pide un servidor con MAESTRIA_COORDINACION_TOTALES_LINK=1 y E2E_TOTALES_LINK=1.')

const PREFIJO = `eqa-e2e-tot-${Date.now().toString(36)}`
/** Todo nombre de alumno sembrado empieza así: si la marca está en el HTML, se filtró alguno. */
const MARCA = 'Zoraida Ficticia'
const t = INSTITUCION.coordinacion.totalesDeLink

test.afterAll(async () => expect(await limpiar(await sqlPromesa, PREFIJO)).toBe(0))

/** Un alumno con su materia personal; con `curso`, anotado en él (compartiendo o no). */
async function alumno(sql: Sql, id: string, curso?: { cursoId: number; programaId: number; comparte: boolean }) {
  await persona(sql, id, `${MARCA} ${id}`, 'ALUMNO')
  const comparte = curso?.comparte ?? false
  const [materia] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal,
      programa_compartido_id, curso_id, compartir_con_profe, compartido_en, consentimiento_version, created_at, updated_at)
    VALUES (${id}, 'Materia Ficticia', 'book-open', 'teal', '{}'::jsonb, ${JSON.stringify(UNIDADES)}::jsonb, 'Superior', 'upload', 'active', TRUE,
      ${curso?.programaId ?? null}, ${curso?.cursoId ?? null}, ${comparte}, ${comparte ? new Date().toISOString() : null},
      ${comparte ? CONSENTIMIENTO_CURSO_VERSION_TOTALES : null}, NOW(), NOW())
    RETURNING id`) as { id: number }[]
  return Number(materia.id)
}

/** La pantalla de la coordinación: comprueba que nadie aparece en el HTML (con lo que viaja para hidratar) y devuelve el bloque. */
async function mirar(browser: Browser, coord: string, base: string, mirarTotales: (bloque: ReturnType<typeof contenido>) => Promise<void>) {
  const ctx = await contexto(browser)
  try {
    const page = await ctx.newPage()
    page.setDefaultTimeout(60_000)
    await entrarConId(page, coord)
    await page.goto('/teacher/institucion', { timeout: 120_000 })
    await esperarHidratacion(page)
    const bloque = contenido(page).locator('[data-totales-de-link]')
    await expect(bloque.getByRole('heading', { name: t.titulo, exact: true })).toBeVisible()
    await mirarTotales(bloque)
    const html = await page.content()
    expect(html, 'nombre de un alumno en el HTML').not.toContain(MARCA)
    expect(html, 'mail o id de un alumno en el HTML').not.toContain(`${base}-al`)
  } finally {
    await ctx.close()
  }
}

test('sin cursos: dice cómo aparecen los totales y qué hace cada docente', async ({ browser }) => {
  test.setTimeout(300_000)
  const sql = await sqlPromesa
  const base = `${PREFIJO}-0`
  const i = await institutoConCurso(sql, base)
  await sql`DELETE FROM cursos_institucion WHERE id = ${i.cursoId}`
  await alumno(sql, `${base}-al1`)

  await mirar(browser, i.coord, base, async (bloque) => {
    await expect(bloque.getByText(t.abiertos(0), { exact: true })).toBeVisible()
    await expect(bloque.getByText(t.vacio, { exact: true })).toBeVisible()
    await expect(bloque.getByText(t.comoAparecen(3, 5), { exact: true })).toBeVisible()
    await expect(bloque.getByText(t.sinCursos, { exact: true })).toBeVisible()
    await expect(bloque.locator('dl')).toHaveCount(0)
  })
})

test('un curso con link donde nadie compartió: sin totales, y ya no pide crear el curso', async ({ browser }) => {
  test.setTimeout(300_000)
  const sql = await sqlPromesa
  const base = `${PREFIJO}-1`
  const i = await institutoConCurso(sql, base)
  for (let n = 1; n <= 5; n++) await alumno(sql, `${base}-al${n}`, { cursoId: i.cursoId, programaId: i.programaId, comparte: false })

  await mirar(browser, i.coord, base, async (bloque) => {
    await expect(bloque.getByText(t.abiertos(1), { exact: true })).toBeVisible()
    await expect(bloque.getByText(t.vacio, { exact: true })).toBeVisible()
    await expect(bloque.getByText(t.comoAparecen(3, 5), { exact: true })).toBeVisible()
    // Solo va con cero cursos abiertos: acá el curso ya existe.
    await expect(bloque.getByText(t.sinCursos, { exact: true })).toHaveCount(0)
    await expect(bloque.locator('dl')).toHaveCount(0)
  })
})

test('tres cursos con cinco que comparten en cada uno: salen los totales', async ({ browser }) => {
  test.setTimeout(300_000)
  const sql = await sqlPromesa
  const base = `${PREFIJO}-3`
  const i = await institutoConCurso(sql, base)
  const cursos = [i.cursoId]
  for (const n of [2, 3]) {
    const [c] = (await sql`
      INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre, token_hash, vence_el)
      VALUES (${i.institucionId}, ${i.docente}, ${i.programaId}, ${`Curso Ficticio ${base} ${n}`}, ${hashDelToken(randomBytes(32).toString('base64url'))}, NOW() + INTERVAL '60 days')
      RETURNING id`) as { id: number }[]
    cursos.push(Number(c.id))
  }
  let n = 0
  for (const cursoId of cursos) {
    for (let j = 0; j < 5; j++) {
      const id = `${base}-al${++n}`
      const materia = await alumno(sql, id, { cursoId, programaId: i.programaId, comparte: true })
      await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, nota) VALUES (${id}, ${materia}, 'practica', '[]'::jsonb, 7)`
    }
  }

  await mirar(browser, i.coord, base, async (bloque) => {
    await expect(bloque.getByText(t.abiertos(3), { exact: true })).toBeVisible()
    const valorDe = (rotulo: string) => bloque.locator('dt', { hasText: rotulo }).locator('xpath=following-sibling::dd')
    await expect(valorDe(t.alumnos)).toHaveText('15')
    await expect(valorDe(t.practicas)).toHaveText('15')
    await expect(valorDe(t.promedio)).toHaveText(t.nota('7'))
    await expect(bloque.getByText(t.vacio, { exact: true })).toHaveCount(0)
  })
})
