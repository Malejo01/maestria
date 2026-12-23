import { expect, test, type Page } from '@playwright/test'
import { AUTODIDACTA } from '../lib/textos'
import { entrarConId, preguntasSimuladas, responderUna, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion } from './az-ayudas'
import { BASE } from './base'
import AxeBuilder from '@axe-core/playwright'

/**
 * CQ1 (D2) · El diagnóstico de «Me preparo solo» se cobra al responder la primera pregunta (docs/tandas/tanda-cq-2026-12-21.md).
 *
 *   A (sin IA, `page.route`): la generación se ataja con un `cobro` de mentira y `/uso` con un 200 de mentira.
 *     0 `/uso` hasta la primera respuesta, 1 después, 1 todavía después de la quinta; salir sin responder: 0. A 390 y a 1280.
 *   B (sin interceptar, con IA real): necesita un servidor con clave de IA (≈ USD 0,01); sin `CQ1_IA_REAL=1` se saltea. Una alumna genera y no responde, y el conteo de
 *     `autodidacta_usos` no cambia. Con el `cobro` real, 2 `POST /uso` en paralelo suben el conteo en 1, y `resultados`
 *     no lo sube otra vez. `ai_usage_log` sin filas con costo mayor a 0.
 *
 * Datos «stg-cq1-» con limpieza. Gasto de IA: A, USD 0; B solo con CQ1_IA_REAL=1.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cq1-cobro-del-diagnostico.spec.ts --workers=1
 */
const SUFIJO = Date.now().toString(36)
const UNIDADES = [{ name: 'Unidad 1', topics: [{ name: 'Tema A' }, { name: 'Tema B' }] }]
const COBRO_FALSO = { emitidoEn: Date.now(), firma: 'firma-de-mentira' }
const sqlPromesa = sqlDeStaging()
const IDS: string[] = []

test.describe.configure({ mode: 'serial' })

async function sembrarAlumna(page: Page, etiqueta: string) {
  const sql = await sqlPromesa
  const id = `stg-cq1-${etiqueta}-${SUFIJO}`
  IDS.push(id)
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${id}, ${`${id}@staging.invalid`}, 'Alumna Prueba CQ1', 'ALUMNO', true, NOW(), NOW())
  `
  await sinPrimeraVez(page.context())
  await entrarConId(page, id)
  const creada = await page.request.post('/api/autodidacta/materias', {
    data: { nombre: `E2E CQ1 · ${etiqueta} ${SUFIJO}`, fechaExamen: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10), unidades: UNIDADES, area: 'ciencias_naturales' },
  })
  expect(creada.ok(), await creada.text()).toBe(true)
  return { id, materiaId: ((await creada.json()) as { id: number }).id }
}

const usosDe = async (userId: string, materiaId: number) => {
  const sql = await sqlPromesa
  const [f] = (await sql`SELECT COUNT(*)::int AS n FROM autodidacta_usos WHERE user_id = ${userId} AND program_id = ${materiaId} AND tipo = 'diagnostico'`) as { n: number }[]
  return Number(f.n)
}

function contarUso(page: Page) {
  const cuenta = { uso: 0, generar: 0 }
  page.on('request', (r) => {
    const u = new URL(r.url())
    if (r.method() === 'POST' && /^\/api\/autodidacta\/\d+\/uso$/.test(u.pathname)) cuenta.uso += 1
    if (u.pathname === '/api/generate-quiz') cuenta.generar += 1
  })
  return cuenta
}

async function axeLimpio(page: Page, donde: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.impact} · ${v.id}`)
  expect(graves, `${donde}: axe`).toEqual([])
}

