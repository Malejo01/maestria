import { expect, test, type ConsoleMessage, type Page } from '@playwright/test'
import { contenido, elegirYGenerar, entrarConId, guardarYSeguir, marca, preguntasSimuladas, sqlDeStaging, esDeVercel } from './ayudas'
import { borrarTodo, simularGeneracionConStream } from './ar1-ayudas'
import { carpetaDeCapturas } from './capturas'
import { PLAN } from '../lib/textos'

/**
 * L66-2 · La primera semana de la docente que llegó del anuncio, después de la primera tarea, a 390 y 1280:
 * «Hoy» → quién respondió → planilla y CSV → informe a la familia → segunda tarea → tope del gratis.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l66-semana-uno.spec.ts --workers=1
 *
 * Docente y alumnas `eqa-l66-…@staging.invalid`, sembradas y borradas acá. La generación va simulada en el navegador (USD 0).
 * El tope sale del plan que contesta el servidor de verdad; no se genera nada para verlo.
 */
const SELLO = Date.now().toString(36)
const TOPE = 10

for (const ancho of [390, 1280] as const) {
  test.describe(`a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: 844 }, acceptDownloads: true })

    const DIR = carpetaDeCapturas(`l66-semana-uno/${ancho}`)
    const DOCENTE_ID = `eqa-l66-${SELLO}-${ancho}`
    const ALUMNAS = [
      { id: `${DOCENTE_ID}-a`, nombre: 'Camila Prueba' },
      { id: `${DOCENTE_ID}-b`, nombre: 'Valentina Prueba' },
    ]
    const MATERIA = `eqa L66 Geografía ${marca()}`
    const CURSO = `eqa L66 2do B ${SELLO}`
    const TAREA = `eqa L66 Primera tarea ${SELLO}`

    test.afterAll(async () => {
      const sql = await sqlDeStaging()
      for (const a of ALUMNAS) await sql`DELETE FROM quiz_attempts WHERE user_id = ${a.id}`
      await sql`DELETE FROM ai_usage_log WHERE user_id = ${DOCENTE_ID}`
      await borrarTodo(sql, DOCENTE_ID, ALUMNAS.map((a) => a.id))
    })

    test('L66 · la primera semana, hasta el tope del gratis', async ({ page, browser }) => {
      test.setTimeout(420_000)
      const sql = await sqlDeStaging()

      // ── Lo que ya pasó: materia, curso, dos alumnas, una tarea mandada y una respondida ──
      await sql`
        INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
        VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba L66', 'DOCENTE', true, 'particular', NOW(), NOW())
      `
      const unidades = [{ name: 'Unidad 1', topics: [{ id: 't', name: 'Relieve' }] }]
      const [programa] = (await sql`
        INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units) VALUES (${DOCENTE_ID}, ${MATERIA}, '{}'::jsonb, ${JSON.stringify(unidades)}::jsonb) RETURNING id
      `) as { id: number }[]
      const [grupo] = (await sql`
        INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
        VALUES (${DOCENTE_ID}, ${programa.id}, ${CURSO}, ${`Q${Math.random().toString(36).slice(2, 7).toUpperCase()}`}, 'open') RETURNING id
      `) as { id: number }[]
      for (const a of ALUMNAS) {
        await sql`
          INSERT INTO users (id, email, name, role, is_onboarded, is_guest, created_at, updated_at)
          VALUES (${a.id}, ${`${a.id}@staging.invalid`}, ${a.nombre}, 'ALUMNO', true, false, NOW(), NOW())
        `
        await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status) VALUES (${grupo.id}, ${a.id}, ${a.nombre}, true, 'active')`
      }
      const preguntas = preguntasSimuladas(3)
      const [quiz] = (await sql`
        INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
        VALUES (${DOCENTE_ID}, ${programa.id}, ${TAREA}, ${MATERIA}, 'teorico', 'saved', ${JSON.stringify(unidades[0].topics)}, 3, ${JSON.stringify(preguntas)}, NOW(), NOW())
        RETURNING id
      `) as { id: number }[]
      const [asignacion] = (await sql`INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id) VALUES (${grupo.id}, ${quiz.id}) RETURNING id`) as { id: number }[]
      const [intento] = (await sql`
        INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
        VALUES (${ALUMNAS[0].id}, ${MATERIA}, 'teorico', ARRAY['Relieve'], 3, 2, 1, 6.7, true, NOW() - INTERVAL '2 hours', ${grupo.id}, ${asignacion.id})
        RETURNING id
      `) as { id: number }[]
      for (const [i, p] of preguntas.entries()) {
        await sql`
          INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, is_correct, explanation, topic_name)
          VALUES (${intento.id}, ${i}, ${p.id}, ${p.question}, 'multiple_choice', ${JSON.stringify(p.options)}::jsonb, ${i === 2 ? 1 : 0}, 0, ${i !== 2}, ${p.explanation}, 'Relieve')
        `
      }
      // El contador del gratis, a dos del tope (las generaciones de estas semanas).
      for (let i = 0; i < TOPE - 2; i++) {
        await sql`INSERT INTO ai_usage_log (user_id, is_guest, endpoint, model, status, created_at) VALUES (${DOCENTE_ID}, false, 'quiz_generation', 'eqa', 'ok', NOW())`
      }

      const errores: string[] = []
      page.on('pageerror', (e) => errores.push(`[excepción] ${page.url()} ${e.message}`))
      page.on('console', (m: ConsoleMessage) => {
        if (m.type() === 'error' && !esDeVercel(m)) errores.push(`[consola] ${page.url()} ${m.text()} ${m.location().url}`)
      })
      async function paso(nombre: string, pagina: Page = page) {
        await pagina.waitForTimeout(1_200)
        await pagina.screenshot({ path: `${DIR}/${nombre}.png`, fullPage: true })
        const desborde = await pagina.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        expect.soft(desborde, `desborde horizontal · ${nombre}`).toBeLessThanOrEqual(0)
        const avisos = await pagina.locator('main [role="alert"]:visible, [role="dialog"] [role="alert"]:visible').allInnerTexts()
        expect.soft(avisos.filter((t) => t.trim()), `avisos de error · ${nombre}`).toEqual([])
      }

      await simularGeneracionConStream(page)
      await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (boton) => {
        await boton.click()
      })
      await page.goto('/')
      await entrarConId(page, DOCENTE_ID)

      // ── 1 · Vuelve a «Hoy» y mira quién respondió ──
      await page.goto('/teacher')
      await expect(contenido(page).getByText(`1 de 2 entregó «${TAREA}»`)).toBeVisible({ timeout: 60_000 })
      await paso('01-hoy')
      await contenido(page).getByRole('link', { name: /Ver quién entregó/ }).or(contenido(page).getByRole('button', { name: /Ver quién entregó/ })).first().click()
      await expect(page).toHaveURL(/\/teacher\/(grupos|alumnos|tareas)|seccion=/, { timeout: 60_000 })
      await paso('02-quien-entrego')

      // ── 2 · La planilla de la tarea y la del curso, con su CSV ──
      await page.goto(`/teacher/grupos/${grupo.id}?pestaña=tareas&tarea=${asignacion.id}`)
      await expect(contenido(page).getByText(ALUMNAS[0].nombre).filter({ visible: true }).first()).toBeVisible({ timeout: 60_000 })
      await paso('03-planilla-de-la-tarea')
      const bajar = async (nombre: string) => {
        const [descarga] = await Promise.all([page.waitForEvent('download'), contenido(page).getByRole('button', { name: /CSV|Descargar/ }).first().click()])
        const { readFileSync } = await import('node:fs')
        const csv = readFileSync(await descarga.path(), 'utf8')
        console.log(`[${ancho}] ${nombre}: ${descarga.suggestedFilename()}\n${csv}`)
        return csv
      }
      expect(await bajar('CSV de la tarea')).toContain('Camila Prueba')
      await page.goto(`/teacher/grupos/${grupo.id}`)
      await expect(contenido(page).getByText(ALUMNAS[0].nombre).filter({ visible: true }).first()).toBeVisible({ timeout: 60_000 })
      await paso('04-curso')
      expect(await bajar('CSV del curso')).toContain('Valentina Prueba')

      // ── 3 · El informe para la familia ──
      await page.goto(`/teacher/alumnos/${ALUMNAS[0].id}`)
      await contenido(page).getByRole('button', { name: 'Compartir informe' }).click({ timeout: 60_000 })
      const dialogo = page.getByRole('dialog')
      await paso('05-informe-dialogo')
      await dialogo.getByRole('button', { name: 'Armar el link' }).click()
      const link = (await dialogo.locator('[data-link-del-informe] p.break-all').textContent({ timeout: 30_000 }))?.trim() ?? ''
      expect(link).toMatch(/\/informe\/[A-Za-z0-9_-]{43}$/)
      await paso('06-informe-link')
      const familia = await browser.newContext({ viewport: { width: ancho, height: 844 } })
      const otra = await familia.newPage()
      await otra.goto(new URL(link).pathname)
      await expect(otra.getByRole('heading', { level: 1, name: /Cómo viene Camila/ })).toBeVisible({ timeout: 60_000 })
      await paso('07-informe-familia', otra)
      await familia.close()
      await page.keyboard.press('Escape')

      // ── 4 · La segunda tarea ──
      async function armar() {
        await page.goto('/teacher?seccion=materias')
        await contenido(page).getByRole('button', { name: 'Crear tarea' }).first().click({ timeout: 60_000 })
        await page.getByRole('button', { name: /Unidad 1/ }).first().click()
        await page.getByRole('button', { name: /^Generar la tarea/ }).click()
      }
      await armar()
      await paso('08-segunda-modo')
      await elegirYGenerar(page, 5)
      await expect(page.getByRole('heading', { name: 'Revisá y aprobá (5)' })).toBeVisible({ timeout: 60_000 })
      await guardarYSeguir(page, 'Mandar la tarea')
      const mandar = page.getByRole('dialog', { name: 'Mandar la tarea' })
      await mandar.getByRole('button', { name: 'Mandar la tarea' }).click({ timeout: 30_000 })
      await expect(page.getByRole('heading', { name: /^La tarea ya está/ })).toBeVisible({ timeout: 60_000 })
      await paso('09-segunda-mandada')

      // ── 5 · El tope del gratis ──
      for (let i = 0; i < 2; i++) {
        await sql`INSERT INTO ai_usage_log (user_id, is_guest, endpoint, model, status, created_at) VALUES (${DOCENTE_ID}, false, 'quiz_generation', 'eqa', 'ok', NOW())`
      }
      const plan = (await (await page.request.get('/api/teacher/plan')).json()) as { plan: { estado: string; cuestionarios: number; topeCuestionarios: number } }
      expect(plan.plan).toMatchObject({ estado: 'gratis', cuestionarios: TOPE, topeCuestionarios: TOPE })
      await page.goto('/teacher')
      await paso('10-hoy-con-el-tope')
      // Con el tope, el límite sale al entrar a armar, antes de elegir nada.
      await page.goto('/teacher?seccion=materias')
      await contenido(page).getByRole('button', { name: 'Crear tarea' }).first().click({ timeout: 60_000 })
      const limite = page.getByRole('dialog')
      await expect(limite.getByText(PLAN.limite.tituloCuestionarios(TOPE, TOPE))).toBeVisible({ timeout: 60_000 })
      await expect(limite.getByText(/^Desde el .+, MaestrIA vuelve a armarte una tarea/)).toBeVisible()
      await expect(limite.getByText(PLAN.limite.mientrasTantoConBanco)).toBeVisible()
      await expect(limite.getByRole('link', { name: PLAN.limite.armarConMiBanco })).toBeVisible()
      await paso('11-tope')

      // Los errores de consola de todo el camino.
      expect.soft(errores, 'errores de consola').toEqual([])
    })
  })
}
