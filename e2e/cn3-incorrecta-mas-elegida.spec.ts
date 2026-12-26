import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { PAGINA_DEL_GRUPO } from '../lib/textos'
import { BASE } from './base'

/**
 * CN3 · «Las que más erraron» en cada tarea del grupo (docs/tandas/tanda-cn-2026-12-20.md, C90 a C96). Sin IA.
 *
 * Una docente (`stg-cn3-docente-<sufijo>`, @staging.invalid) con un grupo de 4 alumnos y una tarea de 3 preguntas, con intentos y
 * respuestas sembrados por SQL:
 *   P1 la erran 3 de 4 · P2 la erran 4 de 4 (3 eligen la misma incorrecta, con las opciones mezcladas) · P3 no la erra nadie.
 * Una alumna rehizo la tarea con todo bien: cuenta el primer intento, no el segundo.
 *
 *   Al abrir la tarea, «Las que más erraron» trae la P1 primero con «La erraron 3 de 4 en el primer intento», la P2 después y no la P3.
 *   Sin nombres de alumnos en la sección. axe sin serious ni critical. A 1280 y a 390 px.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cn3-mas-erradas.spec.ts --workers=1
 */
const T = PAGINA_DEL_GRUPO.tareas.masErradas
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-cn3-docente-${SUFIJO}`
const ALUMNOS = ['uno', 'dos', 'tres', 'cuatro'].map((n) => ({ id: `stg-cn3-${n}-${SUFIJO}`, nombre: `Alumno ${n} CN3 ${SUFIJO}` }))
const MATERIA = `E2E CN3 Historia ${SUFIJO}`
const TITULO = `Tarea CN3 ${SUFIJO}`
const PREGUNTAS = [
  { id: 'cn3-q1', texto: '¿En qué año fue la Revolución de Mayo?', opciones: ['1810', '1816', '1853'], correcta: 0 },
  { id: 'cn3-q2', texto: '¿Quién fue el primer presidente?', opciones: ['Moreno', 'Rivadavia', 'Belgrano'], correcta: 1 },
  { id: 'cn3-q3', texto: '¿Dónde se declaró la Independencia?', opciones: ['Tucumán', 'Córdoba', 'Salta'], correcta: 0 },
]
// Qué marcó cada alumno en el primer intento: undefined = acertó.
const ERRORES: Record<number, number[]> = { 0: [0, 1], 1: [0, 1], 2: [0, 1], 3: [1] }

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let grupoId = 0
let asignacionId = 0

async function intento(sql: Awaited<typeof sqlPromesa>, alumnoId: string, haceHoras: number, erradas: number[], mezcladas = false) {
  const [fila] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
    VALUES (${alumnoId}, ${MATERIA}, 'teorico', ARRAY['Historia'], 3, ${3 - erradas.length}, ${erradas.length}, ${((3 - erradas.length) / 3) * 10}, ${erradas.length === 0}, NOW() - make_interval(hours => ${haceHoras}), ${grupoId}, ${asignacionId})
    RETURNING id
  `) as { id: number }[]
  for (const [i, p] of PREGUNTAS.entries()) {
    const erro = erradas.includes(i)
    // P2: el alumno 4 marca otra incorrecta («Moreno»); los demás, «Belgrano». Con `mezcladas` las opciones van en otro orden (la letra cambia, el texto no).
    const textoMarcado = i === 1 && erro ? (alumnoId.includes('-cuatro-') ? 'Moreno' : 'Belgrano') : erro ? p.opciones[(p.correcta + 1) % 3] : p.opciones[p.correcta]
    const opciones = mezcladas ? [...p.opciones].reverse() : p.opciones
    const marcada = opciones.indexOf(textoMarcado)
    const correcta = opciones.indexOf(p.opciones[p.correcta])
    await sql`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name)
      VALUES (${fila.id}, ${i}, ${p.id}, ${p.texto}, 'multiple_choice', ${JSON.stringify(opciones)}::jsonb, ${marcada}, ${correcta}, NULL, ${!erro}, 'Explicación', 'Historia')
    `
  }
}

test.beforeAll(async () => {
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba CN3', 'DOCENTE', true, 'particular', NOW(), NOW())
  `
  const [programa] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units) VALUES (${DOCENTE_ID}, ${MATERIA}, '{}'::jsonb, ${JSON.stringify([{ name: 'Unidad 1', topics: [{ id: 't', name: 'Historia' }] }])}::jsonb) RETURNING id
  `) as { id: number }[]
  const [grupo] = (await sql`
    INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
    VALUES (${DOCENTE_ID}, ${programa.id}, ${`E2E CN3 ${SUFIJO}`}, ${`CL${Math.random().toString(36).slice(2, 6).toUpperCase()}`}, 'open') RETURNING id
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
  const [asignacion] = (await sql`INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id) VALUES (${grupoId}, ${quiz.id}) RETURNING id`) as { id: number }[]
  asignacionId = Number(asignacion.id)
  for (const [i, a] of ALUMNOS.entries()) await intento(sql, a.id, 10 - i, ERRORES[i], i % 2 === 1)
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
  test(`«Las que más erraron» a ${ancho} px: la más errada primero, sin nombres, sin axe serio`, async ({ browser }) => {
    test.setTimeout(180_000)
    const ctx: BrowserContext = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 900 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
    try {
      await sinPrimeraVez(ctx)
      const page = await ctx.newPage()
      await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (boton) => boton.click())
      await page.goto('/')
      await entrarConId(page, DOCENTE_ID)
      await page.goto(`/teacher/grupos/${grupoId}?pestaña=tareas&tarea=${asignacionId}`)

      // EQB25.1: con «Quién hizo» arriba, los encabezados suben un nivel.
      const titulo = page.getByRole('heading', { level: 3, name: T.titulo })
      await expect(titulo).toBeVisible({ timeout: 60_000 })
      const seccion = page.locator('section[aria-labelledby^="mas-erradas-"]')
      const items = seccion.getByRole('listitem')
      await expect(items).toHaveCount(2)
      // P2 la erran los 4: va primero, con la incorrecta más elegida por texto (3 de 4), aunque la letra cambie por alumno.
      await expect(items.nth(0)).toContainText(PREGUNTAS[1].texto)
      await expect(items.nth(0)).toContainText(T.cuantos(4, 4))
      await expect(items.nth(0)).toContainText(T.masElegida('Belgrano', 3, 4))
      await expect(items.nth(0)).toContainText('3 de las 4 que se equivocaron')
      await expect(items.nth(1)).toContainText(PREGUNTAS[0].texto)
      await expect(items.nth(1)).toContainText(T.cuantos(3, 4))
      await expect(seccion).not.toContainText(PREGUNTAS[2].texto)
      for (const a of ALUMNOS) await expect(seccion).not.toContainText(a.nombre)

      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
      expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
    } finally {
      await ctx.close().catch(() => {})
    }
  })
}
