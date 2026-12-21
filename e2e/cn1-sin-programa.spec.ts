import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { AUTODIDACTA } from '../lib/textos'
import { entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'

/**
 * CN1 · Crear la materia de «Me preparo solo» escribiendo los temas, sin el archivo del programa (docs/tandas/tanda-cn-2026-12-20.md). Sin IA.
 *
 *   - A 390: 2 unidades y 7 temas (más uno repetido), revisar, desmarcar uno, nombre y fecha, «Crear mi materia».
 *   - La materia abre con «Para empezar» y 6 temas guardados.
 *   - `/api/curriculum/parse-program` y `/api/generate-quiz` se cuentan en 0, también desde «Agregar otra materia».
 *   - axe sin serious ni critical, en claro y en oscuro.
 *
 * Datos «stg-cn1-…» / @staging.invalid, borrados al final. Hace falta `npm run dev:staging` (en :3100).
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cn1-sin-programa.spec.ts --workers=1
 */
const VIEWPORT = { width: 390, height: 844 }
const SUFIJO = Date.now().toString(36)
const ALUMNO_ID = `stg-cn1-alumno-${SUFIJO}`
const E = AUTODIDACTA.escribirTemas
const TEXTO = ['Unidad 1: Límites', '- Concepto de límite', '- Límites laterales', '- limites laterales', '- Continuidad', 'Unidad 2: Derivadas', '1. Regla de la cadena', '2) Derivadas sucesivas; Optimización', 'Integración'].join('\n')

test.use({ viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let contexto: BrowserContext
let page: Page
const cuenta = { parseProgram: 0, generateQuiz: 0 }

async function sinGravesNiCriticos(p: Page, donde: string) {
  // Como cc3-axe-bs3: dejar terminar las transiciones (el botón que se habilita, el cambio de tema) antes de medir el contraste.
  await p.waitForTimeout(300)
  const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.impact} · ${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} ${n.html.slice(0, 160)} ${(n.failureSummary ?? '').replace(/\s+/g, ' ').slice(0, 160)}`).slice(0, 3).join(' | ')}`)
  expect(graves, `axe en ${donde}`).toEqual([])
}

const enDias = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10)

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ALUMNO_ID}, ${`${ALUMNO_ID}@staging.invalid`}, 'Alumna Prueba CN1', 'ALUMNO', true, NOW(), NOW())
  `
  contexto = await browser.newContext({ baseURL: BASE, viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  page = await contexto.newPage()
  // Ninguna llamada a la IA llega a ningún lado: se cuentan y se cortan.
  page.on('request', (r) => {
    const url = r.url()
    if (url.includes('/api/curriculum/parse-program')) cuenta.parseProgram += 1
    if (url.includes('/api/generate-quiz')) cuenta.generateQuiz += 1
  })
  await page.route('**/api/curriculum/parse-program', (ruta) => ruta.abort())
  await page.route('**/api/generate-quiz', (ruta) => ruta.abort())
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await contexto?.close().catch((e) => console.warn('[cn1] no se pudo cerrar el contexto:', e))
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ALUMNO_ID}`.catch((e) => console.warn('[cn1] limpieza de materias:', e))
  await sql`DELETE FROM users WHERE id = ${ALUMNO_ID}`.catch((e) => console.warn('[cn1] limpieza del usuario:', e))
})

async function escribirYCrear(p: Page, texto: string, nombre: string) {
  await p.getByRole('button', { name: E.boton }).click()
  const campo = p.getByLabel(E.etiqueta, { exact: true })
  await expect(campo).toBeFocused()
  await campo.fill(texto)
  await p.getByRole('button', { name: E.usar }).click()
  await expect(p.getByText(E.anotamos(2, 7))).toBeVisible()
  await p.getByLabel(AUTODIDACTA.nombre, { exact: true }).fill(nombre)
  await p.getByLabel(AUTODIDACTA.fechaExamen, { exact: true }).fill(enDias(30))
}

