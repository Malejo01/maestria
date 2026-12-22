import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { AUTODIDACTA, TRABAJO_PRACTICO } from '../lib/textos'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'

/**
 * CQ3 · El trabajo práctico a medias se guarda 7 días y su firma se revoca al entregar (docs/tandas/tanda-cq-2026-12-21.md). Sin IA paga.
 *
 * A) Con `page.route` (generar y corregir atajados y contados): arma, escribe, «Volver a la materia» SIN diálogo, «Seguir donde estaba» y entrega.
 *    A 390 y a 1280. axe sin serious ni critical.
 * B) Sin interceptar, con `page.request` contra :3100 (sin claves: la IA cae al respaldo, gasto 0): arma un trabajo real, lo entrega y
 *    un segundo envío con la misma firma da 409 `entregado` ANTES de la IA (`ai_usage_log` igual). Requiere la 078 en staging.
 * Datos «stg-cq3-»; no corre a la vez que el e2e de CQ1 en la misma carpeta (usar `--output` en el scratchpad).
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cq3-tp-siete-dias.spec.ts --workers=1 --output=<scratchpad>
 */
const SUFIJO = Date.now().toString(36)
const ALUMNO_ID = `stg-cq3-alumno-${SUFIJO}`
const UNIDADES = [{ name: 'Unidad 1', topics: [{ name: 'Tema A' }, { name: 'Tema B' }] }]
const T = TRABAJO_PRACTICO.empezado
const TEXTO = 'Mi respuesta a la consigna, escrita con bastante detalle para que alcance.'
const CONSIGNAS = [1, 2, 3].map((n) => ({
  id: `cq3-c${n}`,
  tema: n === 3 ? 'Tema B' : 'Tema A',
  tipo: 'explicar',
  enunciado: `Consigna de prueba número ${n}: explicá el tema con tus palabras.`,
  guia: 'Guía de prueba',
  criterios: ['Define el concepto', 'Da un ejemplo'],
}))
const CORRECCIONES = CONSIGNAS.map((c) => ({ consignaId: c.id, tema: c.tema, nivel: 'logrado', bien: 'Bien explicado.', falto: 'Nada importante.', sugerencia: 'Probá con otro ejemplo.' }))

test.describe.configure({ mode: 'serial' })
const sqlPromesa = sqlDeStaging()
let materiaId = 0

async function sinGravesNiCriticos(p: Page, donde: string) {
  const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.impact} · ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)
  expect(graves, `axe en ${donde}`).toEqual([])
}

