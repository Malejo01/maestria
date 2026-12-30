import { expect, test, type Browser, type Page } from '@playwright/test'
import { contenido, entrarConId } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { BASE } from './base'
import { limpiar, persona, sqlPromesa, UNIDADES, type Sql } from './l59-ayudas'
import { MANDAR_A_ALUMNOS, PAGINA_DEL_GRUPO, TAREA_PARA_VARIOS } from '../lib/textos'

/**
 * L62-3 · Una tarea mandada a 2 alumnos del grupo; entra un tercero y se la quiere mandar al grupo: «Mandala a los que
 * faltan» se la suma, sin duplicar. A 390 px, sin IA.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l62-mandar-a-los-que-faltan.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PREFIJO = `eqa-l62m-${Date.now().toString(36)}`
const TAREA = `Tarea Ficticia ${PREFIJO}`
const GRUPO = `Grupo Ficticio ${PREFIJO}`
const ALFABETO = 'ACDEFGHJKMNPQRTUVWXY34679'
const IA = /\/api\/(generate-quiz|explain-error|curriculum\/parse-program|quiz\/grade|quiz\/pista|teacher\/programs\/extract)/

test.afterAll(async () => expect(await limpiar(await sqlPromesa, PREFIJO)).toBe(0))

async function paginaDe(browser: Browser, id: string) {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await ctx.route(IA, (r) => r.abort())
  await sinPrimeraVez(ctx)
  const page = await ctx.newPage()
  page.setDefaultTimeout(60_000)
  await entrarConId(page, id)
  return { ctx, page }
}

async function sumarAlumno(sql: Sql, grupo: number, n: number) {
  const id = `${PREFIJO}-alu${n}`
  await persona(sql, id, `Alumna Ficticia ${n}`, 'ALUMNO')
  await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status, joined_at)
    VALUES (${grupo}, ${id}, ${`Alumna Ficticia ${n}`}, true, 'active', NOW() - make_interval(days => ${10 - n}))`
  return id
}

async function abrirElDialogo(page: Page, grupo: number) {
  await page.goto(`/teacher/grupos/${grupo}`, { timeout: 120_000 })
  await esperarHidratacion(page)
  await contenido(page).getByRole('button', { name: PAGINA_DEL_GRUPO.mandarTarea, exact: true }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(TAREA) }).click({ timeout: 120_000 })
  const dialogo = page.getByRole('dialog', { name: 'Mandar la tarea' })
  await expect(dialogo.getByText(MANDAR_A_ALUMNOS.quien.leyenda, { exact: true })).toBeVisible({ timeout: 120_000 })
  return dialogo
}

test('L62-3 · «Mandala a los que faltan» le llega a la tercera, una sola vez', async ({ browser }) => {
  test.setTimeout(360_000)
  const sql = await sqlPromesa
  const docente = `${PREFIJO}-doc`
  await persona(sql, docente, 'Docente Ficticia L62', 'DOCENTE')
  await sql`UPDATE users SET plan_nivel = 1, plan_vence_el = NOW() + INTERVAL '30 days' WHERE id = ${docente}`
  const [programa] = (await sql`INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units)
    VALUES (${docente}, ${`Materia Ficticia ${PREFIJO}`}, '{}'::jsonb, ${JSON.stringify(UNIDADES)}::jsonb) RETURNING id`) as { id: number }[]
  const codigo = Array.from({ length: 6 }, () => ALFABETO[Math.floor(Math.random() * ALFABETO.length)]).join('')
  const [grupo] = (await sql`INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
    VALUES (${docente}, ${programa.id}, ${GRUPO}, ${codigo}, 'open') RETURNING id`) as { id: number }[]
  const primeras = [await sumarAlumno(sql, grupo.id, 1), await sumarAlumno(sql, grupo.id, 2)]
  const preguntas = [{ id: 'l62-q1', type: 'short_answer', topic: 't1', topicName: 'Tema uno', question: '¿Cuánto es 2 + 2?', acceptedAnswers: ['4'], explanation: 'Da 4.' }]
  const [tarea] = (await sql`INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
    VALUES (${docente}, ${programa.id}, ${TAREA}, ${`Materia Ficticia ${PREFIJO}`}, 'teorico', 'saved', ${JSON.stringify([{ id: 't1', name: 'Tema uno' }])}, 1, ${JSON.stringify(preguntas)}, NOW(), NOW()) RETURNING id`) as { id: number }[]

  const destinatarios = async () => (await sql`
    SELECT a.id, x.user_id FROM classroom_assignments a
    LEFT JOIN classroom_assignment_alumnos x ON x.assignment_id = a.id
    WHERE a.classroom_id = ${grupo.id} AND a.teacher_quiz_id = ${tarea.id} ORDER BY x.user_id`) as { id: number; user_id: string | null }[]

  const { ctx, page } = await paginaDe(browser, docente)
  try {
    // 1. A las dos, una por una.
    let dialogo = await abrirElDialogo(page, grupo.id)
    await dialogo.getByRole('radio', { name: MANDAR_A_ALUMNOS.quien.elegirAlumnos }).check()
    for (const n of [1, 2]) await dialogo.getByRole('checkbox', { name: new RegExp(`Alumna Ficticia ${n}`) }).check()
    await dialogo.getByRole('button', { name: /Mandar la tarea/ }).click({ timeout: 120_000 })
    await expect.poll(async () => (await destinatarios()).map((f) => f.user_id), { timeout: 120_000 }).toEqual(primeras)

    // 2. Entra la tercera y la docente la quiere mandar al grupo.
    const tercera = await sumarAlumno(sql, grupo.id, 3)
    dialogo = await abrirElDialogo(page, grupo.id)
    await dialogo.getByRole('radio', { name: /Todo el (grupo|curso)/ }).check()
    await dialogo.getByRole('button', { name: /(Volver a mandar|Mandar) la tarea/ }).click({ timeout: 120_000 })
    await expect(dialogo.getByRole('alert').filter({ hasText: TAREA_PARA_VARIOS.yaMandada })).toBeVisible({ timeout: 120_000 })
    const faltan = dialogo.getByRole('button', { name: TAREA_PARA_VARIOS.mandarALosQueFaltan })
    await faltan.scrollIntoViewIfNeeded()
    await expect(faltan).toBeInViewport()
    // Sin tocar las fechas no se dice nada de ellas.
    await expect(dialogo.getByText(TAREA_PARA_VARIOS.conLasFechasQueTenia)).toHaveCount(0)
    await faltan.click()
    await expect.poll(async () => (await destinatarios()).map((f) => f.user_id), { timeout: 120_000 }).toEqual([...primeras, tercera])
    // Una sola asignación: nada duplicado.
    expect(new Set((await destinatarios()).map((f) => f.id)).size).toBe(1)
    await expect(faltan).toHaveCount(0)
  } finally {
    await ctx.close()
  }

  const alumna = await paginaDe(browser, `${PREFIJO}-alu3`)
  try {
    await alumna.page.goto(`/aula/${codigo}`, { timeout: 120_000 })
    await esperarHidratacion(alumna.page)
    // Ya es del curso: la pantalla del link la manda a sus tareas.
    await alumna.page.getByRole('link', { name: 'Ir a mis tareas' }).or(alumna.page.getByRole('button', { name: 'Ir a mis tareas' })).click({ timeout: 120_000 })
    await expect(alumna.page.getByText(TAREA).first()).toBeVisible({ timeout: 120_000 })
  } finally {
    await alumna.ctx.close()
  }
})
