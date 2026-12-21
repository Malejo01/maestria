import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { AUTODIDACTA } from '../lib/textos'
import { entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'

/**
 * CQ2 · Hasta 5 materias por cuenta en «Me preparo solo» (docs/tandas/tanda-cq-2026-12-21.md). Sin IA.
 *
 *   - Una alumna con 4 materias crea la 5.ª escribiendo los temas (`parse-program` y `generate-quiz` se cuentan en 0).
 *   - Con 5, la lista dice el texto del tope y no ofrece «Agregar otra materia».
 *   - Un POST directo a `/api/autodidacta/materias` da 409 con `tope: true`.
 *   - axe sin serious ni critical, en claro y en oscuro, a 390 y a 1280.
 *
 * Datos «stg-cq2-…» / @staging.invalid, borrados al final. Hace falta `npm run dev:staging` (en :3100).
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cq2-tope-de-materias.spec.ts --workers=1
 */
const SUFIJO = Date.now().toString(36)
const ALUMNO_ID = `stg-cq2-alumna-${SUFIJO}`
const E = AUTODIDACTA.escribirTemas

test.use({ locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
const enDias = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10)
const cuenta = { parseProgram: 0, generateQuiz: 0 }

async function sinGravesNiCriticos(p: Page, donde: string) {
  await p.waitForTimeout(300)
  const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.impact} · ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)
  expect(graves, `axe en ${donde}`).toEqual([])
}

async function sembrar(nombre: string) {
  const sql = await sqlPromesa
  const unidades = JSON.stringify([{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema 1' }] }])
  await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal, fecha_examen, created_at, updated_at)
    VALUES (${ALUMNO_ID}, ${nombre}, 'book-open', 'teal', '{}', ${unidades}, 'Superior', 'upload', 'active', TRUE, ${enDias(40)}, NOW(), NOW())
  `
}

let contexto: BrowserContext
let page: Page

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ALUMNO_ID}, ${`${ALUMNO_ID}@staging.invalid`}, 'Alumna Prueba CQ2', 'ALUMNO', true, NOW(), NOW())
  `
  for (const n of ['Materia uno CQ2', 'Materia dos CQ2', 'Materia tres CQ2', 'Materia cuatro CQ2']) await sembrar(n)
  contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  page = await contexto.newPage()
  page.on('request', (r) => {
    if (r.url().includes('/api/curriculum/parse-program')) cuenta.parseProgram += 1
    if (r.url().includes('/api/generate-quiz')) cuenta.generateQuiz += 1
  })
  await page.route('**/api/curriculum/parse-program', (ruta) => ruta.abort())
  await page.route('**/api/generate-quiz', (ruta) => ruta.abort())
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await contexto?.close().catch(() => {})
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ALUMNO_ID}`.catch((e) => console.warn('[cq2] limpieza de materias:', e))
  await sql`DELETE FROM users WHERE id = ${ALUMNO_ID}`.catch((e) => console.warn('[cq2] limpieza del usuario:', e))
})

test('CQ2 · con 4 crea la 5.ª escribiendo los temas; con 5 la lista dice el tope y el POST da 409', async () => {
  test.setTimeout(180_000)
  const sql = await sqlPromesa
  await sinPrimeraVez(contexto)
  await page.goto('/')
  await entrarConId(page, ALUMNO_ID)
  await page.goto('/autodidacta')

  // Con 4: el enlace de siempre y ninguna nota del tope.
  const agregar = page.getByRole('button', { name: AUTODIDACTA.lista.agregarOtra })
  await expect(agregar).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText(AUTODIDACTA.topeDeMaterias)).toHaveCount(0)
  await expect(page.getByText(AUTODIDACTA.contadorDeMaterias(4))).toBeVisible()
  await agregar.click()
  await page.getByRole('button', { name: E.boton }).click()
  await page.getByLabel(E.etiqueta, { exact: true }).fill('Unidad 1\nTema A\nTema B')
  await page.getByRole('button', { name: E.usar }).click()
  await expect(page.getByText(E.anotamos(1, 2))).toBeVisible()
  await page.getByLabel(AUTODIDACTA.nombre, { exact: true }).fill('Quinta materia CQ2')
  await page.getByLabel(AUTODIDACTA.fechaExamen, { exact: true }).fill(enDias(30))
  await page.getByRole('button', { name: AUTODIDACTA.crear }).click()
  await expect(page).toHaveURL(/\/autodidacta\/\d+/, { timeout: 60_000 })
  const [{ n }] = (await sql`SELECT COUNT(*)::int AS n FROM teacher_programs WHERE user_id = ${ALUMNO_ID} AND personal = TRUE`) as { n: number }[]
  expect(n).toBe(5)

  // Con 5: el texto en lugar del enlace, en claro y en oscuro, a 390 y a 1280.
  for (const ancho of [390, 1280]) {
    await page.setViewportSize({ width: ancho, height: 900 })
    await page.goto('/autodidacta')
    const nota = page.getByRole('note').filter({ hasText: AUTODIDACTA.topeDeMaterias })
    await expect(nota).toBeVisible({ timeout: 60_000 })
    await expect(page.getByText(AUTODIDACTA.contadorDeMaterias(5))).toBeVisible()
    await expect(page.getByRole('button', { name: AUTODIDACTA.lista.agregarOtra })).toHaveCount(0)
    await sinGravesNiCriticos(page, `el tope, en claro a ${ancho}`)
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.evaluate(() => localStorage.setItem('maestria-tema', 'oscuro'))
    await sinGravesNiCriticos(page, `el tope, en oscuro a ${ancho}`)
    await page.evaluate(() => localStorage.setItem('maestria-tema', 'claro'))
    await page.emulateMedia({ colorScheme: 'light' })
  }

  // La 6.ª, por la ruta: 409 con tope: true y nada escrito.
  const respuesta = await page.request.post('/api/autodidacta/materias', {
    data: { nombre: 'Sexta materia CQ2', fechaExamen: enDias(30), unidades: [{ name: 'U', topics: [{ name: 'T' }] }] },
  })
  expect(respuesta.status()).toBe(409)
  expect(await respuesta.json()).toEqual({ error: AUTODIDACTA.topeDeMaterias, tope: true })
  const [{ despues }] = (await sql`SELECT COUNT(*)::int AS despues FROM teacher_programs WHERE user_id = ${ALUMNO_ID} AND personal = TRUE`) as { despues: number }[]
  expect(despues).toBe(5)

  expect(cuenta).toEqual({ parseProgram: 0, generateQuiz: 0 })
})
