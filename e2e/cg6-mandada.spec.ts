import { expect, test } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'

/**
 * CG6 · «Mandada a…» en Guardadas y el aviso antes de volver a mandar a un grupo (docs/tandas/tanda-cg-2026-12-20.md). Sin IA.
 *
 * Una docente (`stg-cg6-docente-<sufijo>`, @staging.invalid) con una materia, dos grupos abiertos (B y A) y tres tareas:
 *   T1 · mandada al grupo B, con cierre el 25/12/2027 a las 23:59 (hora de Argentina);
 *   T2 · mandada a los dos grupos;
 *   T3 · nunca mandada.
 *
 *   Guardadas: T1 «Mandada a <grupo B>», T2 «Mandada a 2 grupos», T3 sin línea.
 *   Mandar T1: al elegir el grupo B, el aviso con «hasta el 25/12/27, 23:59»; al elegir el grupo A, ninguno. No se manda nada.
 *   Mandar T3: ningún aviso.
 *
 * Todo se siembra y se borra por SQL; la docente cae en cascada con su materia, sus grupos y sus tareas.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cg6-mandada.spec.ts --workers=1
 */
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-cg6-docente-${SUFIJO}`
const MATERIA = `E2E CG6 Historia ${SUFIJO}`
const GRUPO_B = `E2E CG6 B ${SUFIJO}`
const GRUPO_A = `E2E CG6 A ${SUFIJO}`
const T1 = `Tarea uno ${SUFIJO}`
const T2 = `Tarea dos ${SUFIJO}`
const T3 = `Tarea tres ${SUFIJO}`
// 26/12/2027 02:59 UTC = 25/12/2027 23:59 en Argentina. Tiene que quedar en el futuro: vencida, dice «Cerrada en».
const CIERRE = '2027-12-26T02:59:00Z'
const UNIDADES = [{ name: 'Unidad 1', topics: [{ id: 't', name: 'Revolución de Mayo' }] }]

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()

test.beforeAll(async () => {
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba CG6', 'DOCENTE', true, 'curso', NOW(), NOW())
  `
  const [programa] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units) VALUES (${DOCENTE_ID}, ${MATERIA}, '{}'::jsonb, ${JSON.stringify(UNIDADES)}::jsonb) RETURNING id
  `) as { id: number }[]
  const grupo = async (nombre: string) =>
    Number(
      ((await sql`
        INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
        VALUES (${DOCENTE_ID}, ${programa.id}, ${nombre}, ${`CG${Math.random().toString(36).slice(2, 6).toUpperCase()}`}, 'open') RETURNING id
      `) as { id: number }[])[0].id,
    )
  const gB = await grupo(GRUPO_B)
  const gA = await grupo(GRUPO_A)
  const preguntas = [{ id: 'cg6-q1', type: 'short_answer', topic: 't', topicName: 'Revolución de Mayo', question: '¿En qué año fue la Revolución de Mayo?', acceptedAnswers: ['1810'], explanation: 'Fue en 1810.' }]
  const tarea = async (titulo: string) =>
    Number(
      ((await sql`
        INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
        VALUES (${DOCENTE_ID}, ${programa.id}, ${titulo}, ${MATERIA}, 'teorico', 'saved', ${JSON.stringify([{ id: 't', name: 'Revolución de Mayo' }])}, 1, ${JSON.stringify(preguntas)}, NOW(), NOW())
        RETURNING id
      `) as { id: number }[])[0].id,
    )
  const t1 = await tarea(T1)
  const t2 = await tarea(T2)
  await tarea(T3)
  await sql`INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id, due_at) VALUES (${gB}, ${t1}, ${CIERRE})`
  await sql`INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id) VALUES (${gB}, ${t2})`
  await sql`INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id) VALUES (${gA}, ${t2})`
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await sql`DELETE FROM teacher_programs WHERE user_id = ${DOCENTE_ID}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ${DOCENTE_ID}`.catch(() => {})
})

test('CG6 · Guardadas dice a quién se mandó cada tarea, y mandar de nuevo avisa', async ({ page }) => {
  test.setTimeout(120_000)
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (boton) => boton.click())
  await page.goto('/')
  await entrarConId(page, DOCENTE_ID)
  await page.goto('/teacher?seccion=tareas')

  const tarjeta = (titulo: string) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: titulo }) })
  await expect(tarjeta(T1)).toBeVisible({ timeout: 60_000 })
  await expect(tarjeta(T1)).toContainText(`Mandada a ${GRUPO_B}`)
  await expect(tarjeta(T2)).toContainText(/Mandada a 2 (grupos|cursos)/)
  await expect(tarjeta(T3)).not.toContainText('Mandada a')

  // T1 → el diálogo: con el grupo B (que ya la tiene) avisa, con la fecha real en hora de Argentina; con el A, no.
  await tarjeta(T1).getByRole('button', { name: /^Mandar/ }).click()
  const dialogo = page.getByRole('dialog', { name: 'Mandar la tarea' })
  await expect(dialogo).toBeVisible()
  await dialogo.getByRole('button', { name: new RegExp(GRUPO_B) }).click()
  await expect(dialogo.getByText(`Ya está en ${GRUPO_B} (hasta el 25/12/27, 23:59). Si la mandás de nuevo no se duplica: cambian sus fechas y su máximo de intentos.`)).toBeVisible({ timeout: 30_000 })
  await expect(dialogo.getByRole('button', { name: 'Volver a mandar la tarea' })).toBeVisible()
  await dialogo.getByRole('button', { name: new RegExp(GRUPO_A) }).click()
  await expect(dialogo.getByText(/^Ya está en/)).toHaveCount(0)
  await expect(dialogo.getByRole('button', { name: 'Volver a mandar la tarea' })).toHaveCount(0)
  await page.keyboard.press('Escape')

  // T3, nunca mandada: ningún aviso en ningún grupo.
  await tarjeta(T3).getByRole('button', { name: /^Mandar/ }).click()
  const dialogo3 = page.getByRole('dialog', { name: 'Mandar la tarea' })
  await expect(dialogo3.getByRole('button', { name: new RegExp(GRUPO_B) })).toBeVisible({ timeout: 30_000 })
  await expect(dialogo3.getByText(/^Ya está en/)).toHaveCount(0)
  await dialogo3.getByRole('button', { name: new RegExp(GRUPO_A) }).click()
  await expect(dialogo3.getByText(/^Ya está en/)).toHaveCount(0)
})
