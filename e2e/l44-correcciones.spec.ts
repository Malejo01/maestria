import { randomBytes } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { BASE } from './base'

/**
 * L44 · C562: un alumno que pega un link o una palabra larga no le da scroll horizontal a «Corregir respuestas» (corta,
 * larga abierta y larga plegada), a 390 ni a 1280. Sin IA. Datos ficticios `eqa-l44-` / `@staging.invalid`, borrados al final.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l44-correcciones.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PREFIJO = 'eqa-l44-'
const SUFIJO = Date.now().toString(36)
const DOCENTE = `${PREFIJO}doc-${SUFIJO}`
const ALUMNA = `${PREFIJO}al-${SUFIJO}`
const LARGA = 'x'.repeat(300)
const sqlPromesa = sqlDeStaging()
type Sql = Awaited<typeof sqlPromesa>

async function limpiar(sql: Sql) {
  const ids = `${PREFIJO}%`
  await sql`DELETE FROM quiz_attempts WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM classrooms WHERE teacher_id LIKE ${ids}`
  await sql`DELETE FROM teacher_quizzes WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM teacher_programs WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM users WHERE id LIKE ${ids}`
}

async function sembrar(sql: Sql) {
  for (const [id, nombre, rol] of [[DOCENTE, 'Docente Ficticia L44', 'DOCENTE'], [ALUMNA, 'Alumna Ficticia L44', 'ALUMNO']] as const) {
    await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
              VALUES (${id}, ${`stg-${id}@staging.invalid`}, ${nombre}, ${rol}, true, ${rol === 'DOCENTE' ? 'curso' : null}, NOW(), NOW())`
  }
  const materia = `Materia Ficticia L44 ${SUFIJO}`
  const [tp] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status)
    VALUES (${DOCENTE}, ${materia}, 'book-open', 'teal', '{}'::jsonb, '[{"id":"u1","name":"Unidad 1","topics":[{"id":"t1","name":"Tema uno"}]}]'::jsonb, 'Superior', 'manual', 'active')
    RETURNING id`) as { id: number }[]
  const [grupo] = (await sql`INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
    VALUES (${DOCENTE}, ${tp.id}, 'Grupo Ficticio L44', ${randomBytes(4).toString('hex').slice(0, 6).toUpperCase()}, 'open') RETURNING id`) as { id: number }[]
  const preguntas = [
    { id: 'l44-corta', type: 'short_answer', question: 'Pegá el enlace que usaste.', acceptedAnswers: ['un enlace'] },
    { id: 'l44-larga', type: 'essay', question: 'Explicá con tus palabras.', rubrica: [{ criterio: 'Se entiende' }] },
  ]
  const [quiz] = (await sql`INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
    VALUES (${DOCENTE}, ${tp.id}, 'Tarea Ficticia L44', ${materia}, 'practico', 'saved', '[]', 2, ${JSON.stringify(preguntas)}::jsonb, NOW(), NOW()) RETURNING id`) as { id: number }[]
  const [asignacion] = (await sql`INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id) VALUES (${grupo.id}, ${quiz.id}) RETURNING id`) as { id: number }[]
  await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status) VALUES (${grupo.id}, ${ALUMNA}, 'Alumna Ficticia L44', true, 'active')`
  const [intento] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
    VALUES (${ALUMNA}, ${materia}, 'practico', ARRAY['Tema uno'], 2, 0, 1, 0, false, NOW(), ${grupo.id}, ${asignacion.id}) RETURNING id`) as { id: number }[]
  const corta = { selectedText: LARGA, acceptedAnswers: ['un enlace'], correccionIa: { isCorrect: false, feedback: `Escribiste ${LARGA}` } }
  await sql`INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, answer_payload, is_correct, explanation, topic_name, created_at)
    VALUES (${intento.id}, 0, 'l44-corta', 'Pegá el enlace que usaste.', 'short_answer', ${[]}, ${JSON.stringify(corta)}::jsonb, false, '', 'Tema uno', NOW())`
  await sql`INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, answer_payload, is_correct, explanation, topic_name, created_at)
    VALUES (${intento.id}, 1, 'l44-larga', 'Explicá con tus palabras.', 'essay', ${[]}, ${JSON.stringify({ selectedText: LARGA, rubrica: [{ criterio: 'Se entiende' }] })}::jsonb, NULL, '', 'Tema uno', NOW())`
}

test.beforeAll(async () => {
  const sql = await sqlPromesa
  await limpiar(sql)
  await sembrar(sql)
})
test.afterAll(async () => {
  const sql = await sqlPromesa
  await limpiar(sql)
  const [quedan] = (await sql`SELECT COUNT(*)::int AS n FROM users WHERE id LIKE ${`${PREFIJO}%`}`) as { n: number }[]
  expect(quedan.n).toBe(0)
})

for (const ancho of [390, 1280]) {
  test(`C562 · a ${ancho}, una palabra de 300 caracteres no da scroll horizontal`, async ({ browser }) => {
    test.setTimeout(300_000)
    const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 844 }, locale: 'es-AR' })
    await sinPrimeraVez(ctx)
    const page = await ctx.newPage()
    page.setDefaultTimeout(60_000)
    await entrarConId(page, DOCENTE)
    await page.goto('/teacher/correcciones', { timeout: 120_000 })
    await esperarHidratacion(page)
    const desborde = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

    await expect(contenido(page).locator('[data-corta]')).toBeVisible()
    const larga = contenido(page).locator('[data-ensayo]')
    await expect(larga.locator('[data-respuesta]')).toBeVisible()
    expect(await desborde(), 'con la larga abierta').toBeLessThanOrEqual(0)

    await larga.locator('button[aria-expanded="true"]').click()
    await expect(larga.locator('[data-respuesta]')).toBeHidden()
    expect(await desborde(), 'con la larga plegada').toBeLessThanOrEqual(0)
    await ctx.close()
  })
}
