import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { INFORME_DEL_PILOTO } from '../lib/textos'
import { BASE } from './base'

/**
 * COM7 · El informe del piloto para el instituto (docs/tandas/tanda-com-2026-12-22-plan-com3-8.md, «COM7»). Sin IA. Solo lee.
 *
 *   1. El admin ficticio (stg-admin-qa) abre el informe del Instituto Demo, a 1280: ve la nota fija, el período y las materias de la
 *      siembra (o el aviso de que no empezó ninguna en el período, si la siembra es más vieja).
 *   2. Ningún nombre ni mail de alumnos de `stg-` aparece en lo que se ve, y ningún `stg-` suelto.
 *   3. En medios de impresión, lo de pantalla (el botón y los turnos) desaparece, y `page.pdf()` de Playwright genera el PDF sin error.
 *   4. Axe sin serious ni critical. Pedidos a rutas de IA: 0.
 *
 * Necesita :3000 con `npm run dev:staging` (ADMIN_EMAILS=stg-admin-qa@staging.invalid) y el Instituto Demo sembrado.
 *
 *   E2E_BASE=http://localhost:3000 npx playwright test e2e/com7-informe-del-piloto.spec.ts --workers=1
 */
const ADMIN_ID = 'stg-admin-qa'
const T = INFORME_DEL_PILOTO
const GRAVES = new Set(['serious', 'critical'])

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let ctx: BrowserContext
let admin: Page
let institutoId = 0
let nombresDePersonas: string[] = []
const aIA: string[] = []

async function abrir() {
  await admin.goto(`/admin/instituciones/${institutoId}/informe`)
  await expect(contenido(admin).locator('[data-informe-del-piloto]')).toBeVisible({ timeout: 60_000 })
}

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  const [inst] = (await sql`SELECT id FROM instituciones WHERE nombre = 'Instituto Demo' ORDER BY id LIMIT 1`) as { id: number }[]
  expect(inst, 'el Instituto Demo tiene que estar sembrado en staging').toBeTruthy()
  institutoId = Number(inst.id)
  // Los nombres y los mails de los usuarios ficticios de staging: nada de esto puede aparecer en el informe.
  const personas = (await sql`SELECT name, email FROM users WHERE id LIKE 'stg-%'`) as { name: string | null; email: string | null }[]
  nombresDePersonas = personas.flatMap((p) => [p.name, p.email]).filter((x): x is string => typeof x === 'string' && x.trim().length >= 4)
  ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 900 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(ctx)
  admin = await ctx.newPage()
  admin.on('request', (r) => {
    if (/\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/.test(new URL(r.url()).pathname)) aIA.push(r.url())
  })
  await entrarConId(admin, ADMIN_ID)
})

test.afterAll(async () => {
  await ctx?.close().catch(() => {})
  expect(aIA, 'pedidos a rutas de IA').toEqual([])
})

test('el admin abre el informe del Instituto Demo y ve la nota, el período y las materias de la siembra', async () => {
  await abrir()
  const hoja = contenido(admin).locator('[data-informe-del-piloto]')
  await expect(hoja.getByText(T.nota, { exact: true })).toBeVisible()
  await expect(hoja.locator('[data-periodo]')).toBeVisible()
  await expect(hoja.getByRole('heading', { name: T.materias, exact: true })).toBeVisible()
  const materias = await hoja.locator('[data-materia]').count()
  if (materias === 0) await expect(hoja.locator('[data-informe-vacio]')).toBeVisible()
  else await expect(hoja.locator('[data-materia]').first().getByRole('heading', { level: 4, name: T.aprobados, exact: true })).toBeVisible()
  // Cada cifra de PERSONAS es un número o «<5»: nunca un 1, 2, 3 o 4 suelto. La mediana de prácticas por alumno no es un conteo de personas.
  const cifras = await hoja.locator('[data-materia] dl > div').filter({ hasNotText: T.columnas.practicasPorAlumno }).locator('dd').allInnerTexts()
  for (const c of cifras) expect(c.trim(), 'una cifra de 1 a 4 sin suprimir').not.toMatch(/^[1-4]$/)
})

test('ningún nombre ni mail de los usuarios de staging aparece en el informe', async () => {
  await abrir()
  const visible = await contenido(admin).innerText()
  expect(visible).not.toContain('stg-')
  for (const nombre of nombresDePersonas) expect(visible, `«${nombre}» en el informe`).not.toContain(nombre)
})

test('en medios de impresión se va lo de pantalla y page.pdf() genera el PDF sin error', async () => {
  await abrir()
  await admin.emulateMedia({ media: 'print' })
  await expect(contenido(admin).locator('[data-imprimir-informe]')).toBeHidden()
  const pdf = await admin.pdf({ format: 'A4', printBackground: false })
  expect(pdf.length, 'bytes del PDF').toBeGreaterThan(1000)
  expect(pdf.subarray(0, 4).toString('latin1')).toBe('%PDF')
  await admin.emulateMedia({ media: 'screen' })
  await expect(contenido(admin).locator('[data-imprimir-informe]')).toBeVisible()
})

test('el botón de imprimir existe con su texto y sin desborde; axe sin serious ni critical', async () => {
  await abrir()
  await expect(contenido(admin).getByRole('button', { name: T.imprimir, exact: true })).toBeVisible()
  const { ancho, visible } = await admin.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect(ancho, `scrollWidth ${ancho} > clientWidth ${visible}`).toBeLessThanOrEqual(visible)
  const { violations } = await new AxeBuilder({ page: admin }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  expect(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), 'axe').toEqual([])
})
