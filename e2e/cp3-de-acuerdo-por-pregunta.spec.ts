import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { CORTAS_REVISADAS as T } from '../lib/textos'
import { BASE } from './base'

/**
 * CP3 · «Estoy de acuerdo con la IA en las N de esta pregunta» (docs/tandas/tanda-cp-2026-12-21.md). Sin IA.
 *
 * Una docente (`stg-cp3-docente-<sufijo>`), un grupo con 4 alumnos inventados y una tarea con una corta. Las 4 respuestas traen la
 * corrección de la IA guardada en `answer_payload` (3 «bien», 1 «mal»), sin marca de la docente y con `is_correct = false`
 * (la lista solo ofrece a revisar lo que no quedó correcto). Se confirma de una vez, con el diálogo y sus conteos; las 4 pasan a
 * «Ya revisadas», el intento de cada alumno se recalcula y una de «Ya revisadas» se cambia a Mal como hoy.
 * `grade-short-answer` se cuenta en 0. Las capturas van a `test-results/`.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cp3-de-acuerdo-por-pregunta.spec.ts --workers=1
 */
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-cp3-docente-${SUFIJO}`
const ALUMNOS = ['Uno', 'Dos', 'Tres', 'Cuatro'].map((n, i) => ({ id: `stg-cp3-${i}-${SUFIJO}`, nombre: `Alumno ${n} CP3 ${SUFIJO}`, ia: i < 3 }))
const MATERIA = `E2E CP3 Historia ${SUFIJO}`
const TITULO = `Tarea CP3 ${SUFIJO}`
const CONSIGNA = `¿Quién escribió el Martín Fierro? CP3 ${SUFIJO}`

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let grupoId = 0
let asignacionId = 0
const intentoDe = new Map<string, number>()

test.beforeAll(async () => {
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba CP3', 'DOCENTE', true, 'particular', NOW(), NOW())
  `
  const [programa] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units) VALUES (${DOCENTE_ID}, ${MATERIA}, '{}'::jsonb, ${JSON.stringify([{ name: 'Unidad 1', topics: [{ id: 't', name: 'Literatura' }] }])}::jsonb) RETURNING id
  `) as { id: number }[]
  const [grupo] = (await sql`
    INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
    VALUES (${DOCENTE_ID}, ${programa.id}, ${`E2E CP3 ${SUFIJO}`}, ${`CP${Math.random().toString(36).slice(2, 6).toUpperCase()}`}, 'open') RETURNING id
  `) as { id: number }[]
  grupoId = Number(grupo.id)
  const pregunta = { id: 'cp3-q0', type: 'short_answer', topic: 't', topicName: 'Literatura', question: CONSIGNA, acceptedAnswers: ['José Hernández'], explanation: 'Explicación' }
  const [quiz] = (await sql`
    INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${programa.id}, ${TITULO}, ${MATERIA}, 'teorico', 'saved', ${JSON.stringify([{ id: 't', name: 'Literatura' }])}, 1, ${JSON.stringify([pregunta])}, NOW(), NOW())
    RETURNING id
  `) as { id: number }[]
  const [asignacion] = (await sql`INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id) VALUES (${grupoId}, ${quiz.id}) RETURNING id`) as { id: number }[]
  asignacionId = Number(asignacion.id)
  for (const a of ALUMNOS) {
    await sql`INSERT INTO users (id, email, name, role, is_onboarded, is_guest, created_at, updated_at) VALUES (${a.id}, ${`${a.id}@staging.invalid`}, ${a.nombre}, 'ALUMNO', true, false, NOW(), NOW())`
    await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status) VALUES (${grupoId}, ${a.id}, ${a.nombre}, true, 'active')`
    const [intento] = (await sql`
      INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
      VALUES (${a.id}, ${MATERIA}, 'teorico', ARRAY['Literatura'], 1, 0, 1, 0, false, NOW(), ${grupoId}, ${asignacionId})
      RETURNING id
    `) as { id: number }[]
    intentoDe.set(a.id, Number(intento.id))
    const payload = {
      selectedText: `Respuesta de ${a.nombre}`,
      acceptedAnswers: ['José Hernández'],
      correccionIa: { isCorrect: a.ia, feedback: a.ia ? 'Es la autora correcta.' : 'No es el autor.' },
    }
    await sql`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name)
      VALUES (${intento.id}, 0, 'cp3-q0', ${CONSIGNA}, 'short_answer', NULL, NULL, NULL, ${JSON.stringify(payload)}::jsonb, false, 'Explicación', 'Literatura')
    `
  }
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  const ids = [DOCENTE_ID, ...ALUMNOS.map((a) => a.id)]
  await sql`DELETE FROM quiz_attempts WHERE user_id = ANY(${ids})`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${DOCENTE_ID}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ANY(${ids})`.catch(() => {})
})

async function abrir(browser: import('@playwright/test').Browser, ancho: number): Promise<BrowserContext> {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 900 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(ctx)
  return ctx
}

async function sinGraves(page: Page, que: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${que} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
}

async function notaDe(alumnoId: string): Promise<number> {
  const sql = await sqlPromesa
  const [f] = (await sql`SELECT score FROM quiz_attempts WHERE id = ${intentoDe.get(alumnoId)!}`) as { score: string }[]
  return Number(f.score)
}

// Una sola pasada confirma las 4: el spec corre serial y el ancho de 390 repite la lectura sin tocar lo ya confirmado.
test('confirmar de una vez las 4 de la pregunta, a 1280 px', async ({ browser }, testInfo) => {
  test.setTimeout(240_000)
  const ctx = await abrir(browser, 1280)
  try {
    const page = await ctx.newPage()
    const pedidosDeIA: string[] = []
    page.on('request', (r) => {
      if (/grade-short-answer|generate-quiz|parse-program/.test(r.url())) pedidosDeIA.push(r.url())
    })
    await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (b) => b.click())
    await page.goto('/')
    await entrarConId(page, DOCENTE_ID)
    await page.goto('/teacher/correcciones')
    await expect(page.locator('#contenido').getByRole('heading', { name: T.titulo })).toBeVisible({ timeout: 60_000 })
    await expect(page.locator('#contenido').getByText(T.cuenta(4))).toBeVisible()

    const boton = page.locator('#contenido').getByRole('button', { name: T.deAcuerdoEnLaPregunta(4) })
    await expect(boton).toBeVisible()
    expect((await boton.boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
    await sinGraves(page, 'claro')
    await page.screenshot({ path: testInfo.outputPath('cp3-lista-1280.png') })

    await boton.click()
    const dialogo = page.getByRole('alertdialog')
    await expect(dialogo).toBeVisible()
    await expect(dialogo).toContainText(T.confirmarEnBloque.titulo(4))
    await expect(dialogo).toContainText('3 quedan Bien y 1 queda Mal')
    await page.screenshot({ path: testInfo.outputPath('cp3-dialogo-1280.png') })
    await page.evaluate(() => (document.documentElement.dataset.theme = 'oscuro'))
    await page.waitForTimeout(300) // axe mide mal durante la transición del tema (como cc3-axe-bs3)
    await sinGraves(page, 'oscuro')
    await page.evaluate(() => delete document.documentElement.dataset.theme)

    await dialogo.getByRole('button', { name: T.confirmarEnBloque.si(4) }).click()
    await expect(page.locator('#contenido').getByText(T.yaRevisadas(4))).toBeVisible({ timeout: 60_000 })
    await expect(page.locator('#contenido').getByText(T.sinPendientes)).toBeVisible()
    await expect(page.locator('#contenido').locator('[data-aviso-de-revision]')).toContainText(T.confirmadasTodas(4))
    for (const a of ALUMNOS) expect(await notaDe(a.id)).toBe(a.ia ? 10 : 0)

    // Una de «Ya revisadas» se cambia a Mal como hoy.
    await page.locator('#contenido').locator('[data-ya-revisadas] summary').click()
    const tarjeta = page.locator('#contenido').locator('article', { hasText: ALUMNOS[0].nombre })
    await tarjeta.getByRole('radio', { name: T.valoraciones.mal }).check()
    await tarjeta.getByRole('button', { name: T.guardarDe(ALUMNOS[0].nombre) }).click()
    await expect(page.locator('#contenido').locator('[data-aviso-de-revision]')).toContainText('Listo:')
    await expect.poll(() => notaDe(ALUMNOS[0].id), { timeout: 30_000 }).toBe(0)

    expect(pedidosDeIA).toHaveLength(0)
  } finally {
    await ctx.close().catch(() => {})
  }
})

test('a 390 px el botón y el diálogo entran y miden 44 px; Volver no manda nada', async ({ browser }, testInfo) => {
  test.setTimeout(240_000)
  const sql = await sqlPromesa
  // Vuelven a esperar 2 respuestas con la IA en «bien» (la primera pasada ya se llevó las 4).
  for (const a of ALUMNOS.slice(0, 2)) {
    await sql`
      UPDATE quiz_answers SET is_correct = false,
        answer_payload = (answer_payload - 'corregidaPorDocente') || '{"correccionIa":{"isCorrect":true,"feedback":"Es la autora correcta."}}'::jsonb
      WHERE quiz_attempt_id = ${intentoDe.get(a.id)!}
    `
  }
  const ctx = await abrir(browser, 390)
  try {
    const page = await ctx.newPage()
    const pedidos: string[] = []
    page.on('request', (r) => {
      if (r.url().includes('/api/teacher/correcciones/cortas') && r.method() === 'POST') pedidos.push(r.url())
    })
    await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (b) => b.click())
    await page.goto('/')
    await entrarConId(page, DOCENTE_ID)
    await page.goto('/teacher/correcciones')
    await expect(page.locator('#contenido').getByRole('heading', { name: T.titulo })).toBeVisible({ timeout: 60_000 })
    const boton = page.locator('#contenido').getByRole('button', { name: T.deAcuerdoEnLaPregunta(2) })
    await expect(boton).toBeVisible()
    expect((await boton.boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
    await boton.click()
    const dialogo = page.getByRole('alertdialog')
    await expect(dialogo).toContainText('2 quedan Bien y 0 quedan Mal')
    await sinGraves(page, '390')
    await page.screenshot({ path: testInfo.outputPath('cp3-dialogo-390.png') })
    await dialogo.getByRole('button', { name: T.confirmarEnBloque.no }).click()
    await expect(dialogo).toHaveCount(0)
    await expect(boton).toBeFocused()
    // La señal positiva ya llegó: ahora sí se mira que no salió ningún pedido.
    expect(pedidos).toHaveLength(0)
  } finally {
    await ctx.close().catch(() => {})
  }
})
