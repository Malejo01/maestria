import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { REVISION_DEL_ALUMNO } from '../lib/textos'
import { BASE } from './base'

/**
 * CO3 · «Armarle un repaso con lo que erró» desde «Lo que erró en esta tarea» (docs/tandas/tanda-co-2026-12-20.md, C101). Sin IA.
 *
 * Una docente (`stg-co3-docente-<sufijo>`) con un grupo de 2 alumnos y una tarea de 5 preguntas sembrada por SQL. Un alumno erró las
 * preguntas 1, 3 y 3 (en dos intentos): el botón dice «(2)». Armar abre con esas 2 cargadas y «Para {nombre}»; con otro alumno que no
 * está en esa materia, Armar abre sin alumno elegido. `/api/generate-quiz` se cuenta en 0. Las capturas van a `test-results/`.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/co3-repaso-del-alumno.spec.ts --workers=1
 */
const T = REVISION_DEL_ALUMNO.erradas
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-co3-docente-${SUFIJO}`
const ALUMNO = { id: `stg-co3-uno-${SUFIJO}`, nombre: `Alumno uno CO3 ${SUFIJO}` }
const OTRO = { id: `stg-co3-dos-${SUFIJO}`, nombre: `Alumno dos CO3 ${SUFIJO}` }
const AJENO = { id: `stg-co3-ajeno-${SUFIJO}`, nombre: `Alumno ajeno CO3 ${SUFIJO}` }
const MATERIA = `E2E CO3 Historia ${SUFIJO}`
const TITULO = `Tarea CO3 ${SUFIJO}`
const PREGUNTAS = [0, 1, 2, 3, 4].map((i) => ({ id: `co3-q${i}`, texto: `Pregunta CO3 ${SUFIJO} número ${i + 1}`, opciones: ['A', 'B', 'C'], correcta: 0 }))

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let grupoId = 0
let asignacionId = 0
let quizId = 0

async function intento(sql: Awaited<typeof sqlPromesa>, indices: number[], haceHoras: number) {
  const [fila] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
    VALUES (${ALUMNO.id}, ${MATERIA}, 'teorico', ARRAY['Historia'], 5, ${5 - indices.length}, ${indices.length}, 4, false, NOW() - make_interval(hours => ${haceHoras}), ${grupoId}, ${asignacionId})
    RETURNING id
  `) as { id: number }[]
  for (const [i, p] of PREGUNTAS.entries()) {
    const erro = indices.includes(i)
    await sql`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name)
      VALUES (${fila.id}, ${i}, ${p.id}, ${p.texto}, 'multiple_choice', ${JSON.stringify(p.opciones)}::jsonb, ${erro ? 1 : 0}, 0, NULL, ${!erro}, 'Explicación', 'Historia')
    `
  }
}

test.beforeAll(async () => {
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba CO3', 'DOCENTE', true, 'particular', NOW(), NOW())
  `
  const [programa] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units) VALUES (${DOCENTE_ID}, ${MATERIA}, '{}'::jsonb, ${JSON.stringify([{ name: 'Unidad 1', topics: [{ id: 't', name: 'Historia' }] }])}::jsonb) RETURNING id
  `) as { id: number }[]
  const [grupo] = (await sql`
    INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
    VALUES (${DOCENTE_ID}, ${programa.id}, ${`E2E CO3 ${SUFIJO}`}, ${`CL${Math.random().toString(36).slice(2, 6).toUpperCase()}`}, 'open') RETURNING id
  `) as { id: number }[]
  grupoId = Number(grupo.id)
  for (const a of [ALUMNO, OTRO, AJENO]) {
    await sql`INSERT INTO users (id, email, name, role, is_onboarded, is_guest, created_at, updated_at) VALUES (${a.id}, ${`${a.id}@staging.invalid`}, ${a.nombre}, 'ALUMNO', true, false, NOW(), NOW())`
    if (a !== AJENO) await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status) VALUES (${grupoId}, ${a.id}, ${a.nombre}, true, 'active')`
  }
  const preguntas = PREGUNTAS.map((p) => ({ id: p.id, type: 'multiple_choice', topic: 't', topicName: 'Historia', question: p.texto, options: p.opciones, correctAnswer: p.correcta, explanation: 'Explicación' }))
  const [quiz] = (await sql`
    INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${programa.id}, ${TITULO}, ${MATERIA}, 'teorico', 'saved', ${JSON.stringify([{ id: 't', name: 'Historia' }])}, 5, ${JSON.stringify(preguntas)}, NOW(), NOW())
    RETURNING id
  `) as { id: number }[]
  quizId = Number(quiz.id)
  const [asignacion] = (await sql`INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id) VALUES (${grupoId}, ${quiz.id}) RETURNING id`) as { id: number }[]
  asignacionId = Number(asignacion.id)
  // Erró las preguntas 1 y 3 en el primer intento y la 3 otra vez en el segundo: 3 filas, 2 preguntas distintas.
  await intento(sql, [0, 2], 5)
  await intento(sql, [2], 1)
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  const ids = [DOCENTE_ID, ALUMNO.id, OTRO.id, AJENO.id]
  await sql`DELETE FROM quiz_attempts WHERE user_id = ANY(${ids})`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${DOCENTE_ID}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ANY(${ids})`.catch(() => {})
})

