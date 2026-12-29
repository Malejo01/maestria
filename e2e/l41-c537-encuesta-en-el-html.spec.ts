import { expect, test, type BrowserContext } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'
import { ENCUESTA } from '../lib/textos'

/**
 * L41 (C537) · El día después del examen, la encuesta ya está en el HTML del servidor. SIN IA (USD 0): la materia se crea por la API,
 * la fecha se pone por SQL y el HTML se pide sin ejecutar JavaScript.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l41-c537-encuesta-en-el-html.spec.ts --workers=1
 *
 * Datos «eqa-l41c537-» (una alumna ficticia), que se borran en el `afterAll`.
 */
const ID = `eqa-l41c537-${Date.now().toString(36)}`
const ayer = () => new Date(Date.now() - 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })

let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let contexto: BrowserContext

test.beforeAll(async () => {
  sql = await sqlDeStaging()
})

test.afterAll(async () => {
  await contexto?.close().catch(() => {})
  if (!sql) return
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ID}`
  await sql`DELETE FROM users WHERE id = ${ID}`
})

test('C537 · el día después del examen la encuesta llega en el HTML del servidor', async ({ browser }) => {
  test.setTimeout(180_000)
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ID}, ${`${ID}@example.com`}, 'Alumna Prueba L41', 'ALUMNO', true, NOW(), NOW())
  `
  contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(contexto)
  const page = await contexto.newPage()
  await page.goto('/')
  await entrarConId(page, ID)
  const enDosSemanas = new Date(Date.now() + 14 * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })
  const res = await page.request.post('/api/autodidacta/materias', {
    data: { nombre: 'E2E L41 · Biología', fechaExamen: enDosSemanas, unidades: [{ name: 'Unidad 1', topics: [{ name: 'Organelas' }] }], area: 'ciencias_naturales' },
  })
  expect(res.ok(), await res.text()).toBe(true)
  const materia = ((await res.json()) as { id: number }).id
  // La API no deja crear una materia con el examen pasado: la fecha va por SQL.
  await sql`UPDATE teacher_programs SET fecha_examen = ${ayer()}::date WHERE id = ${materia} AND user_id = ${ID}`

  const html = await (await page.request.get(`/autodidacta/${materia}`)).text()
  expect(html).toContain('data-encuesta="post_examen"')
  expect(html).toContain(ENCUESTA.postExamen.titulo)
})
