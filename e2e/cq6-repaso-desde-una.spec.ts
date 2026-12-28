import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext } from '@playwright/test'
import { entrarConId, guardarYSeguir, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { PAGINA_DEL_GRUPO } from '../lib/textos'
import { BASE } from './base'

/**
 * CQ6 · (D8) El repaso de las erradas se manda desde 1 pregunta, sin completar con IA (docs/tandas/tanda-cq-2026-12-21.md). Sin IA.
 *
 * Una docente (`stg-cq6-docente-<sufijo>`, @staging.invalid) con un grupo de 4 alumnos inventados y una tarea de 3 preguntas, con
 * intentos y respuestas sembrados por SQL: P1 la erran 3 de 4 · P2 la erran 2 de 4 · P3 no la erra nadie.
 *
 *   «Las que más erraron» trae 2: «Armar un repaso con estas (2)», generar y mandar al grupo.
 *   `/api/generate-quiz` se ataja con `page.route` y se cuenta en 0. La tarea queda con 2 preguntas. Con la cantidad subida a 4,
 *   la IA (atajada) arma solo las 2 que faltan. axe sin serious ni critical. A 1280 y a 390 px.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cq6-repaso-desde-una.spec.ts --workers=1
 */
const T = PAGINA_DEL_GRUPO.tareas.masErradas
const SUFIJO = Date.now().toString(36)
const DEL_TIPO_IA = (n: number) => ({ questions: Array.from({ length: n }, (_, i) => ({ id: `cq6-ia-${i}`, type: 'multiple_choice', topic: 't', topicName: 'Historia', question: `Pregunta nueva de la IA ${i + 1}`, options: ['a', 'b', 'c', 'd'], correctAnswer: 0, explanation: '' })) })
const DOCENTE_ID = `stg-cq6-docente-${SUFIJO}`
const ALUMNOS = ['uno', 'dos', 'tres', 'cuatro'].map((n) => ({ id: `stg-cq6-${n}-${SUFIJO}`, nombre: `Alumno ${n} CQ6 ${SUFIJO}` }))
const MATERIA = `E2E CQ6 Historia ${SUFIJO}`
const TITULO = `Tarea CQ6 ${SUFIJO}`
const PREGUNTAS = [
  { id: 'cq6-q1', texto: '¿En qué año fue la Revolución de Mayo?', opciones: ['1810', '1816', '1853'], correcta: 0 },
  { id: 'cq6-q2', texto: '¿Quién fue el primer presidente?', opciones: ['Moreno', 'Rivadavia', 'Belgrano'], correcta: 1 },
  { id: 'cq6-q3', texto: '¿Dónde se declaró la Independencia?', opciones: ['Tucumán', 'Córdoba', 'Salta'], correcta: 0 },
]
// Qué marcó cada alumno en el primer intento: undefined = acertó.
const ERRORES: Record<number, number[]> = { 0: [0, 1], 1: [0, 1], 2: [0], 3: [] }

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let grupoId = 0
let asignacionId = 0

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
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba CQ6', 'DOCENTE', true, 'particular', NOW(), NOW())
  `
  const [programa] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units) VALUES (${DOCENTE_ID}, ${MATERIA}, '{}'::jsonb, ${JSON.stringify([{ name: 'Unidad 1', topics: [{ id: 't', name: 'Historia' }] }])}::jsonb) RETURNING id
  `) as { id: number }[]
  const [grupo] = (await sql`
    INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
    VALUES (${DOCENTE_ID}, ${programa.id}, ${`E2E CQ6 ${SUFIJO}`}, ${`CL${Math.random().toString(36).slice(2, 6).toUpperCase()}`}, 'open') RETURNING id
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

/** Abre el repaso desde la tarea y llega a Armar con las 2 erradas ya cargadas. */
async function abrirElRepaso(page: import('@playwright/test').Page) {
  await page.goto(`/teacher/grupos/${grupoId}?pestaña=tareas&tarea=${asignacionId}`)
  const boton = page.getByRole('link', { name: T.armarRepaso(2) })
  await expect(boton).toBeVisible({ timeout: 60_000 })
  await boton.click()
  await page.waitForURL(/\/teacher\?.*armar=1/, { timeout: 60_000 })
  await expect(page.locator('[data-aviso-del-banco]')).toHaveText(`${T.cargadasPocasParticular(2)} ${T.puedenSumarMasPocas}`, { timeout: 60_000 })
  await expect(page.locator('[data-armar-con-banco] [data-sumar-del-banco]')).toHaveText('Del banco: 2 preguntas', { timeout: 60_000 })
}

async function armarYGenerar(page: import('@playwright/test').Page, cantidad: number | null) {
  // L27 (C443): con la cantidad que llegó cargada, el botón dice «Armar la tarea».
  await page.getByRole('button', { name: /^Armar la tarea/ }).click()
  const campo = page.getByRole('spinbutton', { name: 'Cantidad de preguntas' })
  // La cantidad arranca en lo que llegó (2), no en 5.
  await expect(campo).toHaveValue('2')
  if (cantidad === null) {
    // CQ7b · Con lo que llegó no se usa IA: sin enfoque, y el botón dice que se revisan.
    const dialogo = page.getByRole('dialog')
    await expect(dialogo).toContainText(T.dialogoSoloCargadas)
    await expect(dialogo.getByRole('radio')).toHaveCount(0)
    await dialogo.getByRole('button', { name: T.revisarCargadas(2) }).click()
    return
  }
  await campo.fill(String(cantidad))
  await expect(page.getByRole('dialog')).toContainText(T.dialogoArmaMas(cantidad - 2, 2))
  await page.getByRole('radio', { name: /^(Ejercicios|Examen práctico|Práctico:|Teórico|Examen teórico)/ }).first().click()
  await page.getByRole('button', { name: /^Generar \d+ preguntas?/ }).click()
}

for (const ancho of [1280, 390]) {
  test(`el repaso de 2 se manda así a ${ancho} px: sin pedir nada a la IA y con 2 preguntas en la tarea`, async ({ browser }) => {
    test.setTimeout(240_000)
    const ctx: BrowserContext = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 900 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
    try {
      await sinPrimeraVez(ctx)
      const page = await ctx.newPage()
      let pedidosIA = 0
      await page.route('**/api/generate-quiz', async (ruta) => {
        pedidosIA++
        await ruta.fulfill({ json: DEL_TIPO_IA(2) })
      })
      await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (boton) => boton.click())
      await page.goto('/')
      await entrarConId(page, DOCENTE_ID)
      const previas = ((await (await sqlPromesa)`SELECT id FROM classroom_assignments WHERE classroom_id = ${grupoId}`) as { id: number }[]).map((f) => f.id)
      await abrirElRepaso(page)

      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
      expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])

      await armarYGenerar(page, null)
      await expect(page.getByRole('heading', { name: 'Revisá y aprobá (2)' })).toBeVisible({ timeout: 120_000 })
      await guardarYSeguir(page, 'Mandar la tarea')
      await page.getByRole('dialog', { name: 'Mandar la tarea' }).getByRole('button', { name: 'Mandar la tarea' }).click()
      await expect(page.getByText(/^La tarea ya está en (el (grupo|curso)|la materia)\.$/)).toBeVisible({ timeout: 60_000 })

      expect(pedidosIA).toBe(0)
      const sql = await sqlPromesa
      const tareas = (await sql`
        SELECT jsonb_array_length(q.questions) AS n
        FROM classroom_assignments a JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
        WHERE a.classroom_id = ${grupoId} AND a.id <> ${asignacionId} AND NOT (a.id = ANY(${previas}::int[]))
      `) as { n: number }[]
      expect(tareas.map((t) => Number(t.n))).toEqual([2])
    } finally {
      await ctx.close().catch(() => {})
    }
  })
}

test('subiendo la cantidad a 4, la IA arma solo las 2 que faltan', async ({ browser }) => {
  test.setTimeout(240_000)
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 900 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  try {
    await sinPrimeraVez(ctx)
    const page = await ctx.newPage()
    const pedidos: { questionCount?: number }[] = []
    await page.route('**/api/generate-quiz', async (ruta) => {
      pedidos.push(ruta.request().postDataJSON() as { questionCount?: number })
      await ruta.fulfill({ json: DEL_TIPO_IA(2) })
    })
    await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (boton) => boton.click())
    await page.goto('/')
    await entrarConId(page, DOCENTE_ID)
    await abrirElRepaso(page)
    await armarYGenerar(page, 4)
    await expect(page.getByRole('heading', { name: 'Revisá y aprobá (4)' })).toBeVisible({ timeout: 120_000 })
    expect(pedidos).toHaveLength(1)
    expect(pedidos[0].questionCount).toBe(2)
  } finally {
    await ctx.close().catch(() => {})
  }
})