async function abrir(browser: import('@playwright/test').Browser, ancho: number): Promise<BrowserContext> {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 900 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(ctx)
  return ctx
}

for (const ancho of [1280, 390]) {
  test(`el repaso del alumno abre Armar con las preguntas que erró y «Para {nombre}» a ${ancho} px`, async ({ browser }, testInfo) => {
    test.setTimeout(180_000)
    const ctx = await abrir(browser, ancho)
    try {
      const page = await ctx.newPage()
      const pedidosDeIA: string[] = []
      await page.route('**/api/generate-quiz**', (ruta) => ruta.abort())
      page.on('request', (r) => {
        if (r.url().includes('/api/generate-quiz')) pedidosDeIA.push(r.url())
      })
      await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (b) => b.click())
      await page.goto('/')
      await entrarConId(page, DOCENTE_ID)
      await page.goto(`/teacher/correcciones?alumno=${encodeURIComponent(ALUMNO.id)}&tarea=${asignacionId}`)
      await expect(page.getByRole('heading', { name: T.titulo })).toBeVisible({ timeout: 60_000 })
      // L17-c (C387): el encabezado cuenta preguntas distintas, no respuestas erradas (3 filas, 2 preguntas).
      await expect(page.getByText(T.cuenta(2))).toBeVisible()

      const boton = page.getByRole('link', { name: T.armarRepaso(2) })
      await expect(boton).toBeVisible()
      await expect(boton).toHaveAccessibleDescription(T.armarRepasoAyuda(ALUMNO.nombre))
      expect((await boton.boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
      expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
      await page.screenshot({ path: testInfo.outputPath(`co3-erradas-${ancho}.png`) })

      await boton.click()
      await page.waitForURL(/\/teacher\?.*armar=1/, { timeout: 60_000 })
      const q = new URL(page.url()).searchParams
      expect(q.get('origen')).toBe('repaso')
      expect(q.getAll('preguntas')).toEqual([`${quizId}:0`, `${quizId}:2`])
      await expect(page.locator('[data-aviso-del-banco]')).toBeVisible({ timeout: 60_000 })
      await expect(page.locator('[data-armar-con-banco] [data-sumar-del-banco]')).toHaveText('Del banco: 2 preguntas', { timeout: 60_000 })
      await expect(page.locator('[data-tarea-para-alumno]')).toContainText(`Para ${ALUMNO.nombre}`, { timeout: 60_000 })
      await page.screenshot({ path: testInfo.outputPath(`co3-armar-${ancho}.png`) })
      expect(pedidosDeIA).toHaveLength(0)
    } finally {
      await ctx.close().catch(() => {})
    }
  })
}

test('con un alumno que no está en esa materia, Armar abre con las preguntas y sin alumno elegido', async ({ browser }) => {
  test.setTimeout(180_000)
  const ctx = await abrir(browser, 1280)
  try {
    const page = await ctx.newPage()
    const pedidosDeIA: string[] = []
    await page.route('**/api/generate-quiz**', (ruta) => ruta.abort())
    page.on('request', (r) => {
      if (r.url().includes('/api/generate-quiz')) pedidosDeIA.push(r.url())
    })
    await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (b) => b.click())
    await page.goto('/')
    await entrarConId(page, DOCENTE_ID)
    const alumnos = page.waitForResponse((r) => r.url().includes('/api/teacher/alumnos'), { timeout: 60_000 })
    await page.goto(`/teacher?seccion=tareas&armar=1&banco=1&materia=${await materiaDe(grupoId)}&origen=repaso&alumno=${encodeURIComponent(AJENO.id)}&preguntas=${quizId}:0&preguntas=${quizId}:2`)
    await alumnos
    await expect(page.locator('[data-armar-con-banco] [data-sumar-del-banco]')).toHaveText('Del banco: 2 preguntas', { timeout: 60_000 })
    // La señal positiva ya llegó: ahora sí se mira lo que no tiene que estar.
    await expect(page.locator('[data-tarea-para-alumno]')).toHaveCount(0)
    expect(pedidosDeIA).toHaveLength(0)
  } finally {
    await ctx.close().catch(() => {})
  }
})

async function materiaDe(grupo: number): Promise<number> {
  const sql = await sqlPromesa
  const [f] = (await sql`SELECT teacher_program_id FROM classrooms WHERE id = ${grupo}`) as { teacher_program_id: number }[]
  return Number(f.teacher_program_id)
}
