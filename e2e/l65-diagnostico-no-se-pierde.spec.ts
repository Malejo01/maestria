import { expect, test, type Page } from '@playwright/test'
import { AUTODIDACTA as T } from '../lib/textos'
import { aparece, borrarAlumnaNueva, entrarConId, responderUna, simularGeneracion, sqlDeStaging } from './ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'

/**
 * L65 · El diagnóstico de «Me preparo solo» y su guardado (`POST /api/autodidacta/<id>/resultados`). Generación simulada (USD 0).
 *
 *   1. El guardado falla y se toca «Ver mi plan»: el resultado no se puede descartar.
 *   2. El guardado tarda y se recarga: el resultado llega igual (`keepalive`), y se mira qué ofrece la materia mientras tanto.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l65-diagnostico-no-se-pierde.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const SUFIJO = Date.now().toString(36)
const SLUG = `eqadg${SUFIJO}`
const CREADO_POR = `eqa-dg-${SUFIJO}`
const CUENTAS = [`eqa-dg-falla-${SUFIJO}`, `eqa-dg-tarda-${SUFIJO}`]
const TEMARIO = [{ id: 'u-1', name: 'Unidad 1', topics: [{ id: 'u-1-t-1', name: 'El vínculo pedagógico' }, { id: 'u-1-t-2', name: 'La planificación' }] }]
const GUARDADO = /\/api\/autodidacta\/\d+\/resultados$/

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>
let sql: Sql

test.beforeAll(async () => {
  sql = await sqlDeStaging()
  await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el)
    VALUES (${SLUG}, 'eqa-dg Didáctica', '', 2, 'Superior', ${JSON.stringify(TEMARIO)}::jsonb, 'publicado', ${CREADO_POR}, NOW())
  `
  for (const id of CUENTAS) {
    await sql`
      INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
      VALUES (${id}, ${`${id}@staging.invalid`}, 'Alumna Prueba DG', 'ALUMNO', true, 'particular', NOW(), NOW())
    `
  }
})

test.afterAll(async () => {
  if (!sql) return
  for (const id of CUENTAS) await borrarAlumnaNueva(id)
  await sql`DELETE FROM programas_compartidos WHERE creado_por = ${CREADO_POR}`
})

const guardados = async (cuenta: string) =>
  ((await sql`SELECT COUNT(*)::int AS n FROM autodidacta_resultados WHERE user_id = ${cuenta}`) as { n: number }[])[0].n

/** Hasta el final del diagnóstico, con «Ver mi plan» a la vista. Devuelve la ruta de la materia. */
async function terminarElDiagnostico(page: Page, cuenta: string): Promise<string> {
  await entrarConId(page, cuenta)
  await simularGeneracion(page, { diagnostico: { userId: cuenta } })
  await page.goto(`/preparar?programa=${SLUG}`)
  await expect(page.getByText('¿Cuándo rendís?')).toBeVisible({ timeout: 90_000 })
  await esperarHidratacion(page)
  await page.getByLabel('Fecha del examen', { exact: true }).fill(new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10))
  await page.getByRole('button', { name: 'Empezar con el diagnóstico' }).click()
  await page.waitForURL(/\/autodidacta\/\d+/, { timeout: 150_000 })
  const materia = new URL(page.url()).pathname
  const verMiPlan = page.getByRole('link', { name: T.verMiPlan })
  for (let i = 0; i < 40 && !(await aparece(verMiPlan, 2_000)); i++) await responderUna(page)
  await expect(verMiPlan).toBeVisible()
  return materia
}

test('1 · el guardado falla y se toca «Ver mi plan»: el resultado no se descarta', async ({ browser }) => {
  test.setTimeout(300_000)
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 } })
  try {
    const page = await contexto.newPage()
    let intentos = 0
    await page.route(GUARDADO, (ruta) => {
      if (ruta.request().method() !== 'POST') return ruta.fallback()
      intentos++
      return ruta.abort('internetdisconnected')
    })
    const materia = await terminarElDiagnostico(page, CUENTAS[0])
    await expect.poll(() => intentos).toBeGreaterThan(0)
    await page.getByRole('link', { name: T.verMiPlan }).click()
    await page.waitForTimeout(8_000)
    const enLaMateria = new URL(page.url()).pathname === materia && (await page.getByRole('button', { name: T.hacerDiagnostico }).count()) > 0
    console.log(`DG1: guardados=${await guardados(CUENTAS[0])} intentos=${intentos} ofrece el diagnóstico de nuevo=${enLaMateria}`)
    expect(enLaMateria, 'se fue a la materia sin el resultado guardado: se perdió').toBe(false)
  } finally {
    await contexto.close()
  }
})

test('2 · el guardado tarda y se recarga: llega igual', async ({ browser }) => {
  test.setTimeout(300_000)
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 } })
  try {
    const page = await contexto.newPage()
    let soltar = () => {}
    const compuerta = new Promise<void>((ok) => (soltar = ok))
    let pedido = false
    let estado = 0
    await page.route(GUARDADO, async (ruta) => {
      if (ruta.request().method() !== 'POST') return ruta.fallback()
      pedido = true
      await compuerta
      // `route.fetch` sale del contexto: llega aunque la página ya sea otra, como un pedido con `keepalive`.
      const res = await ruta.fetch()
      estado = res.status()
      await ruta.fulfill({ response: res }).catch(() => {})
    })
    const materia = await terminarElDiagnostico(page, CUENTAS[1])
    await expect.poll(() => pedido).toBe(true)
    await page.goto(materia)
    await esperarHidratacion(page)
    const ofrecido = (await page.getByRole('button', { name: T.hacerDiagnostico }).count()) > 0
    soltar()
    await expect.poll(() => estado, { timeout: 60_000 }).toBe(200)
    await page.reload()
    await esperarHidratacion(page)
    const despues = (await page.getByRole('button', { name: T.hacerDiagnostico }).count()) > 0
    console.log(`DG2: antes de que llegue ofrece=${ofrecido}; después: guardados=${await guardados(CUENTAS[1])} ofrece=${despues}`)
    expect(await guardados(CUENTAS[1])).toBeGreaterThan(0)
  } finally {
    await contexto.close()
  }
})
