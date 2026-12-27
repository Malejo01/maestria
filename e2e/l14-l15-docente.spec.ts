import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Browser, type BrowserContext, type Page, type TestInfo } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { BASE } from './base'
import {
  ANCLAS_DE_CORRECCIONES,
  ENSAYO,
  ETIQUETAS_ACCESIBLES,
  MIS_ALUMNOS,
  NOTA_PARCIAL,
  REVISION_DEL_ALUMNO,
  SUBIR_PROGRAMA,
} from '../lib/textos'

/**
 * L14 y L15 · El lado docente: armar, corregir y seguir (docs/tandas/tanda-l14-docente-2026-12-27.md y
 * tanda-l15-correcciones-2026-12-27.md). Sin IA (USD 0): todo sembrado por SQL, y nada se confirma ni se guarda.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l14-l15-docente.spec.ts --workers=1
 *
 * Datos ficticios `eqa-l1415-`; se borran al principio y al final, y se comprueba que no queda ninguna fila.
 * No es `serial`: los tests solo leen, así que uno rojo no esconde a los demás.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PREFIJO = 'eqa-l1415-'
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `${PREFIJO}doc-${SUFIJO}`
const OTRO_DOCENTE_ID = `${PREFIJO}doc2-${SUFIJO}`
const alumna = (clave: string, nombre: string) => ({ id: `${PREFIJO}${clave}-${SUFIJO}`, nombre: `${nombre} Prueba EQA L1415` })
/** 2,5 en la tarea 1, con un ensayo y una corta por mirar en la tarea 2. */
const ANA = alumna('ana', 'Ana')
/** 8 y después 3 en la tarea 1; también con ensayo y corta. */
const BRUNO = alumna('bruno', 'Bruno')
/** Solo una corta por mirar: cero largas. */
const CARLA = alumna('carla', 'Carla')
/** En el grupo de la materia sin programa. */
const DANI = alumna('dani', 'Dani')
/** Alumno de la otra docente. */
const AJENO = alumna('ajeno', 'Ajeno')

const MATERIA = `eqa-l1415- Matemática ${SUFIJO}`
const MATERIA_VACIA = `eqa-l1415- Taller ${SUFIJO}`
const TAREA = `eqa-l1415- Fracciones ${SUFIJO}`
const TP = `eqa-l1415- Trabajo práctico ${SUFIJO}`
const CRITERIOS = ['Define la idea', 'Nombra un procedimiento', 'Da un ejemplo propio']
const ANCHOS = [390, 1280] as const
const RUTAS_DE_IA = /\/api\/(generate-quiz|quiz\/grade|curriculum\/parse-program|teacher\/correcciones\/\d+\/sugerir|autodidacta\/[^/]+\/trabajo-practico)/
const E = ENSAYO.correcciones
const R = REVISION_DEL_ALUMNO

const sqlPromesa = sqlDeStaging()
type Sql = Awaited<typeof sqlPromesa>
let asignacionTarea = 0
const ensayoDe = new Map<string, number>()
const cortaDe = new Map<string, number>()
const pedidosDeIA: string[] = []

// --- siembra y limpieza -------------------------------------------------------------------------

async function limpiar(sql: Sql) {
  const ids = `${PREFIJO}%`
  await sql`DELETE FROM quiz_attempts WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM teacher_quizzes WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM classrooms WHERE teacher_id LIKE ${ids}`
  await sql`DELETE FROM subjects WHERE teacher_program_id IN (SELECT id FROM teacher_programs WHERE user_id LIKE ${ids})`
  await sql`DELETE FROM teacher_programs WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM users WHERE id LIKE ${ids}`
}