test.afterAll(async () => {
  const sql = await sqlPromesa
  for (const id of IDS) {
    await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${id}`.catch(() => {})
    await sql`DELETE FROM autodidacta_usos WHERE user_id = ${id}`.catch(() => {})
    await sql`DELETE FROM teacher_programs WHERE user_id = ${id}`.catch(() => {})
    await sql`DELETE FROM users WHERE id = ${id}`.catch(() => {})
  }
})

for (const ancho of [390, 1280]) {
  test.describe(`A · sin IA, a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: ancho === 390 ? 844 : 900 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', baseURL: BASE })

    async function atajar(page: Page) {
      await page.route('**/api/generate-quiz', (ruta) =>
        ruta.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ questions: preguntasSimuladas(5), cobro: COBRO_FALSO }) }),
      )
      await page.route('**/api/autodidacta/*/uso', (ruta) => ruta.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, cobrado: true }) }))
    }

    test('0 /uso hasta la primera respuesta, 1 después, y 1 todavía después de la quinta', async ({ page }) => {
      test.setTimeout(120_000)
      const { materiaId } = await sembrarAlumna(page, `a${ancho}`)
      await atajar(page)
      const cuenta = contarUso(page)
      await page.goto(`/autodidacta/${materiaId}`)
      await esperarHidratacion(page)
      await page.getByRole('button', { name: 'Hacer el diagnóstico' }).click()
      // BW4: el diagnóstico ya no pide «Empezar»: la primera pregunta aparece sola.
      await expect(page.getByRole('radio').first()).toBeVisible({ timeout: 20_000 })
      await axeLimpio(page, `cuestionario a ${ancho}`)
      await page.waitForTimeout(800)
      expect(cuenta.uso).toBe(0)
      // BW4: el diagnóstico corrige en cada pregunta: verificar y seguir.
      await responderUna(page)
      await expect.poll(() => cuenta.uso, { timeout: 10_000 }).toBe(1)
      for (let i = 1; i < 5; i += 1) await responderUna(page)
      await expect(page.getByRole('link', { name: AUTODIDACTA.verMiPlan })).toBeVisible({ timeout: 30_000 })
      await page.waitForTimeout(800)
      expect(cuenta.uso).toBe(1)
      expect(cuenta.generar).toBe(1)
    })

    test('salir sin responder: 0 /uso', async ({ page }) => {
      test.setTimeout(120_000)
      const { materiaId } = await sembrarAlumna(page, `s${ancho}`)
      await atajar(page)
      const cuenta = contarUso(page)
      await page.goto(`/autodidacta/${materiaId}`)
      await esperarHidratacion(page)
      await page.getByRole('button', { name: 'Hacer el diagnóstico' }).click()
      // BW4: el diagnóstico ya no pide «Empezar»: la primera pregunta aparece sola.
      await expect(page.getByRole('radio').first()).toBeVisible({ timeout: 20_000 })
      await page.goto(`/autodidacta/${materiaId}`)
      await esperarHidratacion(page)
      await page.waitForTimeout(1_000)
      expect(cuenta.uso).toBe(0)
    })
  })
}

