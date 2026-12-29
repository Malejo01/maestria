import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { BASE } from './base'
import { etiquetaDeTabla, OPINIONES_ADMIN as T } from '../lib/textos'

/**
 * L42 · El resto del admin (docs/tandas/tanda-l42-el-resto-del-admin-2026-12-28.md): C543 y C546 en /admin/opiniones, a 390 y 1280.
 * Sin IA: todo sembrado por SQL.
 *
 * Datos ficticios `eqa-l42-` / @example.com; se borran en el `afterAll` y se comprueba que no queda nada.
 * El admin es `stg-admin-qa` (ADMIN_EMAILS del servidor). Sobre datos ajenos solo lee.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l42-el-resto-del-admin.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PREFIJO = 'eqa-l42-'
const SUFIJO = Date.now().toString(36)
const ADMIN_ID = process.env.BV_ADMIN_ID ?? 'stg-admin-qa'
const LARGA = `https://ejemplo.test/${'x'.repeat(300)}`

const sqlPromesa = sqlDeStaging()
type Sql = Awaited<typeof sqlPromesa>
const contextos: BrowserContext[] = []

async function limpiar(sql: Sql) {
  // Las materias y las opiniones caen en cascada con la persona.
  await sql`DELETE FROM users WHERE id LIKE ${`${PREFIJO}%`}`
}

test.beforeAll(async () => {
  const sql = await sqlPromesa
  await limpiar(sql)
  const alumna = `${PREFIJO}${SUFIJO}`
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
            VALUES (${alumna}, ${`${alumna}@example.com`}, 'Alumna Prueba L42', 'ALUMNO', true, NOW(), NOW())`
  // Con `creada_el` un minuto adelante: el comentario largo es el primero de la lista aunque haya otras opiniones.
  const [materia] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units, personal, status)
    VALUES (${alumna}, ${`eqa-l42- Materia ficticia ${SUFIJO}`}, '{}'::jsonb, '[]'::jsonb, TRUE, 'active')
    RETURNING id
  `) as { id: number }[]
  await sql`INSERT INTO opiniones_materia (user_id, materia_id, momento, puntaje, recomendaria, comentario, creada_el)
            VALUES (${alumna}, ${Number(materia.id)}, 'segunda_practica', 4, 'si', ${LARGA}, NOW() + INTERVAL '1 minute')`
})

test.afterAll(async () => {
  for (const c of contextos) await c.close().catch(() => {})
  const sql = await sqlPromesa
  await limpiar(sql)
  const [q] = (await sql`SELECT COUNT(*)::int AS n FROM users WHERE id LIKE ${`${PREFIJO}%`}`) as { n: number }[]
  expect(q.n, 'no quedan filas de prueba').toBe(0)
})

for (const ancho of [390, 1280]) {
  test(`C543 y C546 · ${ancho} · Opiniones sin landmark-unique y sin scroll horizontal con un comentario largo`, async ({ browser }) => {
    test.setTimeout(180_000)
    const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: ancho === 390 ? 844 : 800 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
    contextos.push(contexto)
    await sinPrimeraVez(contexto)
    const page = await contexto.newPage()
    await entrarConId(page, ADMIN_ID)
    const respuesta = await page.goto('/admin/opiniones', { timeout: 120_000 })
    expect(respuesta?.status()).toBe(200)
    await esperarHidratacion(page)
    await expect(contenido(page).getByText(LARGA)).toBeVisible()
    await expect(contenido(page).getByRole('region', { name: etiquetaDeTabla(T.porMateria) })).toBeVisible()

    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'scroll horizontal').toBeLessThanOrEqual(0)
    const { violations } = await new AxeBuilder({ page }).withRules(['landmark-unique']).exclude('nextjs-portal').analyze()
    expect(violations.flatMap((v) => v.nodes.map((n) => n.target.join(' '))), 'landmark-unique').toEqual([])
  })
}
