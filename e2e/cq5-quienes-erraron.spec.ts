import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { PAGINA_DEL_GRUPO } from '../lib/textos'
import { BASE } from './base'

/**
 * CQ5 · (D7) «Ver quiénes la erraron», al tocar la pregunta (docs/tandas/tanda-cq-2026-12-21.md). Sin IA.
 *
 * Una docente (`stg-cq5-docente-…`, @staging.invalid) con un grupo de 4 alumnos inventados y una tarea de 2 preguntas:
 * la pregunta 1 (índice 1) la erran 2 (Ana Prueba y Bruno Prueba); la 0 no la erra nadie.
 *
 *   Arriba, el número sin nombres. Al tocar «Ver quiénes la erraron» salen esos 2 nombres y nada más.
 *   Otra docente, con `page.request`, recibe 404 en la ruta de nombres. axe sin serious ni critical con la lista abierta.
 *   A 1280 y a 390 px, en claro y en oscuro.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cq5-quienes-erraron.spec.ts --workers=1
 */
const T = PAGINA_DEL_GRUPO.tareas.masErradas
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-cq5-docente-${SUFIJO}`
const OTRA_ID = `stg-cq5-otra-${SUFIJO}`
const NOMBRES = ['Ana', 'Bruno', 'Carla', 'Dora'].map((n) => `${n} Prueba`)
const ALUMNOS = NOMBRES.map((nombre, i) => ({ id: `stg-cq5-${i}-${SUFIJO}`, nombre }))
const MATERIA = `E2E CQ5 Historia ${SUFIJO}`
const TITULO = `Tarea CQ5 ${SUFIJO}`
const PREGUNTAS = [
  { id: 'cq5-q0', texto: '¿Dónde se declaró la Independencia?', opciones: ['Tucumán', 'Córdoba', 'Salta'], correcta: 0 },
  { id: 'cq5-q1', texto: '¿En qué año fue la Revolución de Mayo?', opciones: ['1810', '1816', '1853'], correcta: 0 },
]
// Quiénes erraron la pregunta de índice 1 (Ana y Bruno).
const ERRARON_P1 = new Set([0, 1])

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let grupoId = 0
let asignacionId = 0

test.beforeAll(async () => {
  const sql = await sqlPromesa
  for (const [id, nombre] of [[DOCENTE_ID, 'Docente Prueba CQ5'], [OTRA_ID, 'Otra Docente CQ5']]) {
    await sql`
      INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
      VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, 'DOCENTE', true, 'particular', NOW(), NOW())
    `
  }
  const [programa] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units) VALUES (${DOCENTE_ID}, ${MATERIA}, '{}'::jsonb, ${JSON.stringify([{ name: 'Unidad 1', topics: [{ id: 't', name: 'Historia' }] }])}::jsonb) RETURNING id
  `) as { id: number }[]
  const [grupo] = (await sql`
    INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
    VALUES (${DOCENTE_ID}, ${programa.id}, ${`E2E CQ5 ${SUFIJO}`}, ${`CQ${Math.random().toString(36).slice(2, 6).toUpperCase()}`}, 'open') RETURNING id
  `) as { id: number }[]
  grupoId = Number(grupo.id)
  for (const a of ALUMNOS) {
    await sql`INSERT INTO users (id, email, name, role, is_onboarded, is_guest, created_at, updated_at) VALUES (${a.id}, ${`${a.id}@staging.invalid`}, ${a.nombre}, 'ALUMNO', true, false, NOW(), NOW())`
    await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status) VALUES (${grupoId}, ${a.id}, ${a.nombre}, true, 'active')`
  }
  const preguntas = PREGUNTAS.map((p) => ({ id: p.id, type: 'multiple_choice', topic: 't', topicName: 'Historia', question: p.texto, options: p.opciones, correctAnswer: p.correcta, explanation: 'Explicación' }))
  const [quiz] = (await sql`
    INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${programa.id}, ${TITULO}, ${MATERIA}, 'teorico', 'saved', ${JSON.stringify([{ id: 't', name: 'Historia' }])}, 2, ${JSON.stringify(preguntas)}, NOW(), NOW())
    RETURNING id
  `) as { id: number }[]
  const [asignacion] = (await sql`INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id) VALUES (${grupoId}, ${quiz.id}) RETURNING id`) as { id: number }[]
  asignacionId = Number(asignacion.id)
  for (const [i, a] of ALUMNOS.entries()) {
    const erroP1 = ERRARON_P1.has(i)
    const [fila] = (await sql`
      INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
      VALUES (${a.id}, ${MATERIA}, 'teorico', ARRAY['Historia'], 2, ${erroP1 ? 1 : 2}, ${erroP1 ? 1 : 0}, ${erroP1 ? 5 : 10}, ${!erroP1}, NOW() - make_interval(hours => ${10 - i}), ${grupoId}, ${asignacionId})
      RETURNING id
    `) as { id: number }[]
    for (const [k, p] of PREGUNTAS.entries()) {
      const erro = k === 1 && erroP1
      const marcada = erro ? (p.correcta + 1) % 3 : p.correcta
      await sql`
        INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name)
        VALUES (${fila.id}, ${k}, ${p.id}, ${p.texto}, 'multiple_choice', ${JSON.stringify(p.opciones)}::jsonb, ${marcada}, ${p.correcta}, NULL, ${!erro}, 'Explicación', 'Historia')
      `
    }
  }
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await sql`DELETE FROM quiz_attempts WHERE user_id = ANY(${ALUMNOS.map((x) => x.id)})`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${[DOCENTE_ID, OTRA_ID]})`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ANY(${[DOCENTE_ID, OTRA_ID, ...ALUMNOS.map((x) => x.id)]})`.catch(() => {})
})

for (const ancho of [1280, 390]) {
  for (const esquema of ['light', 'dark'] as const) {
    test(`«Ver quiénes la erraron» a ${ancho} px en ${esquema === 'light' ? 'claro' : 'oscuro'}: dos nombres al tocar, sin nombres arriba, axe limpio`, async ({ browser }) => {
      test.setTimeout(180_000)
      const ctx: BrowserContext = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 900 }, colorScheme: esquema, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
      try {
        await sinPrimeraVez(ctx)
        const page = await ctx.newPage()
        await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (boton) => boton.click())
        const pedidosDeNombres: string[] = []
        page.on('request', (r) => {
          if (/\/assignments\/\d+\/preguntas\/\d+$/.test(new URL(r.url()).pathname)) pedidosDeNombres.push(r.url())
        })
        await page.goto('/')
        await entrarConId(page, DOCENTE_ID)
        await page.goto(`/teacher/grupos/${grupoId}?pestaña=tareas&tarea=${asignacionId}`)

        const seccion = page.locator('section[aria-labelledby^="mas-erradas-"]')
        await expect(seccion.getByRole('heading', { level: 4, name: T.titulo })).toBeVisible({ timeout: 60_000 })
        const item = seccion.getByRole('listitem').first()
        await expect(item).toContainText(PREGUNTAS[1].texto)
        await expect(item).toContainText(T.cuantos(2, 4))
        // Arriba, el número sin nombres; y al cargar no se pidió ninguno.
        for (const a of ALUMNOS) await expect(seccion).not.toContainText(a.nombre)
        expect(pedidosDeNombres).toEqual([])

        // El nombre cambia al abrir («Ocultar quiénes la erraron») y, desde CQ7b, recién cuando llega la lista: se lo sigue por el botón con `data-boton-quienes`
        // (la misma fila tiene «Ver cómo respondieron», otro botón con `aria-controls`).
        const boton = item.locator('[data-quienes-erraron] button[data-boton-quienes]')
        await expect(boton).toHaveText(T.verQuienes)
        await expect(boton).toHaveAttribute('aria-expanded', 'false')
        await boton.click()
        await expect(boton).toHaveAttribute('aria-expanded', 'true')
        await expect(item).toContainText(T.quienesEtiqueta(2))
        await expect(item.getByRole('listitem')).toHaveText([ALUMNOS[0].nombre, ALUMNOS[1].nombre])
        await expect(seccion).not.toContainText(ALUMNOS[2].nombre)
        await expect(seccion).not.toContainText(ALUMNOS[3].nombre)
        expect(pedidosDeNombres).toHaveLength(1)

        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
        expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])

        // Se cierra con el mismo botón y volver a abrir no pide de nuevo.
        await boton.click()
        await expect(item).not.toContainText(ALUMNOS[0].nombre)
        await boton.click()
        await expect(item).toContainText(ALUMNOS[0].nombre)
        expect(pedidosDeNombres).toHaveLength(1)
      } finally {
        await ctx.close().catch(() => {})
      }
    })
  }
}

test('otra docente recibe 404 en la ruta de nombres, y sin sesión de docente tampoco hay nombres', async ({ browser }) => {
  test.setTimeout(120_000)
  const ctx = await browser.newContext({ baseURL: BASE, locale: 'es-AR' })
  try {
    await sinPrimeraVez(ctx)
    const page = await ctx.newPage()
    await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (boton) => boton.click())
    await page.goto('/')
    await entrarConId(page, OTRA_ID)
    const respuesta = await page.request.get(`/api/teacher/classrooms/${grupoId}/assignments/${asignacionId}/preguntas/1`)
    expect(respuesta.status()).toBe(404)
    expect(await respuesta.text()).not.toContain(ALUMNOS[0].nombre)
  } finally {
    await ctx.close().catch(() => {})
  }
})
