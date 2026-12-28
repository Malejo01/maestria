import { expect, test } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'

/**
 * AN3 · El inicio del docente a 390 × 844: los cuatro accesos grandes se ven
 * sin scroll y «Armar tarea» (antes «Generar», L27) lleva a armar una tarea. La IA no se llama.
 *
 * Docente propio y fijo de staging (`stg-an3-docente`, @staging.invalid), se
 * borra y se vuelve a armar al empezar y se borra al terminar (idempotente).
 *
 * [BLOQUEADO EN EL CI DE GITHUB] Necesita `npm run dev:staging`:
 *   npx playwright test e2e/an3-inicio.spec.ts
 */
const DOCENTE_ID = 'stg-an3-docente'

test.use({ viewport: { width: 390, height: 844 } })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>
let sql: Sql

async function limpiar() {
  await sql`DELETE FROM teacher_programs WHERE user_id = ${DOCENTE_ID}`
  await sql`DELETE FROM users WHERE id = ${DOCENTE_ID}`
}

test.beforeAll(async () => {
  sql = await sqlDeStaging()
  await limpiar()
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba AN3', 'DOCENTE', true, 'curso', NOW(), NOW())
  `
  // C495 · Los accesos solo están con una materia: sin ninguna va un solo camino (e2e/l35-la-docente.spec.ts).
  await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units, nivel, grado)
    VALUES (${DOCENTE_ID}, 'Materia Prueba AN3', '{}'::jsonb,
            ${JSON.stringify([{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema de prueba' }] }])}::jsonb, 'Secundario', '3er Año')
  `
})
test.afterAll(limpiar)

test('AN3 · cuatro accesos sin scroll a 390 × 844 y «Armar tarea» lleva a armar una tarea', async ({ page }) => {
  // Si algo dispara la generación, no gasta: responde vacío y el spec no la espera.
  let generaciones = 0
  await page.route('**/api/generate-quiz', async (ruta) => {
    generaciones++
    await ruta.fulfill({ json: { questions: [] } })
  })
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (boton) => boton.click())
  await page.goto('/')
  await entrarConId(page, DOCENTE_ID)
  await page.goto('/teacher')

  const accesos = page.locator('[data-accesos-grandes]')
  await expect(accesos).toBeVisible({ timeout: 60_000 })
  const generar = accesos.getByRole('link', { name: 'Armar tarea' })
  // EQB29.2: con modalidad curso el segundo acceso es «Crear curso».
  const nombres = ['Armar tarea', 'Crear curso', 'Mis tareas', /^Mis (alumnos|cursos)$/]
  const viewport = page.viewportSize()!

  for (const nombre of nombres) {
    const acceso = accesos.getByRole('link', { name: nombre })
    await expect(acceso).toBeVisible()
    const caja = await acceso.boundingBox()
    expect(caja, `sin caja: ${String(nombre)}`).not.toBeNull()
    expect(caja!.x).toBeGreaterThanOrEqual(0)
    expect(caja!.y).toBeGreaterThanOrEqual(0)
    expect(caja!.x + caja!.width, `«${String(nombre)}» se sale a la derecha`).toBeLessThanOrEqual(viewport.width)
    expect(caja!.y + caja!.height, `«${String(nombre)}» queda debajo del pliegue`).toBeLessThanOrEqual(viewport.height)
    expect(caja!.height, 'botones grandes').toBeGreaterThanOrEqual(56)
  }
  expect(await page.evaluate(() => window.scrollY), 'la prueba no scrolleó').toBe(0)

  await generar.click()
  await expect(page).toHaveURL(/seccion=tareas/)
  // Es la pestaña «Armar» de Tareas: con una sola materia ya viene elegida.
  await expect(page.getByRole('navigation', { name: 'Tareas' }).getByRole('button', { name: 'Armar' })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('heading', { name: 'Armar la tarea', level: 1 })).toBeVisible()
  expect(generaciones, 'llegar a armar no genera').toBe(0)
})
