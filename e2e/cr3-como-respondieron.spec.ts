import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { PAGINA_DEL_GRUPO } from '../lib/textos'
import { BASE } from './base'

/**
 * CR3 · «Ver cómo respondieron»: barras por opción, sin nombres (docs/tandas/tanda-cr-2026-12-21.md). Sin IA.
 *
 * Una docente (`stg-cr3-docente-…`, @staging.invalid) con un grupo de 5 alumnos inventados y una tarea de una pregunta de opción
 * múltiple con cuatro opciones (la correcta es la A). Erran 3: dos marcan la B y uno la C.
 *
 *   Al abrir «Ver cómo respondieron» salen cuatro filas: A 2 de 5 (correcta), B 2 de 5, C 1 de 5, D 0 de 5.
 *   El JSON de la lista (`page.request`) no trae nombres ni ids de alumno. axe sin serious ni critical con la lista abierta.
 *   A 1280 y a 390 px, en claro y en oscuro.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cr3-como-respondieron.spec.ts --workers=1
 */
const T = PAGINA_DEL_GRUPO.tareas.masErradas
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-cr3-docente-${SUFIJO}`
const NOMBRES = ['Ana', 'Bruno', 'Carla', 'Dora', 'Esteban'].map((n) => `${n} Prueba`)
const ALUMNOS = NOMBRES.map((nombre, i) => ({ id: `stg-cr3-${i}-${SUFIJO}`, nombre }))
const MATERIA = `E2E CR3 Historia ${SUFIJO}`
const TITULO = `Tarea CR3 ${SUFIJO}`
const PREGUNTA = { id: 'cr3-q0', texto: '¿En qué año fue la Revolución de Mayo?', opciones: ['1810', '1816', '1853', '1880'], correcta: 0 }
// Lo que marcó cada alumno: dos aciertan (A), dos eligen la B y uno la C.
const MARCADAS = [0, 0, 1, 1, 2]

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let grupoId = 0
let asignacionId = 0

test.beforeAll(async () => {
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba CR3', 'DOCENTE', true, 'particular', NOW(), NOW())
  `
  const [programa] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units) VALUES (${DOCENTE_ID}, ${MATERIA}, '{}'::jsonb, ${JSON.stringify([{ name: 'Unidad 1', topics: [{ id: 't', name: 'Historia' }] }])}::jsonb) RETURNING id
  `) as { id: number }[]
  const [grupo] = (await sql`
    INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
    VALUES (${DOCENTE_ID}, ${programa.id}, ${`E2E CR3 ${SUFIJO}`}, ${`CR${Math.random().toString(36).slice(2, 6).toUpperCase()}`}, 'open') RETURNING id
  `) as { id: number }[]
  grupoId = Number(grupo.id)
  for (const a of ALUMNOS) {
    await sql`INSERT INTO users (id, email, name, role, is_onboarded, is_guest, created_at, updated_at) VALUES (${a.id}, ${`${a.id}@staging.invalid`}, ${a.nombre}, 'ALUMNO', true, false, NOW(), NOW())`
    await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status) VALUES (${grupoId}, ${a.id}, ${a.nombre}, true, 'active')`
  }
  const preguntas = [{ id: PREGUNTA.id, type: 'multiple_choice', topic: 't', topicName: 'Historia', question: PREGUNTA.texto, options: PREGUNTA.opciones, correctAnswer: PREGUNTA.correcta, explanation: 'Explicación' }]
  const [quiz] = (await sql`
    INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${programa.id}, ${TITULO}, ${MATERIA}, 'teorico', 'saved', ${JSON.stringify([{ id: 't', name: 'Historia' }])}, 1, ${JSON.stringify(preguntas)}, NOW(), NOW())
    RETURNING id
  `) as { id: number }[]
  const [asignacion] = (await sql`INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id) VALUES (${grupoId}, ${quiz.id}) RETURNING id`) as { id: number }[]
  asignacionId = Number(asignacion.id)
  for (const [i, a] of ALUMNOS.entries()) {
    const acierta = MARCADAS[i] === PREGUNTA.correcta
    const [fila] = (await sql`
      INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
      VALUES (${a.id}, ${MATERIA}, 'teorico', ARRAY['Historia'], 1, ${acierta ? 1 : 0}, ${acierta ? 0 : 1}, ${acierta ? 10 : 0}, ${acierta}, NOW() - make_interval(hours => ${10 - i}), ${grupoId}, ${asignacionId})
      RETURNING id
    `) as { id: number }[]
    await sql`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name)
      VALUES (${fila.id}, 0, ${PREGUNTA.id}, ${PREGUNTA.texto}, 'multiple_choice', ${JSON.stringify(PREGUNTA.opciones)}::jsonb, ${MARCADAS[i]}, ${PREGUNTA.correcta}, NULL, ${acierta}, 'Explicación', 'Historia')
    `
  }
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await sql`DELETE FROM quiz_attempts WHERE user_id = ANY(${ALUMNOS.map((x) => x.id)})`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${DOCENTE_ID}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ANY(${[DOCENTE_ID, ...ALUMNOS.map((x) => x.id)]})`.catch(() => {})
})

for (const ancho of [1280, 390]) {
  for (const esquema of ['light', 'dark'] as const) {
    test(`«Ver cómo respondieron» a ${ancho} px en ${esquema === 'light' ? 'claro' : 'oscuro'}: cuatro filas con sus números, sin nombres, axe limpio`, async ({ browser }) => {
      test.setTimeout(180_000)
      const ctx: BrowserContext = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 900 }, colorScheme: esquema, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
      try {
        await sinPrimeraVez(ctx)
        const page = await ctx.newPage()
        await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (boton) => boton.click())
        const pedidosDeIA: string[] = []
        page.on('request', (r) => {
          if (/\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/.test(new URL(r.url()).pathname)) pedidosDeIA.push(r.url())
        })
        await page.goto('/')
        await entrarConId(page, DOCENTE_ID)
        await page.goto(`/teacher/grupos/${grupoId}?pestaña=tareas&tarea=${asignacionId}`)

        const seccion = page.locator('section[aria-labelledby^="mas-erradas-"]')
        await expect(seccion.getByRole('heading', { level: 3, name: T.titulo })).toBeVisible({ timeout: 60_000 })
        const item = seccion.getByRole('listitem').first()
        await expect(item).toContainText(T.cuantos(3, 5))

        const boton = item.getByRole('button', { name: T.comoRespondieronDe(1) })
        await expect(boton).toHaveAttribute('aria-expanded', 'false')
        await boton.click()
        const abierto = item.getByRole('button', { name: T.ocultarComoRespondieronDe(1) })
        await expect(abierto).toHaveAttribute('aria-expanded', 'true')

        const filas = item.locator('[data-opcion]')
        await expect(filas).toHaveCount(4)
        const esperadas = [
          [PREGUNTA.opciones[0], T.deCuantos(2, 5)],
          [PREGUNTA.opciones[1], T.deCuantos(2, 5)],
          [PREGUNTA.opciones[2], T.deCuantos(1, 5)],
          [PREGUNTA.opciones[3], T.deCuantos(0, 5)],
        ]
        for (const [i, [texto, cuantos]] of esperadas.entries()) {
          await expect(filas.nth(i)).toContainText(texto)
          await expect(filas.nth(i)).toContainText(cuantos)
        }
        await expect(filas.nth(0)).toContainText(T.correctaOpcion)
        await expect(item.locator('[data-opcion-correcta]')).toHaveCount(1)
        for (const a of ALUMNOS) await expect(seccion).not.toContainText(a.nombre)

        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
        expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])

        // La lista de la docente no trae nombres ni ids de alumno.
        const respuesta = await page.request.get(`/api/teacher/classrooms/${grupoId}/assignments/${asignacionId}/preguntas`)
        expect(respuesta.status()).toBe(200)
        const cuerpo = await respuesta.text()
        for (const a of ALUMNOS) {
          expect(cuerpo).not.toContain(a.nombre)
          expect(cuerpo).not.toContain(a.id)
        }
        expect(cuerpo).not.toContain('display_name')
        expect(cuerpo).not.toContain('user_id')

        // Cierra con el mismo botón; el foco queda en él.
        await abierto.click()
        await expect(filas).toHaveCount(0)
        await expect(boton).toBeFocused()
        expect(pedidosDeIA).toEqual([])
      } finally {
        await ctx.close().catch(() => {})
      }
    })
  }
}