async function docente(sql: Sql, id: string) {
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, plan_nivel, plan_vence_el, created_at, updated_at)
    VALUES (${id}, ${`${id}@example.com`}, 'Docente Prueba EQA L1415', 'DOCENTE', true, 'particular', 3, NOW() + INTERVAL '90 days', NOW(), NOW())
  `
}

async function materiaConGrupo(sql: Sql, docenteId: string, materia: string, unidades: unknown[], alumnos: { id: string; nombre: string }[]) {
  // Con nivel y año, como toda materia dada de alta sin programa (AE3 los exige).
  const [programa] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units, nivel, grado)
    VALUES (${docenteId}, ${materia}, '{}'::jsonb, ${JSON.stringify(unidades)}::jsonb, 'Secundario', '3er Año') RETURNING id
  `) as { id: number }[]
  const codigo = `Q${Math.random().toString(36).slice(2, 7).toUpperCase()}`
  const [grupo] = (await sql`
    INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
    VALUES (${docenteId}, ${programa.id}, ${materia}, ${codigo}, 'open') RETURNING id
  `) as { id: number }[]
  for (const a of alumnos) {
    await sql`
      INSERT INTO users (id, email, name, role, is_onboarded, is_guest, created_at, updated_at)
      VALUES (${a.id}, ${`${a.id}@example.com`}, ${a.nombre}, 'ALUMNO', true, false, NOW(), NOW())
    `
    await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status) VALUES (${grupo.id}, ${a.id}, ${a.nombre}, true, 'active')`
  }
  return { programaId: Number(programa.id), grupoId: Number(grupo.id) }
}

async function tarea(sql: Sql, m: { programaId: number; grupoId: number }, titulo: string, preguntas: unknown[]) {
  const [quiz] = (await sql`
    INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${m.programaId}, ${titulo}, ${MATERIA}, 'teorico', 'saved', ${JSON.stringify([{ id: 't', name: 'Fracciones' }])},
            ${preguntas.length}, ${JSON.stringify(preguntas)}, NOW() - INTERVAL '5 days', NOW())
    RETURNING id
  `) as { id: number }[]
  const [asignacion] = (await sql`INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id) VALUES (${m.grupoId}, ${quiz.id}) RETURNING id`) as { id: number }[]
  return Number(asignacion.id)
}

async function intento(
  sql: Sql,
  o: { alumno: string; grupo: number; asignacion: number; total: number; bien: number; mal: number; sinCorregir?: number; nota: number; dias: number },
) {
  const [fila] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, ungraded_answers, score, passed, completed_at, classroom_id, assignment_id)
    VALUES (${o.alumno}, ${MATERIA}, 'teorico', ARRAY['Fracciones'], ${o.total}, ${o.bien}, ${o.mal}, ${o.sinCorregir ?? 0}, ${o.nota}, ${o.nota >= 6},
            NOW() - make_interval(days => ${o.dias}), ${o.grupo}, ${o.asignacion})
    RETURNING id
  `) as { id: number }[]
  return Number(fila.id)
}

// Tarea 1: opción múltiple con LaTeX en la consigna, en lo marcado y en la clave.
const PREGUNTAS_1 = [0, 1, 2, 3].map((i) => ({
  id: `l1415-q${i}`,
  type: 'multiple_choice',
  topic: 't',
  topicName: 'Fracciones',
  question: `Consigna ${i + 1}: simplificá $\\frac{${(i + 1) * 10}}{${(i + 1) * 4}}$.`,
  options: ['$\\frac{5}{2}$', '$\\frac{2}{5}$', '$\\frac{1}{2}$'],
  correctAnswer: 0,
  explanation: 'Se divide arriba y abajo por el mismo número.',
}))

const PREGUNTAS_TP = [
  { id: 'l1415-e', type: 'essay', topic: 't', topicName: 'Fracciones', question: 'eqa-l1415- Explicá cómo simplificás una fracción.', rubrica: CRITERIOS.map((criterio) => ({ criterio })), explanation: 'Dividir por un divisor común.' },
  { id: 'l1415-c', type: 'short_answer', topic: 't', topicName: 'Fracciones', question: 'eqa-l1415- ¿Cómo se llama el número de abajo?', acceptedAnswers: ['denominador'], explanation: 'Denominador.' },
]

async function respuestaMultiple(sql: Sql, intentoId: number, i: number, bien: boolean) {
  const p = PREGUNTAS_1[i]
  await sql`
    INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name)
    VALUES (${intentoId}, ${i}, ${p.id}, ${p.question}, 'multiple_choice', ${JSON.stringify(p.options)}::jsonb, ${bien ? 0 : 1}, 0, NULL, ${bien}, ${p.explanation}, 'Fracciones')
  `
}

async function respuestaEscrita(sql: Sql, intentoId: number, indice: 0 | 1, texto: string) {
  const p = PREGUNTAS_TP[indice]
  const payload = indice === 0 ? { selectedText: texto, estadoDeCorreccion: 'pendiente' } : { selectedText: texto, acceptedAnswers: ['denominador'] }
  const [fila] = (await sql`
    INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name)
    VALUES (${intentoId}, ${indice}, ${p.id}, ${p.question}, ${p.type}, NULL, NULL, NULL, ${JSON.stringify(payload)}::jsonb, ${indice === 0 ? null : false}, ${p.explanation}, 'Fracciones')
    RETURNING id
  `) as { id: number }[]
  return Number(fila.id)
}