async function armarElTP(p: Page) {
  const bloque = p.locator('[data-practicar-a-medida]')
  const plegado = p.locator('[data-practicar-plegado]')
  if ((await plegado.count()) > 0 && (await plegado.getAttribute('open')) === null) await plegado.locator('summary').click()
  await bloque.scrollIntoViewIfNeeded()
  await bloque.getByRole('checkbox', { name: /^Unidad 1\b/ }).check()
  await bloque.getByRole('button', { name: AUTODIDACTA.practicar.trabajoPractico, exact: true }).click()
  await bloque.getByRole('button', { name: AUTODIDACTA.practicar.empezarTP }).click()
  await expect(p.getByRole('heading', { name: TRABAJO_PRACTICO.titulo, level: 1 })).toBeVisible({ timeout: 30_000 })
}

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ALUMNO_ID}, ${`${ALUMNO_ID}@staging.invalid`}, 'Alumna Prueba CQ3', 'ALUMNO', true, NOW(), NOW())
  `
  const ctx = await browser.newContext({ baseURL: BASE })
  const page = await ctx.newPage()
  await entrarConId(page, ALUMNO_ID)
  const creada = await page.request.post('/api/autodidacta/materias', { data: { nombre: `E2E CQ3 · ${SUFIJO}`, fechaExamen: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10), unidades: UNIDADES, area: 'ciencias' } })
  expect(creada.ok(), await creada.text()).toBe(true)
  materiaId = ((await creada.json()) as { id: number }).id
  await ctx.close()
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await sql`DELETE FROM trabajos_entregados WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM ai_usage_log WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ${ALUMNO_ID}`.catch(() => {})
})

for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
  test(`A · volver a la materia guarda el borrador sin diálogo y se sigue donde estaba (${viewport.width})`, async ({ browser }) => {
    test.setTimeout(180_000)
    const ctx = await browser.newContext({ baseURL: BASE, viewport, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
    try {
      await sinPrimeraVez(ctx)
      const p = await ctx.newPage()
      await entrarConId(p, ALUMNO_ID)
      const cuenta = { generar: 0, corregir: 0 }
      await p.route('**/api/autodidacta/*/trabajo-practico', async (ruta) => {
        const { accion } = JSON.parse(ruta.request().postData() ?? '{}') as { accion?: string }
        if (accion === 'generar') {
          cuenta.generar += 1
          return ruta.fulfill({ json: { consignas: CONSIGNAS, firma: 'firma-de-prueba-cq3', emitidoEn: Date.now() } })
        }
        cuenta.corregir += 1
        return ruta.fulfill({ json: { correcciones: CORRECCIONES, porTema: [] } })
      })
      await p.route('**/api/generate-quiz', (ruta) => ruta.abort())
      await p.goto(`/autodidacta/${materiaId}`)
      await expect(contenido(p).locator(`[data-materia-autodidacta="${materiaId}"]`)).toBeVisible({ timeout: 60_000 })

      await armarElTP(p)
      expect(cuenta.generar).toBe(1)
      await expect(p.getByTestId('tp-autoguardado')).toHaveText(TRABAJO_PRACTICO.autoguardado)
      // BW5: el trabajo va de a una consigna (las otras quedan ocultas): `campos` es el visible; `todos`, los tres.
      const campos = p.getByRole('textbox', { name: /^Consigna \d+ de \d+/ })
      const todos = p.getByRole('textbox', { name: /^Consigna \d+ de \d+/, includeHidden: true })
      await campos.fill(TEXTO)
      await sinGravesNiCriticos(p, 'el trabajo, respondiendo')

      // Volver a la materia: sin diálogo, y el trabajo queda esperando.
      await p.getByRole('button', { name: TRABAJO_PRACTICO.volverALaMateria }).click()
      await expect(p.locator('[data-trabajo-practico]')).toHaveCount(0)
      await expect(p.getByRole('alertdialog')).toHaveCount(0)
      // CQ7a (P1-3): recién vuelta, la materia no tapa la pantalla con la capa: muestra una tarjeta con la fecha hasta la que se guarda.
      const tarjeta = p.getByRole('region', { name: T.tarjetaTitulo })
      await expect(tarjeta).toBeVisible({ timeout: 60_000 })
      await expect(p.getByRole('dialog', { name: T.titulo })).toHaveCount(0)
      await expect(tarjeta).toContainText('Se guarda en este dispositivo hasta el')
      await sinGravesNiCriticos(p, 'la tarjeta «seguir donde estaba»')
      await tarjeta.getByRole('button', { name: T.seguir }).click()
      await expect(todos.nth(0)).toHaveValue(TEXTO)
      expect(cuenta.generar).toBe(1)

      // Entrando desde cero (otra visita) sí aparece la capa a pantalla completa.
      await p.getByRole('button', { name: TRABAJO_PRACTICO.volverALaMateria }).click()
      // La señal de que la vuelta terminó: la tarjeta de CQ7a. Sin ella, el reload choca con la navegación de la app.
      await expect(tarjeta).toBeVisible({ timeout: 60_000 })
      await p.reload()
      const capa = p.getByRole('dialog', { name: T.titulo })
      await expect(capa).toBeVisible({ timeout: 60_000 })
      await sinGravesNiCriticos(p, 'la capa «seguir donde estaba»')
      await capa.getByRole('button', { name: T.seguir }).click()
      await expect(todos.nth(0)).toHaveValue(TEXTO)
      expect(cuenta.generar).toBe(1)

      // Seguir abre en la primera consigna sin terminar (la 2): se completa esa, se pasa a la 3 con «Siguiente» y se completa.
      await campos.fill(TEXTO)
      await p.getByRole('button', { name: TRABAJO_PRACTICO.siguiente }).click()
      await campos.fill(TEXTO)
      await p.getByRole('button', { name: TRABAJO_PRACTICO.entregar }).click()
      await expect(p.getByRole('heading', { name: TRABAJO_PRACTICO.devolucionTitulo })).toBeVisible({ timeout: 30_000 })
      expect(cuenta.corregir).toBe(1)
      // Entregado: el borrador se borra.
      await p.goto(`/autodidacta/${materiaId}`)
      await expect(contenido(p).locator(`[data-materia-autodidacta="${materiaId}"]`)).toBeVisible({ timeout: 60_000 })
      await p.waitForTimeout(1_000)
      await expect(p.getByRole('dialog', { name: T.titulo })).toHaveCount(0)
    } finally {
      await ctx.close().catch(() => {})
    }
  })
}

// B arma y corrige un TP de verdad: necesita un servidor con clave de IA (≈ USD 0,01). Sin `CQ3_IA_REAL=1` se saltea; el orden
// «409 antes de la IA» lo cubren también los tests de la ruta (app/api/autodidacta/[id]/trabajo-practico/route.test.ts).
test('B · un segundo envío con la misma firma da 409 antes de la IA (sin interceptar, con IA real)', async ({ browser }) => {
  test.skip(!process.env.CQ3_IA_REAL, 'B necesita IA real: CQ3_IA_REAL=1 contra un servidor con clave')
  test.setTimeout(180_000)
  const sql = await sqlPromesa
  const ctx = await browser.newContext({ baseURL: BASE })
  try {
    const p = await ctx.newPage()
    await entrarConId(p, ALUMNO_ID)
    const url = `/api/autodidacta/${materiaId}/trabajo-practico`
    const generado = await p.request.post(url, { data: { accion: 'generar', temas: ['Tema A', 'Tema B'] } })
    expect(generado.ok(), await generado.text()).toBe(true)
    const { consignas, firma, emitidoEn } = (await generado.json()) as { consignas: { id: string }[]; firma: string; emitidoEn: number }
    const cuerpo = { accion: 'corregir', consignas, firma, emitidoEn, respuestas: consignas.map((c) => ({ consignaId: c.id, texto: TEXTO })) }

    const primera = await p.request.post(url, { data: cuerpo })
    expect(primera.status(), await primera.text()).toBe(200)
    const filas = async () => ((await sql`SELECT COUNT(*)::int AS n, COALESCE(SUM(estimated_cost_usd), 0)::float AS usd FROM ai_usage_log WHERE user_id = ${ALUMNO_ID}`) as { n: number; usd: number }[])[0]
    const antes = await filas()
    expect(antes.usd).toBeLessThanOrEqual(0.05) // con IA real la generación y la corrección cuestan; lo que se prueba es que la 2.ª no suma
    expect((await sql`SELECT 1 FROM trabajos_entregados WHERE user_id = ${ALUMNO_ID} AND program_id = ${materiaId} AND emitido_en = ${emitidoEn}`).length).toBe(1)

    const segunda = await p.request.post(url, { data: cuerpo })
    expect(segunda.status()).toBe(409)
    expect(await segunda.json()).toMatchObject({ error: TRABAJO_PRACTICO.yaEntregado, entregado: true })
    const despues = await filas()
    expect(despues).toEqual(antes)
  } finally {
    await ctx.close().catch(() => {})
  }
})
