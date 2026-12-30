import { expect, test } from '@playwright/test'
import { contenido, entrarConId } from './ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { contexto, limpiar, persona, sqlPromesa, UNIDADES } from './l59-ayudas'
import { FUERA_DEL_CUPO, PAGINA_DEL_GRUPO } from '../lib/textos'

/**
 * L59 (O3, K12) · Plan pago de 5 alumnos con 6 en el grupo: al mandar una tarea sale el aviso y la última en llegar no la ve.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l59-o3-fuera-del-cupo.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PREFIJO = `eqa-l59o3-${Date.now().toString(36)}`
const TAREA = `Tarea Ficticia ${PREFIJO}`
// Sin los caracteres que se confunden: el código del grupo se valida al entrar.
const ALFABETO = 'ACDEFGHJKMNPQRTUVWXY34679'

test.afterAll(async () => expect(await limpiar(await sqlPromesa, PREFIJO)).toBe(0))

test('O3 · el diálogo avisa que 1 queda fuera del cupo y esa alumna no ve la tarea', async ({ browser }) => {
  test.setTimeout(300_000)
  const sql = await sqlPromesa
  const docente = `${PREFIJO}-doc`
  await persona(sql, docente, 'Docente Ficticia L59', 'DOCENTE')
  await sql`UPDATE users SET plan_nivel = 1, plan_vence_el = NOW() + INTERVAL '30 days' WHERE id = ${docente}`
  const [programa] = (await sql`INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units)
    VALUES (${docente}, ${`Materia Ficticia ${PREFIJO}`}, '{}'::jsonb, ${JSON.stringify(UNIDADES)}::jsonb) RETURNING id`) as { id: number }[]
  const codigo = Array.from({ length: 6 }, () => ALFABETO[Math.floor(Math.random() * ALFABETO.length)]).join('')
  const [grupo] = (await sql`INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
    VALUES (${docente}, ${programa.id}, ${`Grupo Ficticio ${PREFIJO}`}, ${codigo}, 'open') RETURNING id`) as { id: number }[]
  const alumnas = Array.from({ length: 6 }, (_, n) => `${PREFIJO}-alu${n + 1}`)
  for (const [n, id] of alumnas.entries()) {
    await persona(sql, id, `Alumna Ficticia ${n + 1}`, 'ALUMNO')
    await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status, joined_at)
      VALUES (${grupo.id}, ${id}, ${`Alumna Ficticia ${n + 1}`}, true, 'active', NOW() - make_interval(days => ${10 - n}))`
  }
  const preguntas = [{ id: 'l59-q1', type: 'short_answer', topic: 't1', topicName: 'Tema uno', question: '¿Cuánto es 2 + 2?', acceptedAnswers: ['4'], explanation: 'Da 4.' }]
  await sql`INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
    VALUES (${docente}, ${programa.id}, ${TAREA}, ${`Materia Ficticia ${PREFIJO}`}, 'teorico', 'saved', ${JSON.stringify([{ id: 't1', name: 'Tema uno' }])}, 1, ${JSON.stringify(preguntas)}, NOW(), NOW())`

  const ctx = await contexto(browser)
  try {
    const page = await ctx.newPage()
    page.setDefaultTimeout(60_000)
    await entrarConId(page, docente)
    await page.goto(`/teacher/grupos/${grupo.id}`, { timeout: 120_000 })
    await esperarHidratacion(page)
    await contenido(page).getByRole('button', { name: PAGINA_DEL_GRUPO.mandarTarea, exact: true }).first().click()
    await page.getByRole('dialog').getByRole('button', { name: new RegExp(TAREA) }).click({ timeout: 120_000 })
    const mandar = page.getByRole('dialog', { name: 'Mandar la tarea' })
    await mandar.getByRole('button', { name: 'Mandar la tarea' }).click({ timeout: 120_000 })
    await expect(page.getByText(FUERA_DEL_CUPO.aviso(1)).first()).toBeVisible({ timeout: 120_000 })
  } finally {
    await ctx.close()
  }

  for (const [alumna, laVe] of [[alumnas[0], true], [alumnas[5], false]] as const) {
    const propio = await contexto(browser)
    try {
      const page = await propio.newPage()
      page.setDefaultTimeout(60_000)
      await entrarConId(page, alumna)
      await page.goto('/aulas', { timeout: 120_000 })
      await esperarHidratacion(page)
      // La lista ya cargó cuando aparece la práctica de su grupo: recién ahí «no está la tarea» significa algo.
      await expect(contenido(page).getByRole('heading', { name: `Materia Ficticia ${PREFIJO}` }).first()).toBeVisible({ timeout: 120_000 })
      if (laVe) await expect(contenido(page).getByText(TAREA).first()).toBeVisible({ timeout: 120_000 })
      else await expect(contenido(page).getByText(TAREA)).toHaveCount(0)
    } finally {
      await propio.close()
    }
  }
})
