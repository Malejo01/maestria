import { expect, test } from '@playwright/test'
import { contenido, entrarConId } from './ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { contexto, institutoConCurso, limpiar, persona, sqlPromesa, UNIDADES } from './l59-ayudas'
import { CONSENTIMIENTO_CURSO_VERSION_TOTALES } from '../lib/cursos-institucion'
import { CURSOS_INSTITUTO } from '../lib/textos'

/**
 * L59 (O2, K8) · Una alumna de un curso cerrado destilda «seguir sumando en los totales» y al recargar sigue destildada.
 * Necesita MAESTRIA_COORDINACION_TOTALES_LINK=1 en el servidor. El curso se cierra con el mismo cambio que `cerrarCurso`.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l59-o2-curso-cerrado.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PREFIJO = `eqa-l59o2-${Date.now().toString(36)}`

test.afterAll(async () => expect(await limpiar(await sqlPromesa, PREFIJO)).toBe(0))

test('O2 · en el curso cerrado la casilla se destilda y queda guardada', async ({ browser }) => {
  test.setTimeout(300_000)
  const sql = await sqlPromesa
  const i = await institutoConCurso(sql, PREFIJO)
  const alumna = `${PREFIJO}-alu`
  await persona(sql, alumna, 'Alumna Ficticia L59', 'ALUMNO')
  const [materia] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal,
      programa_compartido_id, curso_id, compartir_con_profe, compartido_en, consentimiento_version, created_at, updated_at)
    VALUES (${alumna}, ${`Materia Ficticia ${PREFIJO}`}, 'book-open', 'teal', '{}'::jsonb, ${JSON.stringify(UNIDADES)}::jsonb, 'Superior', 'upload', 'active', TRUE,
      ${i.programaId}, ${i.cursoId}, TRUE, NOW() - INTERVAL '1 day', ${CONSENTIMIENTO_CURSO_VERSION_TOTALES}, NOW(), NOW())
    RETURNING id`) as { id: number }[]
  await sql.transaction([
    sql`UPDATE teacher_programs SET curso_id = NULL, compartir_con_profe = FALSE, retirado_en = NOW() WHERE id = ${materia.id}`,
    sql`UPDATE cursos_institucion SET cerrado_el = NOW(), revocado_el = NOW() WHERE id = ${i.cursoId}`,
  ])
  const suma = async () => ((await sql`
    SELECT (t.retirado_en = c.cerrado_el) AS suma FROM teacher_programs t JOIN cursos_institucion c ON c.id = t.curso_cerrado_id WHERE t.id = ${materia.id}`) as { suma: boolean }[])[0]?.suma
  expect(await suma(), 'la siembra deja la materia sumando').toBe(true)

  const ctx = await contexto(browser)
  try {
    const page = await ctx.newPage()
    page.setDefaultTimeout(60_000)
    await entrarConId(page, alumna)
    await page.goto(`/autodidacta/${materia.id}`, { timeout: 120_000 })
    await esperarHidratacion(page)
    const t = CURSOS_INSTITUTO.cerrado
    await expect(contenido(page).getByText(t.titulo)).toBeVisible({ timeout: 120_000 })
    const casilla = contenido(page).getByRole('checkbox', { name: t.totales.casilla })
    await expect(casilla).toBeChecked()
    await casilla.click()
    await expect(contenido(page).getByText(t.totales.noSuma)).toBeVisible({ timeout: 60_000 })
    await expect(casilla).not.toBeChecked()
    expect(await suma()).toBe(false)

    await page.reload({ timeout: 120_000 })
    await expect(casilla).not.toBeChecked({ timeout: 120_000 })
    await expect(contenido(page).getByText(t.totales.noSuma)).toBeVisible()
  } finally {
    await ctx.close()
  }
})
