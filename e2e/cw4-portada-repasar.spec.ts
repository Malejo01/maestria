import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { REPASO } from '../lib/textos'
import { aparece, contenido, sqlDeStaging } from './ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'

/**
 * Tanda CW · CW4 · «Seguí con…» de la portada dice cuántas preguntas hay para repasar hoy en cada materia. IA en 0.
 *
 *   1. Un invitado entra al portal (nombre `stg-cw4-…`), arma una materia y se le siembran 2 preguntas falladas hace 10 días.
 *   2. La portada, en 390 y en 1280, muestra bajo la materia «Tenés 2 preguntas para repasar hoy»; el enlace sigue yendo a la materia.
 *   3. Un contexto sin cookie no ve «Seguí con…» ni el aviso.
 *   4. Ninguna ruta de IA se llamó.
 *
 *   E2E_BASE=http://localhost:3100 node scripts/qa/regresion-sin-ia.mjs --solo=cw4-portada-repasar,bv-portal
 *   (o) npx playwright test e2e/cw4-portada-repasar.spec.ts --workers=1   (con :3100 y MAESTRIA_PORTAL_INSTITUCION=1)
 *
 * Datos: el instituto `instituto-demo` (ficticio) y un invitado `stg-cw4-<sufijo>`, que se borra (con materias, intentos y respuestas) en el `afterAll`.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const SLUG = 'instituto-demo'
const NOMBRE = `stg-cw4-${Date.now().toString(36)}`
const MATERIA = 'Didáctica de la Matemática'

let sql: Awaited<ReturnType<typeof sqlDeStaging>> | undefined
let contexto: BrowserContext
let page: Page
let materiaId = 0
const llamadasDeIA: string[] = []

test.beforeAll(async ({ browser }) => {
  sql = await sqlDeStaging().catch(() => undefined)
  contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  page = await contexto.newPage()
  await contexto.route(/\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|quiz\/grade-short-answer)/, async (ruta) => {
    llamadasDeIA.push(ruta.request().url())
    await ruta.abort('blockedbyclient')
  })
})

test.afterAll(async () => {
  try {
    if (sql) {
      const filas = (await sql`SELECT id FROM users WHERE name = ${NOMBRE} AND is_guest = TRUE`) as { id: string }[]
      for (const { id } of filas) {
        await sql`DELETE FROM quiz_attempts WHERE user_id = ${id}`.catch((e) => console.log('[cw4] limpieza de intentos:', String(e).slice(0, 120)))
        await sql`DELETE FROM teacher_programs WHERE user_id = ${id} AND personal = TRUE`.catch((e) => console.log('[cw4] limpieza de materias:', String(e).slice(0, 120)))
        await sql`DELETE FROM users WHERE id = ${id} AND is_guest = TRUE`.catch((e) => console.log('[cw4] limpieza del invitado:', String(e).slice(0, 120)))
      }
    }
  } finally {
    await contexto?.close()
  }
})

test('1 · el invitado arma la materia y se le siembran dos preguntas para repasar', async () => {
  test.skip(!sql, 'sin la base de staging no se puede sembrar')
  const respuesta = await page.goto(`/i/${SLUG}`)
  expect(respuesta?.status(), 'la portada devolvió 404: falta MAESTRIA_PORTAL_INSTITUCION=1, la migración 074 o el seed del instituto').toBe(200)
  await esperarHidratacion(page)
  for (const boton of await page.getByRole('button', { name: /\(ficticio\)/ }).all()) {
    if ((await boton.getAttribute('aria-expanded')) !== 'true') await boton.click()
  }
  await page.getByRole('button', { name: new RegExp(`^${MATERIA}`) }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Tu nombre', { exact: true }).fill(NOMBRE)
  await dialogo.getByRole('button', { name: `Entrar a ${MATERIA}` }).click()
  await page.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
  materiaId = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
  expect(materiaId).toBeGreaterThan(0)

  const [fila] = (await sql!`SELECT user_id, subject_name FROM teacher_programs WHERE id = ${materiaId}`) as { user_id: string; subject_name: string }[]
  const [intento] = (await sql!`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at)
    VALUES (${fila.user_id}, ${fila.subject_name}, 'practico', ARRAY['stg-cw4-tema'], 2, 0, 2, 0, FALSE, NOW() - INTERVAL '10 days')
    RETURNING id
  `) as { id: number }[]
  for (const n of [1, 2]) {
    await sql!`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, topic_name, question_text, options, selected_answer, correct_answer, is_correct, explanation, created_at)
      VALUES (${intento.id}, ${n}, ${`stg-cw4-q${n}`}, 'stg-cw4-tema', ${`stg-cw4 ¿Cuánto es ${n} + ${n}?`}, ${JSON.stringify(['0', String(n + n), '9'])}::jsonb, 0, 1, FALSE, 'stg-cw4', NOW() - INTERVAL '10 days')
    `
  }
})

for (const [ancho, alto] of [
  [390, 844],
  [1280, 800],
] as const) {
  test(`2 · a ${ancho}: la portada dice cuántas hay para repasar bajo la materia, y el enlace va a ella`, async () => {
    test.skip(!materiaId, 'no se armó la materia')
    await page.setViewportSize({ width: ancho, height: alto })
    await page.goto(`/i/${SLUG}`)
    await esperarHidratacion(page)
    const enlace = contenido(page).getByRole('link', { name: new RegExp(MATERIA) })
    expect(await aparece(enlace, 15_000), 'no se ve «Seguí con…» con la materia').toBe(true)
    await expect(enlace.getByText(REPASO.aviso(2), { exact: true })).toBeVisible()
    await expect(enlace).toHaveAttribute('href', `/autodidacta/${materiaId}`)
    const { ancho: scroll, visible } = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
    expect(scroll).toBeLessThanOrEqual(visible)
  })
}

test('3 · un contexto sin cookie no ve «Seguí con…» ni el aviso', async ({ browser }) => {
  const anonimo = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR' })
  try {
    const p = await anonimo.newPage()
    await p.goto(`/i/${SLUG}`)
    await esperarHidratacion(p)
    await expect(contenido(p).getByRole('heading', { level: 1 })).toBeVisible()
    await expect(contenido(p).getByText(REPASO.aviso(2), { exact: true })).toHaveCount(0)
    await expect(contenido(p).getByRole('link', { name: new RegExp(MATERIA) })).toHaveCount(0)
  } finally {
    await anonimo.close()
  }
})

test('4 · ninguna ruta de IA se llamó', () => {
  expect(llamadasDeIA).toEqual([])
})