test.describe('B · sin interceptar, con IA real (CQ1_IA_REAL=1)', () => {
  // Necesita un servidor con clave de IA (≈ USD 0,01): :3100 sin claves no genera el diagnóstico y «Empezar» no aparece.
  test.skip(!process.env.CQ1_IA_REAL, 'B necesita IA real: CQ1_IA_REAL=1 contra un servidor con clave')
  test.use({ viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', baseURL: BASE })

  test('generar y no responder no cobra; con el cobro real, 2 /uso en paralelo suben 1; resultados no lo sube otra vez', async ({ page }) => {
    test.setTimeout(420_000)
    const sql = await sqlPromesa
    const { id, materiaId } = await sembrarAlumna(page, 'b')
    const antes = await usosDe(id, materiaId)

    // El cobro real viaja en el JSON o en el `inicio` del stream: se lee de la respuesta de la generación.
    let cobro: { emitidoEn: number; firma: string } | null = null
    // `res.text()` de un stream que la página está leyendo no devuelve el cuerpo: se pide por `route.fetch()` y se reenvía entero.
    await page.route('**/api/generate-quiz', async (route) => {
      const resp = await route.fetch()
      const texto = await resp.text()
      for (const linea of texto.split('\n')) {
        try {
          const v = JSON.parse(linea) as { cobro?: { emitidoEn: number; firma: string } }
          if (v.cobro) cobro = v.cobro
        } catch {
          // Una línea que no es JSON: se ignora.
        }
      }
      await route.fulfill({ response: resp, body: texto })
    })

    await page.goto(`/autodidacta/${materiaId}`)
    await esperarHidratacion(page)
    await page.getByRole('button', { name: 'Hacer el diagnóstico' }).click()
    // BW4: sin «Empezar»; la primera pregunta trae «Verificar». Con IA real el tipo de la primera pregunta varía (opción, número, corta): se espera «Verificar», no un radio.
    await expect(page.getByRole('button', { name: /^Verificar/ })).toBeVisible({ timeout: 150_000 })
    await expect.poll(() => cobro, { timeout: 150_000 }).not.toBeNull()
    // Generó y no respondió: el conteo no se movió.
    await page.waitForTimeout(1_500)
    expect(await usosDe(id, materiaId)).toBe(antes)

    // Doble pestaña: 2 pedidos a la vez con el cobro real.
    const [a, b] = await Promise.all([
      page.request.post(`/api/autodidacta/${materiaId}/uso`, { data: cobro }),
      page.request.post(`/api/autodidacta/${materiaId}/uso`, { data: cobro }),
    ])
    expect(a.ok() && b.ok()).toBe(true)
    expect(((await a.json()) as { cobrado: boolean }).cobrado !== ((await b.json()) as { cobrado: boolean }).cobrado).toBe(true)
    expect(await usosDe(id, materiaId)).toBe(antes + 1)

    // Un cobro alterado no cobra.
    const alterado = await page.request.post(`/api/autodidacta/${materiaId}/uso`, { data: { ...cobro!, emitidoEn: cobro!.emitidoEn + 1 } })
    expect(alterado.status()).toBe(400)
    expect(await usosDe(id, materiaId)).toBe(antes + 1)

    // Terminar el diagnóstico por la pantalla: la primera respuesta manda su /uso y `resultados` lo vuelve a cobrar: sigue en +1.
    for (let i = 0; i < 12; i += 1) {
      // Contesta lo que haya, sea del tipo que sea (con IA real varía).
      const radio = page.getByRole('radio').first()
      const campo = page.getByRole('textbox').first()
      const casilla = page.getByRole('checkbox').first()
      await radio.or(campo).or(casilla).first().waitFor({ state: 'visible', timeout: 30_000 })
      if (await radio.isVisible()) await radio.click()
      else if (await campo.isVisible()) await campo.fill('1')
      else await casilla.click()
      // BW4: el diagnóstico corrige en cada pregunta: «Verificar» y recién después «Siguiente» (en la última, «Ver resultados» o «Terminar»).
      await page.getByRole('button', { name: /^Verificar/ }).click()
      const avanzar = page.getByRole('button', { name: /^(Siguiente|Ver resultados|Terminar)$/ })
      await expect(avanzar).toBeVisible({ timeout: 30_000 })
      if ((await avanzar.textContent())?.trim() !== 'Siguiente') {
        await avanzar.click()
        break
      }
      const contador = page.getByText(/^\d+\/\d+$/).first()
      const antesDelContador = await contador.textContent()
      await avanzar.click()
      await expect(contador).not.toHaveText(antesDelContador ?? '', { timeout: 30_000 })
      await page.waitForTimeout(300)
    }
    await expect(page.getByRole('link', { name: AUTODIDACTA.verMiPlan })).toBeVisible({ timeout: 60_000 })
    await expect.poll(async () => (await sql`SELECT COUNT(*)::int AS n FROM autodidacta_resultados WHERE user_id = ${id} AND program_id = ${materiaId}`)[0].n, { timeout: 20_000 }).toBe(1)
    expect(await usosDe(id, materiaId)).toBe(antes + 1)

    // Con IA real la generación sí cuesta (CQ1 no la cobra al alumno, pero el servidor la paga): el tope de la corrida es USD 0,10 y nada de Gemini.
    const [gasto] = (await sql`SELECT COALESCE(SUM(estimated_cost_usd), 0)::float8 AS usd, COUNT(*) FILTER (WHERE model ILIKE '%gemini%' OR model ILIKE '%google%')::int AS gemini FROM ai_usage_log WHERE user_id = ${id}`) as { usd: number; gemini: number }[]
    console.log(`[cq1-B] gasto de IA de la alumna: USD ${Number(gasto.usd).toFixed(4)}; filas de Gemini: ${gasto.gemini}`)
    expect(Number(gasto.usd)).toBeLessThanOrEqual(0.1)
    expect(gasto.gemini).toBe(0)
  })
})
