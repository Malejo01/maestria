import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { BASE } from './base'
import { AUTODIDACTA } from '../lib/textos'

/**
 * COM6a · «¿Cómo te fue?» guarda la respuesta (migración 082), con una cuenta `stg-com6-…` y SIN IA (USD 0).
 *
 *   1. La cuenta tiene una materia personal con el examen ayer: aparece «¿Cómo te fue?» con los tres botones.
 *   2. «No aprobé» guarda `no_aprobe` (consulta de solo lectura de este spec) y abre la fecha nueva.
 *   3. Contestar otra vez el mismo turno deja UNA sola fila (el segundo POST cambia la respuesta).
 *   4. `ai_usage_log` no tiene filas de la cuenta: la IA en 0.
 *   5. axe sin serious ni critical, a 390.
 *   6. Limpieza por id antes de contar filas: la cuenta y todo lo suyo se borran.
 *
 * Antes de correr, en staging: `npx tsx scripts/run-migration-082.ts --env=staging`, y el servidor de staging (`npm run dev:staging`).
 *
 *   E2E_BASE=http://localhost:3000 npx playwright test e2e/com6a-como-te-fue.spec.ts --workers=1 --retries=0
 */
test.describe.configure({ mode: 'serial' })

const SUFIJO = Date.now().toString(36)
const USUARIO = `stg-com6-${SUFIJO}`
const UNIDADES = [{ id: 'u-1', name: 'Unidad 1: Límites', topics: [{ id: 'u-1-t-1', name: 'Límite finito' }, { id: 'u-1-t-2', name: 'Continuidad' }] }]
const GRAVES = new Set(['serious', 'critical'])

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>
let sql: Sql
let materiaId = 0
let hayLa082 = false

async function limpiar() {
  if (!sql) return
  const filas = (await sql`SELECT id FROM users WHERE id = ${USUARIO}`) as { id: string }[]
  for (const { id } of filas) {
    await sql`DELETE FROM resultados_de_examen WHERE user_id = ${id}`.catch(() => undefined)
    await sql`DELETE FROM ai_usage_log WHERE user_id = ${id}`.catch(() => undefined)
    await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${id}`.catch(() => undefined)
    await sql`DELETE FROM teacher_programs WHERE user_id = ${id} AND personal = TRUE`.catch(() => undefined)
    await sql`DELETE FROM users WHERE id = ${id}`.catch(() => undefined)
  }
}

const respuestasDeLaMateria = async () =>
  (await sql`SELECT resultado, turno FROM resultados_de_examen WHERE user_id = ${USUARIO} AND materia_id = ${materiaId}`) as { resultado: string; turno: string }[]

test.beforeAll(async () => {
  sql = await sqlDeStaging()
  // Limpieza por id ANTES de contar filas: una corrida anterior cortada no puede contaminar el conteo.
  await limpiar()
  hayLa082 = Boolean(((await sql`SELECT to_regclass('resultados_de_examen') AS tabla`) as { tabla: string | null }[])[0]?.tabla)
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at) VALUES (${USUARIO}, ${`${USUARIO}@staging.invalid`}, 'Alumna Ficticia COM6', 'ALUMNO', true, NOW(), NOW())`
  const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })
  const [m] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal, fecha_examen, created_at, updated_at)
    VALUES (${USUARIO}, ${`Análisis Ficticio ${SUFIJO}`}, 'book-open', 'teal', ${JSON.stringify({ level: 'Superior' })}::jsonb, ${JSON.stringify(UNIDADES)}::jsonb, 'Superior', 'upload', 'active', TRUE,
            ${hoy}::date - 1, NOW(), NOW())
    RETURNING id
  `) as { id: number }[]
  materiaId = Number(m.id)
})

test.afterAll(async () => {
  await limpiar()
})

test('COM6a · «No aprobé» guarda la respuesta y abre la fecha nueva (a 390, sin IA)', async ({ browser }) => {
  test.skip(!hayLa082, 'Falta la 082 en staging: npx tsx scripts/run-migration-082.ts --env=staging')
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', reducedMotion: 'reduce' })
  const page = await contexto.newPage()
  try {
    await entrarConId(page, USUARIO)
    await page.goto(`/autodidacta/${materiaId}`)
    const comoTeFue = contenido(page).locator('[data-como-te-fue]')
    await expect(comoTeFue.getByRole('heading', { name: AUTODIDACTA.comoTeFue.titulo })).toBeVisible({ timeout: 30_000 })
    for (const boton of [AUTODIDACTA.comoTeFue.aprobe, AUTODIDACTA.comoTeFue.noAprobe, AUTODIDACTA.comoTeFue.todaviaNoRendi]) {
      await expect(comoTeFue.getByRole('button', { name: boton, exact: true })).toBeVisible()
    }
    expect(await respuestasDeLaMateria(), 'sin contestar no hay fila').toEqual([])

    await comoTeFue.getByRole('button', { name: AUTODIDACTA.comoTeFue.noAprobe, exact: true }).click()
    await expect(comoTeFue.getByText(AUTODIDACTA.comoTeFue.fechaNueva)).toBeVisible({ timeout: 30_000 })
    const filas = await respuestasDeLaMateria()
    expect(filas.map((f) => f.resultado)).toEqual(['no_aprobe'])
    expect(filas[0].turno, 'el turno de una cuenta es la fecha del examen').toMatch(/^\d{4}-\d{2}-\d{2}$/)

    // Contestar otra vez el mismo turno cambia la respuesta: una sola fila.
    const segunda = await page.request.post(`/api/autodidacta/${materiaId}/como-te-fue`, { data: { resultado: 'no_rendi' } })
    expect(segunda.status()).toBe(200)
    expect((await respuestasDeLaMateria()).map((f) => f.resultado)).toEqual(['no_rendi'])
    const rara = await page.request.post(`/api/autodidacta/${materiaId}/como-te-fue`, { data: { resultado: 'aprobado' } })
    expect(rara.status()).toBe(400)

    const graves = (await new AxeBuilder({ page }).analyze()).violations.filter((v) => GRAVES.has(v.impact ?? ''))
    expect(graves.map((v) => `${v.id}: ${v.help}`)).toEqual([])

    const [{ n }] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id = ${USUARIO}`) as unknown as { n: number }[]
    expect(n, 'la IA en 0').toBe(0)
  } finally {
    await contexto.close()
  }
})