test.beforeAll(async () => {
  test.setTimeout(120_000)
  const sql = await sqlPromesa
  await limpiar(sql)
  await docente(sql, DOCENTE_ID)
  await docente(sql, OTRO_DOCENTE_ID)
  const m = await materiaConGrupo(sql, DOCENTE_ID, MATERIA, [{ id: 'u', name: 'Unidad 1', topics: [{ id: 't', name: 'Fracciones' }] }], [ANA, BRUNO, CARLA])
  await materiaConGrupo(sql, DOCENTE_ID, MATERIA_VACIA, [], [DANI])
  await materiaConGrupo(sql, OTRO_DOCENTE_ID, `eqa-l1415- Ajena ${SUFIJO}`, [], [AJENO])

  asignacionTarea = await tarea(sql, m, TAREA, PREGUNTAS_1)
  const grupo = m.grupoId
  const deAna = await intento(sql, { alumno: ANA.id, grupo, asignacion: asignacionTarea, total: 4, bien: 1, mal: 3, nota: 2.5, dias: 2 })
  for (let i = 0; i < 4; i++) await respuestaMultiple(sql, deAna, i, i === 3)
  await intento(sql, { alumno: BRUNO.id, grupo, asignacion: asignacionTarea, total: 5, bien: 4, mal: 1, nota: 8, dias: 3 })
  await intento(sql, { alumno: BRUNO.id, grupo, asignacion: asignacionTarea, total: 10, bien: 3, mal: 7, nota: 3, dias: 2 })

  const asignacionTp = await tarea(sql, m, TP, PREGUNTAS_TP)
  for (const a of [ANA, BRUNO]) {
    // 4 preguntas contadas: 2 bien, la corta mal y el ensayo sin corregir (6,67: no es nota baja).
    const id = await intento(sql, { alumno: a.id, grupo, asignacion: asignacionTp, total: 4, bien: 2, mal: 1, sinCorregir: 1, nota: 6.67, dias: 1 })
    ensayoDe.set(a.id, await respuestaEscrita(sql, id, 0, `Respuesta larga ficticia de ${a.nombre}: divido arriba y abajo.`))
    cortaDe.set(a.id, await respuestaEscrita(sql, id, 1, 'numerador'))
  }
  const deCarla = await intento(sql, { alumno: CARLA.id, grupo, asignacion: asignacionTp, total: 3, bien: 2, mal: 1, nota: 6.67, dias: 1 })
  cortaDe.set(CARLA.id, await respuestaEscrita(sql, deCarla, 1, 'numerador'))
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await limpiar(sql)
  const ids = `${PREFIJO}%`
  const [quedan] = (await sql`
    SELECT (SELECT COUNT(*) FROM users WHERE id LIKE ${ids})::int
         + (SELECT COUNT(*) FROM teacher_programs WHERE user_id LIKE ${ids})::int
         + (SELECT COUNT(*) FROM teacher_quizzes WHERE user_id LIKE ${ids})::int
         + (SELECT COUNT(*) FROM classrooms WHERE teacher_id LIKE ${ids})::int
         + (SELECT COUNT(*) FROM classroom_members WHERE user_id LIKE ${ids})::int
         + (SELECT COUNT(*) FROM quiz_attempts WHERE user_id LIKE ${ids})::int AS n
  `) as { n: number }[]
  expect(Number(quedan.n), 'no queda ninguna fila eqa-l1415-').toBe(0)
})

// --- ayudas de pantalla --------------------------------------------------------------------------

/** Un contexto de la docente a ese ancho, con las rutas de IA cortadas y anotadas. */
async function conDocente(browser: Browser, ancho: number, hacer: (page: Page) => Promise<void>) {
  const ctx: BrowserContext = await browser.newContext({
    baseURL: BASE,
    viewport: { width: ancho, height: ancho > 1000 ? 800 : 844 },
    locale: 'es-AR',
    timezoneId: 'America/Argentina/Buenos_Aires',
    reducedMotion: 'reduce',
  })
  try {
    await sinPrimeraVez(ctx)
    await ctx.route(RUTAS_DE_IA, (r) => {
      pedidosDeIA.push(`${r.request().method()} ${new URL(r.request().url()).pathname}`)
      return r.abort('blockedbyclient')
    })
    const page = await ctx.newPage()
    await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (b) => b.click())
    await entrarConId(page, DOCENTE_ID)
    await hacer(page)
  } finally {
    await ctx.close().catch(() => {})
    // Se mira en cada test (7.): al reiniciar el worker tras un rojo, la lista de un test posterior no junta las anteriores.
    expect.soft(pedidosDeIA.splice(0), 'ninguna ruta de IA recibe pedidos').toEqual([])
  }
}

