import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BANCO, PAGINA_DEL_GRUPO } from '../lib/textos'
import { MIN_PREGUNTAS_POR_TAREA } from '../lib/modo-y-cantidad'
import { BASE } from './base'

/**
 * CM3 · «Armar un repaso con estas (N)» desde «Las que más erraron» (docs/tandas/tanda-cm-2026-12-20.md, C83–C89). Sin IA.
 *
 * Una docente (`stg-cm3-docente-<sufijo>`, @staging.invalid) con un grupo de 4 alumnos y una tarea de 3 preguntas, con intentos y
 * respuestas sembrados por SQL:
 *   P1 la erran 3 de 4 · P2 la erran 2 de 4 · P3 no la erra nadie.
 * Una alumna rehizo la tarea con todo bien: cuenta el primer intento, no el segundo.
 *
 *   El botón dice «(2)» (P1 y P2), tocarlo abre Armar con esas 2 cargadas, `/api/generate-quiz` se cuenta en 0 y no se guarda ni se manda nada.
 *   axe sin serious ni critical. A 1280 y a 390 px.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cm3-armar-repaso.spec.ts --workers=1
 */
const T = PAGINA_DEL_GRUPO.tareas.masErradas
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-cm3-docente-${SUFIJO}`
const ALUMNOS = ['uno', 'dos', 'tres', 'cuatro'].map((n) => ({ id: `stg-cm3-${n}-${SUFIJO}`, nombre: `Alumno ${n} CM3 ${SUFIJO}` }))
const MATERIA = `E2E CM3 Historia ${SUFIJO}`
const TITULO = `Tarea CM3 ${SUFIJO}`
const PREGUNTAS = [
  { id: 'cm3-q1', texto: '¿En qué año fue la Revolución de Mayo?', opciones: ['1810', '1816', '1853'], correcta: 0 },
  { id: 'cm3-q2', texto: '¿Quién fue el primer presidente?', opciones: ['Moreno', 'Rivadavia', 'Belgrano'], correcta: 1 },
  { id: 'cm3-q3', texto: '¿Dónde se declaró la Independencia?', opciones: ['Tucumán', 'Córdoba', 'Salta'], correcta: 0 },
]
// Qué marcó cada alumno en el primer intento: undefined = acertó.
const ERRORES: Record<number, number[]> = { 0: [0, 1], 1: [0, 1], 2: [0], 3: [] }

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let grupoId = 0
let asignacionId = 0
let quizId = 0

async function intento(sql: Awaited<typeof sqlPromesa>, alumnoId: string, haceHoras: number, erradas: number[]) {
  const [fila] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
    VALUES (${alumnoId}, ${MATERIA}, 'teorico', ARRAY['Historia'], 3, ${3 - erradas.length}, ${erradas.length}, ${((3 - erradas.length) / 3) * 10}, ${erradas.length === 0}, NOW() - make_interval(hours => ${haceHoras}), ${grupoId}, ${asignacionId})
    RETURNING id
  `) as { id: number }[]
  for (const [i, p] of PREGUNTAS.entries()) {
    const erro = erradas.includes(i)
    const marcada = erro ? (p.correcta + 1) % 3 : p.correcta
    await sql`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name)
      VALUES (${fila.id}, ${i}, ${p.id}, ${p.texto}, 'multiple_choice', ${JSON.stringify(p.opciones)}::jsonb, ${marcada}, ${p.correcta}, NULL, ${!erro}, 'Explicación', 'Historia')
    `
  }
}

