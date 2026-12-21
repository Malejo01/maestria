import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'
import { huellaDePregunta } from '../lib/banco-huella'

/**
 * CR4 · El Banco avisa las preguntas que reportó un alumno (docs/tandas/tanda-cr-2026-12-21.md). Sin IA.
 *
 * Una docente (`stg-cr4-docente-<sufijo>`, @staging.invalid) con un cuestionario de 3 preguntas mandado a un grupo, un reporte
 * abierto sobre la 2.ª y uno resuelto sobre la 3.ª (por SQL, con `question_id` y `question_index`). En `/teacher/banco` solo la
 * 2.ª tiene la línea; el JSON del Banco no trae el texto del reporte ni quién lo hizo. axe sin serious ni critical, en claro y
 * en oscuro, a 1280 y a 390 px.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cr4-reportadas-en-el-banco.spec.ts --workers=1
 */
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-cr4-docente-${SUFIJO}`
const ALUMNO_ID = `stg-cr4-alumno-${SUFIJO}`
const MATERIA = `E2E CR4 Matemática ${SUFIJO}`
const TEXTO_DEL_REPORTE = `La clave está mal cr4-${SUFIJO}`
const GRAVES = new Set(['critical', 'serious'])

const sqlPromesa = sqlDeStaging()
let quizId = 0

const pregunta = (n: number) => ({
  id: `cr4-q${n}`,
  type: 'multiple_choice',
  topic: 't',
  topicName: 'Sumas',
  question: `¿Cuánto es la suma número ${n} del grupo ${SUFIJO}?`,
  options: ['4'.repeat(12), '5'.repeat(12), '6'.repeat(12), '7'.repeat(12)],
  correctAnswer: 1,
  explanation: 'Porque sí.',
})

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba CR4', 'DOCENTE', true, 'particular', NOW(), NOW())
  `
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, is_guest, created_at, updated_at)
    VALUES (${ALUMNO_ID}, ${`${ALUMNO_ID}@staging.invalid`}, 'Alumna Prueba CR4', 'ALUMNO', true, false, NOW(), NOW())
  `
  const [programa] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units)
    VALUES (${DOCENTE_ID}, ${MATERIA}, '{}'::jsonb, ${JSON.stringify([{ name: 'Unidad 1', topics: [{ id: 't', name: 'Sumas' }] }])}::jsonb)
    RETURNING id
  `) as { id: number }[]
  const [grupo] = (await sql`
    INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
    VALUES (${DOCENTE_ID}, ${programa.id}, ${`Grupo CR4 ${SUFIJO}`}, ${'CR4' + Math.random().toString(36).slice(2, 5).toUpperCase()}, 'open') RETURNING id
  `) as { id: number }[]
  const preguntas = [1, 2, 3, 4].map(pregunta)
  const [q] = (await sql`
    INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, pedagogy_context, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${programa.id}, ${`Tarea CR4 ${SUFIJO}`}, ${MATERIA}, 'practico', 'saved', ${JSON.stringify([{ id: 't', name: 'Sumas' }])}, 4, ${JSON.stringify(preguntas)}, NULL, NOW(), NOW())
    RETURNING id
  `) as { id: number }[]
  quizId = Number(q.id)
  // 1 abierto sobre la 2.ª (índice 1) y 1 resuelto sobre la 3.ª (índice 2).
  await sql`
    INSERT INTO feedback_reports (user_id, is_guest, role, description, pathname, question_id, question_type, status, teacher_quiz_id, classroom_id, question_index)
    VALUES (${ALUMNO_ID}, false, 'ALUMNO', ${TEXTO_DEL_REPORTE}, '/quiz', 'cr4-q2', 'multiple_choice', 'nuevo', ${quizId}, ${grupo.id}, 1)
  `
  await sql`
    INSERT INTO feedback_reports (user_id, is_guest, role, description, pathname, question_id, question_type, status, teacher_quiz_id, classroom_id, question_index)
    VALUES (${ALUMNO_ID}, false, 'ALUMNO', ${`${TEXTO_DEL_REPORTE} resuelto`}, '/quiz', 'cr4-q3', 'multiple_choice', 'resuelto', ${quizId}, ${grupo.id}, 2)
  `
  // CU2 · Un abierto sobre la 4.ª (índice 3): su copia guardada tiene la clave corregida, así que no hereda la marca.
  await sql`
    INSERT INTO feedback_reports (user_id, is_guest, role, description, pathname, question_id, question_type, status, teacher_quiz_id, classroom_id, question_index)
    VALUES (${ALUMNO_ID}, false, 'ALUMNO', ${`${TEXTO_DEL_REPORTE} cuarta`}, '/quiz', 'cr4-q4', 'multiple_choice', 'nuevo', ${quizId}, ${grupo.id}, 3)
  `
  // CU2 · Dos guardadas de la misma docente, con la huella que escribe la app: una copia sin editar de la 2.ª (la reportada)
  // y una copia editada de la 3.ª (otra consigna, otra huella).
  const guardada = async (p: Record<string, unknown>) => {
    await sql`
      INSERT INTO banco_guardadas (teacher_id, huella, pregunta, tipo, materia_id, materia, tema, origen_quiz_id)
      VALUES (${DOCENTE_ID}, ${huellaDePregunta(p)}, ${JSON.stringify(p)}::jsonb, ${String(p.type)}, ${programa.id}, ${MATERIA}, 'Sumas', ${quizId})
    `
  }
  await guardada(pregunta(2))
  await guardada({ ...pregunta(4), correctAnswer: 2 })
  await guardada({ ...pregunta(3), question: `¿Cuánto es la suma editada número 3 del grupo ${SUFIJO}?` })
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await sql`DELETE FROM feedback_reports WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM banco_guardadas WHERE teacher_id = ${DOCENTE_ID}`.catch(() => {})
  await sql`DELETE FROM teacher_quizzes WHERE user_id = ${DOCENTE_ID}`.catch(() => {})
  await sql`DELETE FROM classrooms WHERE teacher_id = ${DOCENTE_ID}`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${DOCENTE_ID}`.catch(() => {})
  await sql`DELETE FROM users WHERE id IN (${DOCENTE_ID}, ${ALUMNO_ID})`.catch(() => {})
})

for (const ancho of [1280, 390]) {
  test(`solo la 2.ª pregunta lleva la línea de «la reportó un alumno» a ${ancho} px`, async ({ browser }) => {
    test.setTimeout(180_000)
    const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 900 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
    try {
      await sinPrimeraVez(ctx)
      const page = await ctx.newPage()
      let llamadasDeIA = 0
      page.on('request', (r) => {
        if (/\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/.test(r.url())) llamadasDeIA++
      })
      await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (boton) => boton.click())
      await page.goto('/')
      await entrarConId(page, DOCENTE_ID)
      await page.goto('/teacher/banco')

      const tarjeta = (n: number) => page.locator('li[data-pregunta-del-banco]', { hasText: `suma número ${n} del grupo ${SUFIJO}` })
      await expect(tarjeta(2)).toBeVisible({ timeout: 60_000 })
      await expect(tarjeta(2).locator('[data-reportada]')).toHaveCount(1)
      await expect(tarjeta(2).locator('[data-reportada]')).toContainText('Un alumno la reportó el')
      await expect(tarjeta(1).locator('[data-reportada]')).toHaveCount(0)
      // El reporte resuelto no cuenta.
      await expect(tarjeta(3).locator('[data-reportada]')).toHaveCount(0)

      // CU2 · La 2.ª tiene una copia guardada sin editar: una sola tarjeta (la guardada) y con el aviso. La copia editada de la 3.ª, sin aviso.
      await expect(tarjeta(2)).toHaveCount(1)
      await expect(tarjeta(2)).toHaveAttribute('data-pregunta-del-banco', /^g:\d+$/)
      const editada = page.locator('li[data-pregunta-del-banco]', { hasText: `suma editada número 3 del grupo ${SUFIJO}` })
      await expect(editada).toHaveCount(1)
      await expect(editada.locator('[data-reportada]')).toHaveCount(0)

      // CU2 · La 4.ª tiene una guardada con otra clave y el mismo enunciado: una sola tarjeta (la guardada) y sin aviso.
      await expect(tarjeta(4)).toHaveCount(1)
      await expect(tarjeta(4)).toHaveAttribute('data-pregunta-del-banco', /^g:\d+$/)
      await expect(tarjeta(4).locator('[data-reportada]')).toHaveCount(0)

      // El JSON del Banco no trae el texto del reporte ni quién lo hizo.
      const res = await page.request.get('/api/teacher/banco')
      expect(res.ok()).toBe(true)
      const crudo = await res.text()
      expect(crudo).not.toContain(TEXTO_DEL_REPORTE)
      expect(crudo).not.toContain(ALUMNO_ID)
      expect(crudo).not.toContain('Alumna Prueba CR4')
      expect(crudo).toContain('"reportada"')

      for (const tema of ['claro', 'oscuro']) {
        await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), tema)
        await page.waitForTimeout(300)
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
        expect.soft(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), `axe en ${tema}`).toEqual([])
      }
      // CU2 · Con «Solo las que guardé» el aviso sigue en la guardada de la 2.ª.
      await page.getByLabel(/^Solo las que guardé/).check()
      await expect(tarjeta(2).locator('[data-reportada]')).toHaveCount(1)
      await expect(tarjeta(1)).toHaveCount(0)
      expect(llamadasDeIA).toBe(0)
    } finally {
      await ctx.close()
    }
  })
}
