import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { aparece, contenido, sqlDeStaging } from './ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'

/**
 * CW3 · «Repasar hoy» en la materia del portal, con un invitado y SIN IA (USD 0).
 *
 *   1. El invitado entra al portal de `instituto-demo` con el nombre `stg-cw3-<sufijo>` y abre una materia (la deja creada).
 *   2. Se le siembra un intento con una respuesta errada de hace 2 días, `subject` igual al nombre de la materia, y un resultado.
 *   3. Al volver a la materia (goto, no reload): «Repasar hoy» está dentro de `#contenido`, después de «Practicá lo que quieras».
 *   4. «Empezar el repaso» abre el cuestionario con esa pregunta.
 *   5. 390 y 1280, axe sin serious ni critical. Las rutas de IA y `/api/autodidacta/*\/uso` se pidieron 0 veces.
 *   6. Limpieza: el invitado y todo lo suyo se borran; después quedan 0 filas.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cw3-repaso-en-el-portal.spec.ts --workers=1
 *   (o con scripts/qa/regresion-sin-ia.mjs --solo=cw3-repaso-en-el-portal)
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const SLUG = 'instituto-demo'
const SUFIJO = Date.now().toString(36)
const NOMBRE = `stg-cw3-${SUFIJO}`
const MATERIA_DEL_PORTAL = 'Didáctica de la Matemática'
const PREGUNTA = { id: `stg-cw3-q-${SUFIJO}`, texto: `¿Cuánto es 7 por 8? (stg-cw3 ${SUFIJO})`, opciones: ['54', '56', '58', '64'], correcta: 1, marcada: 0 }
const GRAVES = new Set(['serious', 'critical'])

const pedidosDeIA: string[] = []
const pedidosDeUso: string[] = []

let sql: Awaited<ReturnType<typeof sqlDeStaging>> | undefined
let contexto: BrowserContext
let page: Page
let materiaId = 0
let invitadoId = ''
let nombreDeLaMateria = ''

test.beforeAll(async ({ browser }) => {
  sql = await sqlDeStaging().catch(() => undefined)
  contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  page = await contexto.newPage()
  page.on('request', (r) => {
    const ruta = new URL(r.url()).pathname
    if (/\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/.test(ruta)) pedidosDeIA.push(`${r.method()} ${ruta}`)
    if (/\/api\/autodidacta\/[^/]+\/uso/.test(ruta)) pedidosDeUso.push(`${r.method()} ${ruta}`)
  })
  // Defensa: si algo llegara a una ruta de IA, no sale (y el caso 5 lo anota).
  await page.route(/\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/, (ruta) => ruta.abort('blockedbyclient'))
})

/** Borra todo lo del invitado de la corrida (mejor esfuerzo, sirve también si un caso falló). */
async function limpiar() {
  if (!sql) return
  const filas = (await sql`SELECT id FROM users WHERE name = ${NOMBRE} AND is_guest = TRUE`) as { id: string }[]
  for (const { id } of filas) {
    await sql`DELETE FROM quiz_answers WHERE quiz_attempt_id IN (SELECT id FROM quiz_attempts WHERE user_id = ${id})`.catch(() => undefined)
    await sql`DELETE FROM quiz_attempts WHERE user_id = ${id}`.catch(() => undefined)
    await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${id}`.catch(() => undefined)
    await sql`DELETE FROM teacher_programs WHERE user_id = ${id} AND personal = TRUE`.catch(() => undefined)
    await sql`DELETE FROM users WHERE id = ${id} AND is_guest = TRUE`.catch(() => undefined)
  }
}

test.afterAll(async () => {
  try {
    await limpiar()
  } finally {
    await contexto?.close()
  }
})

async function sinGravesDeAxe(p: Page, pantalla: string) {
  const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  expect(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), `${pantalla}: axe`).toEqual([])
}

test('1 · el invitado entra al portal y abre una materia', async () => {
  test.skip(!sql, 'sin base de staging')
  const respuesta = await page.goto(`/i/${SLUG}`)
  expect(respuesta?.status(), 'la portada devolvió 404: falta MAESTRIA_PORTAL_INSTITUCION=1 o el seed del instituto').toBe(200)
  await esperarHidratacion(page)
  for (const carrera of ['Profesorado de Educación Primaria (ficticio)', 'Profesorado de Matemática (ficticio)']) {
    const boton = page.getByRole('button', { name: new RegExp(carrera.replace(/[()]/g, '\\$&')) })
    if ((await boton.getAttribute('aria-expanded')) !== 'true') await boton.click()
  }
  await page.getByRole('button', { name: new RegExp(`^${MATERIA_DEL_PORTAL}`) }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Tu nombre', { exact: true }).fill(NOMBRE)
  await dialogo.getByRole('button', { name: `Entrar a ${MATERIA_DEL_PORTAL}` }).click()
  await page.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
  materiaId = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
  expect(materiaId).toBeGreaterThan(0)
  await expect(page.getByRole('heading', { name: 'Practicá lo que quieras' })).toBeVisible()
  // Sin nada practicado todavía, no hay repaso.
  await expect(contenido(page).getByRole('heading', { name: 'Repasar hoy' })).toHaveCount(0)

  const [m] = (await sql!`SELECT user_id, subject_name FROM teacher_programs WHERE id = ${materiaId}`) as { user_id: string; subject_name: string }[]
  invitadoId = m.user_id
  nombreDeLaMateria = m.subject_name
  expect(invitadoId).toBeTruthy()
})

test('2 · se siembra una respuesta errada de hace 2 días del invitado', async () => {
  test.skip(!sql || !invitadoId, 'depende del caso 1')
  const s = sql!
  await s`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema) VALUES (${invitadoId}, ${materiaId}, 'practica', '[]'::jsonb)`
  const [intento] = (await s`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at)
    VALUES (${invitadoId}, ${nombreDeLaMateria}, 'mixto', ARRAY['Tema stg-cw3'], 1, 0, 1, 0, false, NOW() - INTERVAL '2 days')
    RETURNING id
  `) as { id: number }[]
  await s`
    INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name, created_at)
    VALUES (${intento.id}, 0, ${PREGUNTA.id}, ${PREGUNTA.texto}, 'multiple_choice', ${JSON.stringify(PREGUNTA.opciones)}::jsonb, ${PREGUNTA.marcada}, ${PREGUNTA.correcta}, NULL, false, 'Explicación', 'Tema stg-cw3', NOW() - INTERVAL '2 days')
  `
})

test('3 · al volver a la materia: «Repasar hoy» después de «Practicá lo que quieras», y el repaso abre la pregunta', async () => {
  test.skip(!invitadoId, 'depende del caso 1')
  await page.goto(`/autodidacta/${materiaId}`)
  await esperarHidratacion(page)
  const practicar = contenido(page).getByRole('heading', { name: 'Practicá lo que quieras' })
  const repaso = contenido(page).getByRole('heading', { name: 'Repasar hoy' })
  await expect(repaso).toBeVisible({ timeout: 30_000 })
  await expect(practicar).toBeVisible()
  const [yPracticar, yRepaso] = [(await practicar.boundingBox())!.y, (await repaso.boundingBox())!.y]
  expect(yPracticar, 'el repaso va después de «Practicá lo que quieras» (C176)').toBeLessThan(yRepaso)
  // Sin «Para hoy», plan, fecha ni pase (C8).
  await expect(contenido(page).locator('[data-para-hoy], #plan, [data-pase]')).toHaveCount(0)

  await contenido(page).getByRole('button', { name: 'Empezar el repaso' }).click()
  await expect(page.getByText(PREGUNTA.texto)).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('radio').first()).toBeVisible()
})

for (const [ancho, alto] of [[390, 844], [1280, 800]] as const) {
  test(`4 · ${ancho} px: «Repasar hoy» visible y axe sin serious ni critical`, async () => {
    test.skip(!invitadoId, 'depende del caso 1')
    await page.setViewportSize({ width: ancho, height: alto })
    await page.goto(`/autodidacta/${materiaId}`)
    await esperarHidratacion(page)
    expect(await aparece(contenido(page).getByRole('heading', { name: 'Repasar hoy' }), 30_000)).toBe(true)
    await expect(contenido(page).getByRole('button', { name: 'Empezar el repaso' })).toBeVisible()
    const { ancho: scroll, visible } = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
    expect(scroll, `desborde horizontal a ${ancho}`).toBeLessThanOrEqual(visible)
    await sinGravesDeAxe(page, `materia del portal a ${ancho}`)
  })
}

test('5 · ninguna ruta de IA ni de uso se pidió', () => {
  expect(pedidosDeIA, 'rutas de IA pedidas').toEqual([])
  expect(pedidosDeUso, 'rutas de uso pedidas').toEqual([])
})

test('6 · limpieza: el invitado y lo suyo se borran, 0 filas después', async () => {
  test.skip(!sql, 'sin base de staging')
  await limpiar()
  const [u] = (await sql!`SELECT COUNT(*)::int AS n FROM users WHERE name = ${NOMBRE}`) as { n: number }[]
  expect(u.n).toBe(0)
  if (invitadoId) {
    const [a] = (await sql!`SELECT COUNT(*)::int AS n FROM quiz_attempts WHERE user_id = ${invitadoId}`) as { n: number }[]
    const [p] = (await sql!`SELECT COUNT(*)::int AS n FROM teacher_programs WHERE user_id = ${invitadoId}`) as { n: number }[]
    const [r] = (await sql!`SELECT COUNT(*)::int AS n FROM autodidacta_resultados WHERE user_id = ${invitadoId}`) as { n: number }[]
    expect([a.n, p.n, r.n]).toEqual([0, 0, 0])
  }
})
