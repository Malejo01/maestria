import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BANCO_DEL_PROGRAMA as T } from '../lib/textos'
import { BASE } from './base'

/**
 * COM2g · La sección «Banco de preguntas» de /admin/programas/[clave] (docs/tandas/tanda-com-2026-12-22-plan.md, «COM2g»).
 * IA EN 0: este e2e NUNCA toca «Confirmar y armar» y vigila que no salga ningún POST al banco.
 *
 * Supone la siembra de COM2d (`scripts/seed-staging-banco-demo.ts`): «Probabilidad y Estadística» del Instituto Demo (`demoprobab`),
 * unidad 1 con 12 preguntas activas en «Medidas de tendencia central» y 12 en «Medidas de dispersión». La unidad 2 puede estar vacía.
 *
 * Exige :3000 con `npm run dev:staging`, la 080 corrida en staging y, puestas por el lead al levantar el servidor (nunca en .env.local):
 *   MAESTRIA_BANCO_DEL_PROGRAMA=1, MAESTRIA_BANCO_TOPE_USD_POR_LOTE=<n> y ADMIN_EMAILS con stg-admin-qa@staging.invalid.
 *
 *   E2E_BASE=http://localhost:3000 npx playwright test e2e/com2g-banco-en-admin.spec.ts --workers=1
 *
 * Lo único que escribe es «Retirar» una pregunta de la siembra, y lo deshace en `afterAll` (vuelve a `activa`).
 */
const ADMIN_ID = 'stg-admin-qa'
const SLUG = 'demoprobab'
const GRAVES = new Set(['serious', 'critical'])
const ANCHOS = [
  { nombre: '1280', ancho: 1280, alto: 900 },
  { nombre: '390', ancho: 390, alto: 844 },
]

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let ctx: BrowserContext
let admin: Page
let programaId = 0
const retiradas: number[] = []
const pedidosAlBanco: string[] = []

async function sinDesborde(p: Page, donde: string) {
  const { ancho, visible } = await p.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect(ancho, `${donde}: scrollWidth ${ancho} > clientWidth ${visible}`).toBeLessThanOrEqual(visible)
}

async function sinGraves(p: Page, donde: string) {
  const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  expect(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), `${donde}: axe`).toEqual([])
}

async function lotes(): Promise<number> {
  const sql = await sqlPromesa
  const [f] = (await sql`SELECT COUNT(*)::int AS n FROM banco_programa_lotes WHERE programa_id = ${programaId}`) as { n: number }[]
  return Number(f.n)
}

async function abrirLaSeccion(ancho: { ancho: number; alto: number }) {
  await admin.setViewportSize({ width: ancho.ancho, height: ancho.alto })
  await admin.goto(`/admin/programas/${SLUG}`)
  const seccion = contenido(admin).locator('[data-banco-del-programa]')
  await expect(seccion).toBeVisible({ timeout: 60_000 })
  return seccion
}

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  const filas = (await sql`SELECT id FROM programas_compartidos WHERE slug = ${SLUG}`) as { id: number }[]
  if (filas.length === 0) throw new Error(`Falta el programa «${SLUG}»: corré la siembra de COM2d (scripts/seed-staging-banco-demo.ts).`)
  programaId = Number(filas[0].id)
  ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 900 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(ctx)
  admin = await ctx.newPage()
  admin.on('request', (r) => {
    if (new URL(r.url()).pathname.endsWith(`/api/admin/programas/${SLUG}/banco`) && r.method() === 'POST') pedidosAlBanco.push(r.url())
  })
  await entrarConId(admin, ADMIN_ID)
})

test.afterAll(async () => {
  await ctx?.close().catch(() => {})
  if (retiradas.length > 0) {
    const sql = await sqlPromesa
    await sql`UPDATE banco_programa_preguntas SET estado = 'activa', retirada_motivo = NULL WHERE id = ANY(${retiradas}::int[]) AND programa_id = ${programaId}`.catch((e) =>
      console.log('[com2g] no se pudo reactivar lo retirado:', String(e).slice(0, 160)),
    )
  }
})

for (const a of ANCHOS) {
  test(`a ${a.nombre}: el stock de la unidad 1 dice 12 y 12, sin desborde y con axe limpio`, async () => {
    const seccion = await abrirLaSeccion(a)
    const unidad1 = seccion.locator('[data-unidad="1"]')
    await expect(unidad1.getByText(T.stock(12, 0))).toHaveCount(2)
    await sinDesborde(admin, `${a.nombre} · la sección`)
    await sinGraves(admin, `${a.nombre} · la sección`)
  })

  test(`a ${a.nombre}: «Armar banco» de la unidad 2 muestra el estimado y «Cancelar» no crea ningún lote`, async () => {
    const seccion = await abrirLaSeccion(a)
    const antes = await lotes()
    await seccion.getByRole('button', { name: T.armarUnidad(2) }).click()
    const dialogo = admin.getByRole('alertdialog')
    await expect(dialogo).toBeVisible()
    const texto = (await dialogo.textContent()) ?? ''
    const caro = texto.match(/Estimado, caso caro: US\$\s*([\d.]+,\d+)/)
    expect(caro, `el diálogo no muestra el estimado: ${texto}`).not.toBeNull()
    expect(Number((caro as RegExpMatchArray)[1].replace(/\./g, '').replace(',', '.'))).toBeGreaterThan(0)
    await sinDesborde(admin, `${a.nombre} · el diálogo`)
    await sinGraves(admin, `${a.nombre} · el diálogo`)

    await dialogo.getByRole('button', { name: T.dialogo.cancelar }).click()
    await expect(dialogo).toBeHidden()
    expect(await lotes(), 'cancelar no puede crear un lote').toBe(antes)
    expect(pedidosAlBanco, 'IA en 0: ningún POST al banco').toEqual([])
  })
}

test('«Retirar» una pregunta de la siembra la saca del stock (y se reactiva al limpiar)', async () => {
  const seccion = await abrirLaSeccion(ANCHOS[0])
  const tema = seccion.locator('[data-unidad="1"] [data-tema]').first()
  await tema.locator('summary').click()
  const primera = tema.getByRole('button', { name: /^Retirar la pregunta #\d+/ }).first()
  const nombre = (await primera.getAttribute('aria-label')) ?? ''
  const id = Number(nombre.match(/#(\d+)/)?.[1])
  expect(Number.isInteger(id) && id > 0, `no pude leer el id de «${nombre}»`).toBe(true)
  retiradas.push(id)

  await primera.click()
  await admin.getByRole('alertdialog').getByRole('button', { name: T.retirar.confirmar }).click()
  await expect(seccion.getByRole('status')).toContainText(T.retirar.retirada, { timeout: 30_000 })

  const sql = await sqlPromesa
  const [f] = (await sql`SELECT estado FROM banco_programa_preguntas WHERE id = ${id}`) as { estado: string }[]
  expect(f.estado).toBe('retirada')
  await expect(seccion.locator('[data-unidad="1"] [data-tema]').first().getByText(T.stock(11, 1))).toBeVisible({ timeout: 30_000 })
  expect(pedidosAlBanco, 'IA en 0: ningún POST al banco').toEqual([])
})