test.beforeAll(async () => {
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba CM3', 'DOCENTE', true, 'particular', NOW(), NOW())
  `
  const [programa] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units) VALUES (${DOCENTE_ID}, ${MATERIA}, '{}'::jsonb, ${JSON.stringify([{ name: 'Unidad 1', topics: [{ id: 't', name: 'Historia' }] }])}::jsonb) RETURNING id
  `) as { id: number }[]
  const [grupo] = (await sql`
    INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
    VALUES (${DOCENTE_ID}, ${programa.id}, ${`E2E CM3 ${SUFIJO}`}, ${`CL${Math.random().toString(36).slice(2, 6).toUpperCase()}`}, 'open') RETURNING id
  `) as { id: number }[]
  grupoId = Number(grupo.id)
  for (const a of ALUMNOS) {
    await sql`INSERT INTO users (id, email, name, role, is_onboarded, is_guest, created_at, updated_at) VALUES (${a.id}, ${`${a.id}@staging.invalid`}, ${a.nombre}, 'ALUMNO', true, false, NOW(), NOW())`
    await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status) VALUES (${grupoId}, ${a.id}, ${a.nombre}, true, 'active')`
  }
  const preguntas = PREGUNTAS.map((p) => ({ id: p.id, type: 'multiple_choice', topic: 't', topicName: 'Historia', question: p.texto, options: p.opciones, correctAnswer: p.correcta, explanation: 'Explicación' }))
  const [quiz] = (await sql`
    INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${programa.id}, ${TITULO}, ${MATERIA}, 'teorico', 'saved', ${JSON.stringify([{ id: 't', name: 'Historia' }])}, 3, ${JSON.stringify(preguntas)}, NOW(), NOW())
    RETURNING id
  `) as { id: number }[]
  quizId = Number(quiz.id)
  const [asignacion] = (await sql`INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id) VALUES (${grupoId}, ${quiz.id}) RETURNING id`) as { id: number }[]
  asignacionId = Number(asignacion.id)
  for (const [i, a] of ALUMNOS.entries()) await intento(sql, a.id, 10 - i, ERRORES[i])
  // El alumno 1 rehízo la tarea y la sacó perfecta: el primer intento es el que cuenta.
  await intento(sql, ALUMNOS[0].id, 1, [])
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await sql`DELETE FROM quiz_attempts WHERE user_id = ANY(${ALUMNOS.map((x) => x.id)})`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${DOCENTE_ID}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ANY(${[DOCENTE_ID, ...ALUMNOS.map((x) => x.id)]})`.catch(() => {})
})

for (const ancho of [1280, 390]) {
  test(`«Armar un repaso con estas» a ${ancho} px: lleva a Armar con las erradas, sin IA ni guardar nada`, async ({ browser }) => {
    test.setTimeout(180_000)
    const ctx: BrowserContext = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 900 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
    try {
      await sinPrimeraVez(ctx)
      const page = await ctx.newPage()
      const pedidos: { url: string; metodo: string }[] = []
      page.on('request', (r) => pedidos.push({ url: r.url(), metodo: r.method() }))
      await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (boton) => boton.click())
      await page.goto('/')
      await entrarConId(page, DOCENTE_ID)
      await page.goto(`/teacher/grupos/${grupoId}?pestaña=tareas&tarea=${asignacionId}`)

      const boton = page.getByRole('link', { name: T.armarRepaso(2) })
      await expect(boton).toHaveAccessibleDescription(T.armarRepasoAyuda)
      await expect(boton).toBeVisible({ timeout: 60_000 })
      expect((await boton.boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
      expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])

      await boton.click()
      await page.waitForURL(/\/teacher\?.*armar=1/, { timeout: 60_000 })
      const q = new URL(page.url()).searchParams
      expect(q.get('banco')).toBe('1')
      expect(q.get('origen')).toBe('repaso')
      expect(q.getAll('preguntas')).toEqual([`${quizId}:0`, `${quizId}:1`])
      await expect(page.locator('[data-aviso-del-banco]')).toHaveText(`${T.cargadas(2)} ${BANCO.faltanIA(MIN_PREGUNTAS_POR_TAREA)}`, { timeout: 60_000 })
      await expect(page.locator('[data-armar-con-banco] [data-sumar-del-banco]')).toHaveText('Del banco: 2 preguntas', { timeout: 60_000 })

      // Nada se generó, se guardó ni se mandó.
      expect(pedidos.filter((p) => p.url.includes('/api/generate-quiz'))).toHaveLength(0)
      expect(pedidos.filter((p) => p.metodo !== 'GET' && p.url.includes('/api/teacher') && !p.url.includes('/api/teacher/banco'))).toEqual([])
    } finally {
      await ctx.close().catch(() => {})
    }
  })
}