test('CN1 · escribir 2 unidades y 7 temas, revisar, desmarcar uno y crear: la materia abre con «Para empezar» y 6 temas', async () => {
  test.setTimeout(180_000)
  const sql = await sqlPromesa
  await sinPrimeraVez(contexto)
  await page.goto('/')
  await entrarConId(page, ALUMNO_ID)
  await page.goto('/autodidacta')
  await expect(page.getByRole('heading', { name: AUTODIDACTA.ninguna })).toBeVisible({ timeout: 60_000 })

  // Sin temas: el error junto al campo, con el foco.
  await page.getByRole('button', { name: E.boton }).click()
  const campo = page.getByLabel(E.etiqueta, { exact: true })
  await page.getByRole('button', { name: E.usar }).click()
  await expect(page.getByText(E.sinTemas)).toBeVisible()
  await expect(campo).toBeFocused()
  await sinGravesNiCriticos(page, 'el campo de temas, en claro')

  await campo.fill(TEXTO)
  await page.getByRole('button', { name: E.usar }).click()
  // 8 renglones de temas, uno repetido: 7 quedan.
  await expect(page.getByText(E.anotamos(2, 7))).toBeVisible()
  await expect(page.locator('[data-lectura-simple]')).toHaveCount(0)
  await page.getByText(AUTODIDACTA.verLoLeido).click()
  await page.getByRole('checkbox', { name: 'Optimización' }).uncheck()
  await expect(page.getByText(AUTODIDACTA.loLeido.vasACrear(2, 6))).toBeVisible()

  await page.getByLabel(AUTODIDACTA.nombre, { exact: true }).fill('Análisis Matemático CN1')
  await page.getByLabel(AUTODIDACTA.fechaExamen, { exact: true }).fill(enDias(30))
  await sinGravesNiCriticos(page, 'la revisión, en claro')
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.evaluate(() => localStorage.setItem('maestria-tema', 'oscuro'))
  await sinGravesNiCriticos(page, 'la revisión, en oscuro')
  await page.evaluate(() => localStorage.setItem('maestria-tema', 'claro'))
  await page.emulateMedia({ colorScheme: 'light' })

  await page.getByRole('button', { name: AUTODIDACTA.crear }).click()
  await expect(page).toHaveURL(/\/autodidacta\/\d+/, { timeout: 60_000 })
  await expect(page.getByRole('heading', { name: AUTODIDACTA.paraEmpezar })).toBeVisible({ timeout: 60_000 })

  const [materia] = (await sql`SELECT units FROM teacher_programs WHERE user_id = ${ALUMNO_ID} AND personal = TRUE`) as { units: { topics: unknown[] }[] }[]
  expect(materia.units.reduce((s, u) => s + u.topics.length, 0)).toBe(6)

  expect(cuenta).toEqual({ parseProgram: 0, generateQuiz: 0 })
})

test('CN1 · desde «Agregar otra materia» con una materia ya creada: lo mismo, sin IA', async () => {
  test.setTimeout(180_000)
  const sql = await sqlPromesa
  await page.goto('/autodidacta')
  await page.getByRole('button', { name: AUTODIDACTA.lista.agregarOtra }).click()
  await escribirYCrear(page, TEXTO, 'Física CN1')
  await page.getByRole('button', { name: AUTODIDACTA.crear }).click()
  await expect(page).toHaveURL(/\/autodidacta\/\d+/, { timeout: 60_000 })
  await expect(page.getByRole('heading', { name: AUTODIDACTA.paraEmpezar })).toBeVisible({ timeout: 60_000 })

  const filas = (await sql`SELECT subject_name FROM teacher_programs WHERE user_id = ${ALUMNO_ID} AND personal = TRUE`) as unknown[]
  expect(filas).toHaveLength(2)
  expect(cuenta).toEqual({ parseProgram: 0, generateQuiz: 0 })
})
