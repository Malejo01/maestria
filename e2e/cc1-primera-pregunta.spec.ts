import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { sqlDeStaging } from './ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { llegarA } from './portal-ayudas'

/**
 * CC1 · Medición con IA real: de tocar «Empezar» a la primera pregunta (portal sin cuenta, 390 × 844, táctil).
 * Solo corre con CC1_IA_REAL=1 (gasta: ~USD 0,02 por corrida). Sin TP. Invitados `stg-cc1-<n>`, borrados al final.
 *   CC1_IA_REAL=1 E2E_BASE=http://localhost:3000 npx playwright test e2e/cc1-primera-pregunta.spec.ts --workers=1
 * Escribe CC1_SALIDA (json) con los ms de cada corrida y el gasto leído antes de borrar.
 */
test.skip(!process.env.CC1_IA_REAL, 'CC1 gasta IA real: CC1_IA_REAL=1')
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const SLUG = 'instituto-demo'
const REPS = Number(process.env.CC1_REPS ?? 3)
const medidas: { n: number; empezarAPrimera_ms: number; tipo: string }[] = []
const nombres: string[] = []
let sql: Awaited<ReturnType<typeof sqlDeStaging>> | undefined

test.beforeAll(async () => { sql = await sqlDeStaging().catch(() => undefined) })

test.afterAll(async () => {
  let gasto: unknown = null
  if (sql && nombres.length) {
    try {
      gasto = (await sql`SELECT COUNT(*)::int AS filas, COALESCE(SUM(l.estimated_cost_usd),0)::float AS usd, COUNT(*) FILTER (WHERE l.model ILIKE '%gemini%' OR l.model ILIKE '%google%')::int AS gemini
        FROM ai_usage_log l JOIN users u ON u.id = l.user_id WHERE u.is_guest = TRUE AND u.name = ANY(${nombres})`)[0]
    } catch (e) { gasto = String(e).slice(0, 100) }
    for (const nombre of nombres) {
      const filas = (await sql`SELECT id FROM users WHERE name = ${nombre} AND is_guest = TRUE`) as { id: string }[]
      for (const { id } of filas) {
        await sql`DELETE FROM teacher_programs WHERE user_id = ${id} AND personal = TRUE`.catch(() => undefined)
        await sql`DELETE FROM users WHERE id = ${id} AND is_guest = TRUE`.catch(() => undefined)
      }
    }
  }
  const sorted = medidas.map((m) => m.empezarAPrimera_ms).sort((a, b) => a - b)
  const mediana = sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : null
  const salida = { fecha: new Date().toISOString(), medidas, mediana_ms: mediana, gasto }
  const ruta = process.env.CC1_SALIDA
  if (ruta) { mkdirSync(ruta.replace(/[\\/][^\\/]*$/, ''), { recursive: true }); writeFileSync(ruta, JSON.stringify(salida, null, 2)) }
  console.log(`[cc1] ${JSON.stringify(salida)}`)
})

for (let n = 1; n <= REPS; n++) {
  test(`CC1 · corrida ${n}: «Empezar» a la primera pregunta`, async ({ browser }) => {
    test.setTimeout(5 * 60_000)
    const nombre = `stg-cc1-${Date.now().toString(36)}-${n}`
    nombres.push(nombre)
    const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
    try {
      const p = await ctx.newPage()
      const r = await p.goto(`/i/${SLUG}`)
      expect(r?.status()).toBe(200)
      await esperarHidratacion(p)
      await p.getByRole('button', { name: /Profesorado de Matemática/ }).waitFor({ state: 'visible', timeout: 60_000 })
      await llegarA(p, 'Análisis Matemático I', { carreras: ['Profesorado de Matemática (ficticio)'], tocar: (l) => l.tap() })
      await p.getByRole('button', { name: /^Análisis Matemático I/ }).tap()
      const dialogo = p.getByRole('dialog')
      await dialogo.getByLabel('Tu nombre', { exact: true }).fill(nombre)
      await dialogo.getByRole('button', { name: /^Entrar a / }).tap()
      await p.waitForURL(/\/autodidacta\/\d+$/, { timeout: 90_000 })
      await expect(p.getByRole('heading', { name: 'Elegí qué practicar' })).toBeVisible({ timeout: 90_000 })
      // BW2: en el portal «Todo el programa» ya viene tildado.
      await p.getByRole('button', { name: '5 preguntas', exact: true }).tap()
      const t0 = Date.now()
      await p.getByRole('button', { name: /^Empezar con \d+ preguntas?$/ }).tap()
      await p.getByRole('button', { name: /^Verificar/ }).or(p.getByRole('button', { name: /^Siguiente$/ })).first().waitFor({ state: 'visible', timeout: 120_000 })
      const ms = Date.now() - t0
      const tipo = (await p.getByRole('radio').first().isVisible().catch(() => false)) ? 'opcion' : 'otro'
      medidas.push({ n, empezarAPrimera_ms: ms, tipo })
      console.log(`[cc1] corrida ${n}: ${ms} ms (${tipo})`)
      // Deja que el resto llegue (cuenta el uso) antes de cerrar.
      await p.waitForTimeout(15_000)
    } finally {
      await ctx.close()
    }
  })
}
