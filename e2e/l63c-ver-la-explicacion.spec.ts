import { expect, test } from '@playwright/test'
import { sqlDeStaging } from './ayudas'
import { BASE, crearGrupoConTarea, HAY_STAGING, invitadoEnElGrupo, limpiar, MOTIVO_SIN_STAGING, saltearPrimeraVez, type Grupo } from './az-ayudas'
import { MOTOR_DEL_CUESTIONARIO as T, VEREDICTO } from '../lib/textos'

/**
 * L63 · En una tarea con gráfico la devolución queda debajo de la barra: la barra ofrece «Ver la explicación», que baja hasta ella.
 * Datos «E2E AZ», creados y borrados acá. Sin IA.
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l63c-ver-la-explicacion.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.use({ baseURL: BASE, trace: 'off' })

const SUFIJO = `${Date.now().toString(36)}l63g`
let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let grupo: Grupo
const alumnos: Awaited<ReturnType<typeof invitadoEnElGrupo>>[] = []

test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000)
  sql = await sqlDeStaging()
  grupo = await crearGrupoConTarea(browser, sql, SUFIJO)
  const grafico = { expresiones: ['2 + sqrt(x + 4)'], dominio: [-5, 8] }
  const [quiz] = (await sql`SELECT id, questions FROM teacher_quizzes WHERE user_id = ${grupo.docenteId}`) as { id: number; questions: Record<string, unknown>[] }[]
  await sql`UPDATE teacher_quizzes SET questions = ${JSON.stringify(quiz.questions.map((q) => ({ ...q, grafico })))}::jsonb WHERE id = ${quiz.id}`
})
test.afterAll(async () => {
  await limpiar(sql, grupo?.docenteId ?? `stg-az-docente-${SUFIJO}`, alumnos.map((a) => a.id), [grupo?.docente, ...alumnos.map((a) => a.contexto)].filter((c) => c !== undefined))
})

for (const [ancho, alto] of [[390, 844], [1280, 800]]) {
  test(`a ${ancho} px, «Ver la explicación» baja hasta la devolución y se va`, async () => {
    test.setTimeout(180_000)
    const alumno = await invitadoEnElGrupo(grupo.docente.browser()!, grupo.codigo, `Lucía Prueba AZ ${ancho}`)
    alumnos.push(alumno)
    const page = await alumno.contexto.newPage()
    await page.setViewportSize({ width: ancho, height: alto })
    await page.goto('/aulas')
    await saltearPrimeraVez(page)
    await page.getByRole('button', { name: 'Empezar tarea' }).first().click()
    await expect(page.getByRole('main').locator('[data-grafico]').first()).toBeVisible({ timeout: 60_000 })
    const ver = page.getByRole('button', { name: T.verLaExplicacion })
    await expect(ver).toHaveCount(0)
    await page.getByRole('radio').filter({ hasText: /acertada/ }).first().click()
    await page.getByRole('button', { name: /^Verificar/ }).click()
    await expect(ver).toBeVisible({ timeout: 90_000 })
    // El mismo texto está en la región viva (solo para el lector) y en la línea de la barra.
    const veredicto = page.getByText(VEREDICTO.correcto, { exact: true })
    await expect(veredicto).toHaveCount(2)
    await expect(veredicto.last()).toBeInViewport()
    await ver.click()
    await expect(ver).toHaveCount(0)
    await expect(veredicto).toHaveCount(1)

    const titulo = page.getByRole('heading', { name: T.correcto })
    await expect(titulo).toBeFocused()
    const caja = (await titulo.boundingBox())!
    // El título termina antes del botón principal de la barra: no quedó tapado.
    const siguiente = (await page.getByRole('button', { name: new RegExp(`^${T.siguiente}`) }).boundingBox())!
    expect(caja.y).toBeGreaterThan(0)
    expect(caja.y + caja.height).toBeLessThanOrEqual(siguiente.y)
  })
}