/** Captura a test-results/, sin desborde horizontal y sin violaciones serious ni critical de axe (blandas: no cortan el recorrido). */
async function medir(page: Page, info: TestInfo, pantalla: string) {
  await page.screenshot({ path: info.outputPath(`${pantalla}.png`), fullPage: true })
  const medida = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect.soft(medida.ancho, `${pantalla}: desborde horizontal`).toBeLessThanOrEqual(medida.visible)
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  expect.soft(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`), `${pantalla}: axe`).toEqual([])
}

const urlDeAlumno = (id: string) => `/teacher/correcciones?alumno=${encodeURIComponent(id)}`
const tituloDe = (page: Page, nombre: string) => contenido(page).getByRole('heading', { name: nombre, exact: true })

async function listaDeIds(page: Page, atributo: 'data-ensayo' | 'data-corta') {
  return contenido(page)
    .locator(`[${atributo}]`)
    .evaluateAll((nodos, a) => nodos.map((n) => Number(n.getAttribute(a))).sort((x, y) => x - y), atributo)
}

// --- recorrido -----------------------------------------------------------------------------------

for (const ancho of ANCHOS) {
  test.describe(`a ${ancho} px`, () => {
    test('L14-d y L14-c · la nota baja en «Para hoy» lleva a lo que erró, sin $ a la vista', async ({ browser }, info) => {
      test.setTimeout(180_000)
      await conDocente(browser, ancho, async (page) => {
        await page.goto('/teacher')
        const filas = contenido(page).locator('[data-urgente="notaBaja"]')
        await expect(filas).toHaveCount(1, { timeout: 60_000 })
        await expect(filas.locator('p')).toHaveText(new RegExp(`^Ana( \\S+)* sacó 2,5 de 10 en «${TAREA}»\\.$`))
        await expect(filas).not.toContainText('Bruno')
        await medir(page, info, `l14d-hoy-${ancho}`)

        const enlace = filas.getByRole('link')
        await expect(enlace).toHaveText('Ver lo que erró')
        await enlace.click()
        await page.waitForURL(/\/teacher\/correcciones\?/, { timeout: 60_000 })
        const q = new URL(page.url()).searchParams
        expect(q.get('alumno')).toBe(ANA.id)
        expect(q.get('tarea')).toBe(String(asignacionTarea))

        const erradas = contenido(page).locator('[data-preguntas-erradas]')
        await expect(erradas.locator('[data-pregunta-errada]')).toHaveCount(3, { timeout: 60_000 })
        await expect(erradas.locator('.katex').first()).toBeVisible({ timeout: 30_000 })
        await expect(erradas.locator('[data-correcta] .katex')).toHaveCount(3)
        await expect(erradas.locator('[data-marco] .katex')).toHaveCount(3)
        expect(await erradas.innerText()).not.toContain('$')
        await medir(page, info, `l14c-erradas-${ancho}`)
      })
    })

    test('L14-c · en la ficha, «Corregirla» lleva a las correcciones de esa alumna', async ({ browser }, info) => {
      test.setTimeout(180_000)
      await conDocente(browser, ancho, async (page) => {
        await page.goto(`/teacher/alumnos/${encodeURIComponent(ANA.id)}`)
        const enlace = contenido(page).getByRole('link', { name: NOTA_PARCIAL.corregirlas(1), exact: true })
        await expect(enlace).toBeVisible({ timeout: 60_000 })
        expect((await enlace.boundingBox())!.height, 'blanco de 44 px').toBeGreaterThanOrEqual(43.5)
        await medir(page, info, `l14c-ficha-${ancho}`)
        await enlace.click()
        await page.waitForURL(/\/teacher\/correcciones\?/, { timeout: 60_000 })
        const q = new URL(page.url()).searchParams
        expect(q.get('alumno')).toBe(ANA.id)
        expect(q.has('tarea')).toBe(false)
        await expect(tituloDe(page, R.tituloDelAlumno(ANA.nombre))).toBeVisible({ timeout: 60_000 })
      })
    })

    test('L15-a · con ?alumno= solo lo suyo y «Ver todo»', async ({ browser }, info) => {
      test.setTimeout(180_000)
      await conDocente(browser, ancho, async (page) => {
        await page.goto(urlDeAlumno(ANA.id))
        await expect(tituloDe(page, R.tituloDelAlumno(ANA.nombre))).toBeVisible({ timeout: 60_000 })
        await expect.poll(() => listaDeIds(page, 'data-ensayo')).toEqual([ensayoDe.get(ANA.id)])
        await expect.poll(() => listaDeIds(page, 'data-corta')).toEqual([cortaDe.get(ANA.id)])
        await expect(contenido(page)).not.toContainText(BRUNO.nombre)
        await expect(contenido(page)).not.toContainText(CARLA.nombre)
        await medir(page, info, `l15a-alumna-${ancho}`)

        await contenido(page).getByRole('link', { name: R.verTodo, exact: true }).click()
        await expect(page).toHaveURL(/\/teacher\/correcciones$/, { timeout: 60_000 })
        await expect.poll(() => listaDeIds(page, 'data-ensayo'), { timeout: 60_000 }).toEqual([ensayoDe.get(ANA.id)!, ensayoDe.get(BRUNO.id)!].sort((a, b) => a - b))
        await expect.poll(() => listaDeIds(page, 'data-corta')).toEqual([...cortaDe.values()].sort((a, b) => a - b))
      })
    })

    test('L15-a · con el alumno de otra docente: «No encontramos…» y nada más', async ({ browser }, info) => {
      test.setTimeout(180_000)
      await conDocente(browser, ancho, async (page) => {
        await page.goto(urlDeAlumno(AJENO.id))
        await expect(tituloDe(page, R.alumnoSinResultado)).toBeVisible({ timeout: 60_000 })
        await expect(contenido(page).getByRole('link', { name: R.verTodo, exact: true })).toBeVisible()
        await expect(contenido(page).locator('[data-ensayo], [data-corta], [data-preguntas-erradas], #largas, #cortas')).toHaveCount(0)
        await expect(contenido(page)).not.toContainText(AJENO.nombre)
        await expect(contenido(page)).not.toContainText(E.detalle)
        await medir(page, info, `l15a-ajeno-${ancho}`)
      })
    })

    test('L15-c · con largas y cortas, las dos anclas llevan el foco al título', async ({ browser }, info) => {
      test.setTimeout(180_000)
      await conDocente(browser, ancho, async (page) => {
        await page.goto(urlDeAlumno(ANA.id))
        const anclas = contenido(page).getByRole('navigation', { name: ANCLAS_DE_CORRECCIONES.irA, exact: true })
        await expect(anclas.getByRole('link')).toHaveText([ANCLAS_DE_CORRECCIONES.largas(1), ANCLAS_DE_CORRECCIONES.cortas(1)], { timeout: 60_000 })
        await medir(page, info, `l15c-anclas-${ancho}`)
        await anclas.getByRole('link', { name: ANCLAS_DE_CORRECCIONES.cortas(1), exact: true }).click()
        await expect(page.locator('#cortas-titulo')).toBeFocused()
        await expect(page.locator('#cortas-titulo')).toBeInViewport()
        await anclas.getByRole('link', { name: ANCLAS_DE_CORRECCIONES.largas(1), exact: true }).click()
        await expect(page.locator('#largas-titulo')).toBeFocused()
        await expect(page.locator('#largas-titulo')).toBeInViewport()
      })
    })

    test('L15-c · con 0 largas no está el bloque de largas ni hay anclas', async ({ browser }, info) => {
      test.setTimeout(180_000)
      await conDocente(browser, ancho, async (page) => {
        await page.goto(urlDeAlumno(CARLA.id))
        await expect.poll(() => listaDeIds(page, 'data-corta'), { timeout: 60_000 }).toEqual([cortaDe.get(CARLA.id)])
        await expect(contenido(page).locator('#largas, [data-ensayo]')).toHaveCount(0)
        await expect(contenido(page).getByRole('navigation', { name: ANCLAS_DE_CORRECCIONES.irA, exact: true })).toHaveCount(0)
        await expect(tituloDe(page, ANCLAS_DE_CORRECCIONES.tituloDeLargas)).toHaveCount(0)
        await expect(contenido(page)).not.toContainText(E.detalle)
        await medir(page, info, `l15c-sin-largas-${ancho}`)
      })
    })

    test('L15-b · «Todo logrado» marca y pone la nota; bajar un criterio la cambia', async ({ browser }, info) => {
      test.setTimeout(180_000)
      await conDocente(browser, ancho, async (page) => {
        await page.goto(urlDeAlumno(ANA.id))
        const tarjeta = contenido(page).locator(`[data-ensayo="${ensayoDe.get(ANA.id)}"]`)
        const confirmar = tarjeta.getByRole('button', { name: new RegExp(`^(${E.confirmar}|${E.confirmarYSeguir})$`) })
        const nota = tarjeta.getByRole('textbox', { name: E.nota, exact: true })
        const criterios = tarjeta.locator('fieldset')
        await expect(criterios).toHaveCount(3, { timeout: 60_000 })
        await expect(confirmar).toBeDisabled()
        await expect(confirmar).toHaveAccessibleDescription(E.faltaParaConfirmar.todo)

        // Incompleto a mano: sigue apagado y dice qué falta (EQC13.1, B).
        await criterios.nth(0).getByRole('radio', { name: E.niveles.logrado, exact: true }).check()
        await expect(confirmar).toBeDisabled()
        await expect(confirmar).toHaveAccessibleDescription(E.faltaParaConfirmar.todo)

        await tarjeta.getByRole('button', { name: ETIQUETAS_ACCESIBLES.conContexto(E.todoLogrado, ANA.nombre), exact: true }).click()
        for (let i = 0; i < 3; i++) await expect(criterios.nth(i).getByRole('radio', { name: E.niveles.logrado, exact: true })).toBeChecked()
        await expect(nota).toHaveValue('10')
        await expect(confirmar).toBeEnabled()
        await expect(tarjeta.getByText(E.faltaParaConfirmar.nota)).toHaveCount(0)

        await criterios.nth(1).getByRole('radio', { name: E.niveles.parcial, exact: true }).check()
        await expect(nota).toHaveValue('8.3')
        await medir(page, info, `l15b-todo-logrado-${ancho}`)

        // Sin la nota, vuelve a apagarse y lo dice. No se confirma nada.
        await nota.fill('')
        await expect(confirmar).toBeDisabled()
        await expect(confirmar).toHaveAccessibleDescription(E.faltaParaConfirmar.nota)

        const sql = await sqlPromesa
        const [fila] = (await sql`SELECT is_correct FROM quiz_answers WHERE id = ${ensayoDe.get(ANA.id)!}`) as { is_correct: boolean | null }[]
        expect(fila.is_correct, '«Todo logrado» no confirma').toBeNull()
      })
    })

    test('L14-b · materia sin programa: «Subir programa» ofrece escribirlo y abre una unidad', async ({ browser }, info) => {
      test.setTimeout(180_000)
      await conDocente(browser, ancho, async (page) => {
        await page.goto(`/teacher/alumnos/${encodeURIComponent(DANI.id)}`)
        const subir = contenido(page).getByRole('button', { name: MIS_ALUMNOS.programaPendiente.subirDe(MATERIA_VACIA), exact: true })
        await expect(subir).toBeVisible({ timeout: 60_000 })
        await subir.click()
        const dialogo = page.getByRole('dialog')
        await expect(dialogo.getByText(SUBIR_PROGRAMA.sinArchivoPregunta, { exact: true })).toBeVisible({ timeout: 60_000 })
        const unidades = dialogo.locator('input[id^="wizard-unidad-"]')
        await expect(unidades).toHaveCount(0)
        await medir(page, info, `l14b-subir-${ancho}`)
        const escribir = dialogo.getByRole('button', { name: SUBIR_PROGRAMA.escribirlo, exact: true })
        await escribir.click()
        await expect(unidades).toHaveCount(1)
        await expect(unidades).toBeVisible()
        await expect(unidades).toBeFocused()
        // Tocarlo de nuevo no suma otra unidad vacía.
        await escribir.click()
        await expect(unidades).toHaveCount(1)
        await medir(page, info, `l14b-escribirlo-${ancho}`)
      })
    })
  })
}

test('no hubo uso de IA registrado para estas cuentas', async () => {
  const sql = await sqlPromesa
  const [uso] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id LIKE ${`${PREFIJO}%`}`) as { n: number }[]
  expect(Number(uso.n)).toBe(0)
})
