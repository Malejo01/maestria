/**
 * EQE1.1 en el navegador: la base ya tiene el rol nuevo y la cookie quedó con el viejo. La app se pone al día sola.
 * La cookie vieja se consigue cambiando el rol directo en la base, sin tocar la sesión. Datos `eqe1-`, creados y borrados por el spec.
 *
 *   E2E_BASE=http://localhost:3410 npx playwright test e2e/eqe1-sesion-vieja.spec.ts --workers=1
 */
import { expect, test } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'

test.use({ trace: 'off', screenshot: 'off', video: 'off', baseURL: BASE })

let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let id = ''
test.beforeEach(async ({ context }) => {
  test.setTimeout(300_000)
  sql = await sqlDeStaging()
  id = `eqe1-doc-${Date.now().toString(36)}`
  await crearDocente(sql, { id, nombre: 'eqe1 Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 5 })
  await sinPrimeraVez(context)
})
test.afterEach(async () => {
  await borrarTodo(sql, id, [])
})

const rolDeLaSesion = async (page: import('@playwright/test').Page) => ((await (await page.request.get('/api/auth/session')).json()) as { user?: { role?: string } }).user?.role

test('de docente a alumno y de vuelta: la cookie vieja no deja a la cuenta en la mitad equivocada', async ({ page }) => {
  await entrarConId(page, id)
  await sql`UPDATE users SET role = 'ALUMNO' WHERE id = ${id}`
  expect(await rolDeLaSesion(page)).toBe('DOCENTE')
  await page.goto('/teacher', { timeout: 120_000 })
  await expect(page).toHaveURL(/\/aulas/, { timeout: 60_000 })
  await expect.poll(() => rolDeLaSesion(page)).toBe('ALUMNO')

  await sql`UPDATE users SET role = 'DOCENTE' WHERE id = ${id}`
  // El freno contra bucles deja un intento por minuto y pestaña.
  await page.evaluate(() => sessionStorage.removeItem('maestria:rol-recuperado'))
  await page.goto('/aulas', { timeout: 120_000 })
  await expect(page).toHaveURL(/\/teacher/, { timeout: 60_000 })
  await expect.poll(() => rolDeLaSesion(page)).toBe('DOCENTE')
})

test('una cuenta trabada en «¿Cómo entrás?» llega a su panel sin tocar nada', async ({ page }) => {
  await sql`UPDATE users SET role = NULL, is_onboarded = false WHERE id = ${id}`
  await entrarConId(page, id)
  await sql`UPDATE users SET role = 'DOCENTE', is_onboarded = true WHERE id = ${id}`
  await page.goto('/', { timeout: 120_000 })
  await expect(page).toHaveURL(/\/teacher/, { timeout: 60_000 })
  await expect.poll(() => rolDeLaSesion(page)).toBe('DOCENTE')
})
