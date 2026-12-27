import { mkdirSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'

/**
 * CV3 · «Mis alumnos»: los temas van antes de «Quitar» y el orden que se ve es el del DOM (docs/tandas/tanda-cv-2026-12-21.md). Sin IA.
 *
 * Todo ficticio, con prefijo `stg-cv3-` y @staging.invalid. Un grupo de la docente y un alumno con respuestas en dos temas:
 * uno dominado (8 de 8) y uno flojo (1 de 5), para que la fila lleve los dos chips (`chipsDeFila`).
 *   - a 390 px el borde de abajo de los chips queda por encima del de arriba de «Quitar»;
 *   - a 1280 px los dos van en la misma fila (centros a menos de 24 px en vertical);
 *   - claro y oscuro, sin desborde horizontal y sin serious ni critical de axe.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cv3-chips-de-mis-alumnos.spec.ts --workers=1
 */
const SUFIJO = Date.now().toString(36)
const DIR = carpetaDeCapturas('cv3')
const SLUG = 'instituto-demo'
const DOCENTE_ID = `stg-cv3-docente-${SUFIJO}`
const ALUMNO_ID = `stg-cv3-alumno-${SUFIJO}`
const NOMBRE_ALUMNO = `Alumno Chips CV3 ${SUFIJO}`
const TEMA_BIEN = `Fracciones CV3 ${SUFIJO}`
const TEMA_FLOJO = `Ecuaciones CV3 ${SUFIJO}`
const GRAVES = new Set(['critical', 'serious'])
const MATERIA = `E2E CV3 Matematica ${SUFIJO}`

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let institucionId = 0
let miembroCreado = false
let programaId = 0
let grupoId = 0
let quizId = 0
const aIA: string[] = []

const log = (que: string) => (e: unknown) => console.log(`[cv3] limpieza de ${que}:`, String(e).slice(0, 160))

test.beforeAll(async () => {
  mkdirSync(DIR, { recursive: true })
  const sql = await sqlPromesa
  const [inst] = (await sql`SELECT id FROM instituciones WHERE slug = ${SLUG}`) as { id: number }[]
  if (!inst) throw new Error('No está el «Instituto Demo» en staging (scripts/seed-staging-instituto-demo.ts)')
  institucionId = Number(inst.id)
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, ${'Docente CV3'}, 'DOCENTE', true, 'curso', NOW(), NOW())
  `
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${institucionId}, ${DOCENTE_ID}, 'docente')`
  miembroCreado = true
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, is_guest, created_at, updated_at) VALUES (${ALUMNO_ID}, ${`${ALUMNO_ID}@staging.invalid`}, ${NOMBRE_ALUMNO}, 'ALUMNO', true, false, NOW(), NOW())`

  const unidades = [{ name: 'Unidad 1', topics: [{ id: 'a', name: TEMA_BIEN }, { id: 'b', name: TEMA_FLOJO }] }]
  const [tp] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units) VALUES (${DOCENTE_ID}, ${MATERIA}, '{}'::jsonb, ${JSON.stringify(unidades)}::jsonb) RETURNING id
  `) as { id: number }[]
  programaId = Number(tp.id)
  const [grupo] = (await sql`
    INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
    VALUES (${DOCENTE_ID}, ${programaId}, ${`E2E CV3 ${SUFIJO}`}, ${`CV${Math.random().toString(36).slice(2, 6).toUpperCase()}`}, 'open') RETURNING id
  `) as { id: number }[]
  grupoId = Number(grupo.id)
  await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status) VALUES (${grupoId}, ${ALUMNO_ID}, ${NOMBRE_ALUMNO}, true, 'active')`
  const preguntas = [{ id: 'cv3-q0', type: 'multiple_choice', topic: 'a', topicName: TEMA_BIEN, question: 'Pregunta ficticia', options: ['Una', 'Dos', 'Tres', 'Cuatro'], correctAnswer: 0, explanation: 'Explicación' }]
  const [quiz] = (await sql`
    INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${programaId}, ${`Tarea CV3 ${SUFIJO}`}, ${MATERIA}, 'teorico', 'saved', ${JSON.stringify(unidades[0].topics)}, 1, ${JSON.stringify(preguntas)}, NOW(), NOW())
    RETURNING id
  `) as { id: number }[]
  quizId = Number(quiz.id)
  const [asignacion] = (await sql`INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id) VALUES (${grupoId}, ${quizId}) RETURNING id`) as { id: number }[]

  // Un intento por tema: 8 de 8 en uno (dominado) y 1 de 5 en el otro (flojo).
  for (const [i, { tema, total, bien }] of [{ tema: TEMA_BIEN, total: 8, bien: 8 }, { tema: TEMA_FLOJO, total: 5, bien: 1 }].entries()) {
    const [fila] = (await sql`
      INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
      VALUES (${ALUMNO_ID}, ${MATERIA}, 'teorico', ARRAY[${tema}], ${total}, ${bien}, ${total - bien}, ${(10 * bien) / total}, ${bien / total >= 0.6}, NOW() - make_interval(hours => ${10 - i}), ${grupoId}, ${Number(asignacion.id)})
      RETURNING id
    `) as { id: number }[]
    for (let q = 0; q < total; q++) {
      const acierta = q < bien
      await sql`
        INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name)
        VALUES (${fila.id}, ${q}, ${`cv3-q${i}-${q}`}, ${'Pregunta ficticia'}, 'multiple_choice', ${JSON.stringify(['Una', 'Dos', 'Tres', 'Cuatro'])}::jsonb, ${acierta ? 0 : 1}, 0, NULL, ${acierta}, 'Explicación', ${tema})
      `
    }
  }
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await sql`DELETE FROM quiz_attempts WHERE user_id = ${ALUMNO_ID}`.catch(log('intentos'))
  await sql`DELETE FROM classroom_members WHERE user_id = ${ALUMNO_ID}`.catch(log('miembro'))
  if (grupoId) await sql`DELETE FROM classroom_assignments WHERE classroom_id = ${grupoId}`.catch(log('tarea del grupo'))
  if (grupoId) await sql`DELETE FROM classrooms WHERE id = ${grupoId}`.catch(log('grupo'))
  if (quizId) await sql`DELETE FROM teacher_quizzes WHERE id = ${quizId}`.catch(log('cuestionario'))
  await sql`DELETE FROM teacher_programs WHERE user_id = ${DOCENTE_ID}`.catch(log('materia'))
  if (miembroCreado) await sql`DELETE FROM miembros_institucion WHERE user_id = ${DOCENTE_ID}`.catch(log('membresía'))
  await sql`DELETE FROM users WHERE id = ANY(${[DOCENTE_ID, ALUMNO_ID]})`.catch(log('usuarios'))
  const [resto] = (await sql`SELECT (SELECT COUNT(*) FROM users WHERE id LIKE 'stg-cv3-%') AS n`) as { n: number }[]
  expect(Number(resto.n), 'quedaron filas stg-cv3-').toBe(0)
  expect(aIA, 'ningún pedido a una ruta de IA').toEqual([])
})

async function contexto(browser: Browser, ancho: number, esquema: 'light' | 'dark'): Promise<BrowserContext> {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: ancho > 600 ? 800 : 844 }, colorScheme: esquema, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(ctx)
  if (esquema === 'dark') await ctx.addInitScript(() => { try { window.localStorage.setItem('maestria-tema', 'oscuro') } catch { /* sin storage */ } })
  return ctx
}

for (const ancho of [390, 1280]) {
  for (const esquema of ['light', 'dark'] as const) {
    test(`«Mis alumnos»: los temas antes de «Quitar» (${ancho} px, ${esquema === 'dark' ? 'oscuro' : 'claro'})`, async ({ browser }) => {
      test.setTimeout(120_000)
      const ctx = await contexto(browser, ancho, esquema)
      try {
        const page: Page = await ctx.newPage()
        page.on('request', (r) => {
          if (/\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/.test(new URL(r.url()).pathname)) aIA.push(r.url())
        })
        await entrarConId(page, DOCENTE_ID)
        await page.goto('/teacher?seccion=alumnos&vista=alumnos')
        if (esquema === 'dark') await expect(page.locator('html')).toHaveAttribute('data-theme', 'oscuro')
        await expect(page.getByText(NOMBRE_ALUMNO, { exact: true }).first()).toBeVisible({ timeout: 60_000 })

        // La señal positiva: los dos chips a la vista, en la fila del alumno.
        const chipBien = page.getByText(`Bien: ${TEMA_BIEN}`, { exact: true }).first()
        const chipFlojo = page.getByText(`Flojo: ${TEMA_FLOJO}`, { exact: true }).first()
        await expect(chipBien).toBeVisible()
        await expect(chipFlojo).toBeVisible()
        const quitar = page.getByRole('button', { name: `Quitar a ${NOMBRE_ALUMNO} de mis cursos` })
        await expect(quitar).toBeVisible()

        const [cb, cf, q] = await Promise.all([chipBien.boundingBox(), chipFlojo.boundingBox(), quitar.boundingBox()])
        expect(cb && cf && q, 'las cajas de los chips y de «Quitar»').toBeTruthy()
        if (ancho === 390) {
          expect(Math.max(cb!.y + cb!.height, cf!.y + cf!.height), 'el borde de abajo de los chips queda por encima del de arriba de «Quitar»').toBeLessThanOrEqual(q!.y)
        } else {
          const centro = (b: { y: number; height: number }) => b.y + b.height / 2
          expect(Math.abs(centro(cb!) - centro(q!)), 'chip y «Quitar» en la misma fila').toBeLessThan(24)
          expect(Math.abs(centro(cf!) - centro(q!)), 'chip y «Quitar» en la misma fila').toBeLessThan(24)
        }

        const { ancho: scroll, visible } = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: window.innerWidth }))
        expect(scroll, `scrollWidth ${scroll} > innerWidth ${visible}`).toBeLessThanOrEqual(visible)
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
        expect(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), 'axe').toEqual([])
        await page.screenshot({ path: `${DIR}/mis-alumnos-${ancho}-${esquema === 'dark' ? 'oscuro' : 'claro'}.png`, fullPage: true })
      } finally {
        await ctx.close().catch(() => {})
      }
    })
  }
}
