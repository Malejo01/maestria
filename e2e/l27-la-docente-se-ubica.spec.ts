import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Browser, type BrowserContext, type Page, type TestInfo } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { BASE } from './base'
import { ENSAYO, FICHA_ALUMNO } from '../lib/textos'

/**
 * L27 · La docente se ubica (docs/tandas/tanda-l27-la-docente-se-ubica-2026-12-27.md): C441, C442 y C444.
 * Sin IA: todo sembrado por SQL, y las rutas de IA cortadas.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l27-la-docente-se-ubica.spec.ts --workers=1
 *
 * Datos ficticios `eqa-l27-`; se borran al principio y al final, y se comprueba que no queda ninguna fila.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PREFIJO = 'eqa-l27-'
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `${PREFIJO}doc-${SUFIJO}`
const alumna = (clave: string, nombre: string) => ({ id: `${PREFIJO}${clave}-${SUFIJO}`, nombre: `${nombre} Prueba EQA L27` })
/** Con erradas y sin nada para corregir. */
const ANA = alumna('ana', 'Ana')
/** Con una corta por mirar. */
const BRUNO = alumna('bruno', 'Bruno')
/** Todo bien: sin «Ver lo que erró». */
const CARLA = alumna('carla', 'Carla')

const MATERIA = `eqa-l27- Matemática ${SUFIJO}`
const TAREA = `eqa-l27- Fracciones ${SUFIJO}`
const TP = `eqa-l27- Trabajo práctico ${SUFIJO}`
const ANCHOS = [390, 1280] as const
const RUTAS_DE_IA = /\/api\/(generate-quiz|quiz\/grade|curriculum\/parse-program|teacher\/correcciones\/\d+\/sugerir|autodidacta\/[^/]+\/trabajo-practico)/
const E = ENSAYO.correcciones

const sqlPromesa = sqlDeStaging()
type Sql = Awaited<typeof sqlPromesa>
let asignacionTarea = 0
const pedidosDeIA: string[] = []

/** Larga, con saltos de línea y una fórmula: más de 5 renglones y de 280 caracteres. */
const CONSIGNA_LARGA = [
  'eqa-l27- Trabajo sobre fracciones.',
  '1. Explicá con tus palabras qué significa simplificar una fracción y para qué sirve.',
  '2. Simplificá $\\frac{12}{18}$ y contá los pasos que seguiste.',
  '3. Inventá un problema de la vida cotidiana que se resuelva con fracciones equivalentes.',
  '4. Dibujá dos representaciones distintas de la misma cantidad.',
  '5. Compará tu respuesta con la de un compañero y anotá las diferencias.',
  '6. Cerrá con una conclusión de dos renglones.',
].join('\n')
const CONSIGNA_CORTA = 'eqa-l27- ¿Cuál es la mitad de ocho?'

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
    VALUES (${id}, ${`${id}@example.com`}, 'Docente Prueba EQA L27', 'DOCENTE', true, 'particular', 3, NOW() + INTERVAL '90 days', NOW(), NOW())
  `
}

async function materiaConGrupo(sql: Sql, docenteId: string, materia: string, unidades: unknown[], alumnos: { id: string; nombre: string }[]) {
  // Con nivel y año, como toda materia dada de alta sin programa (AE3 los exige).
  const [programa] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units, nivel, grado)
    VALUES (${docenteId}, ${materia}, '{}'::jsonb, ${JSON.stringify(unidades)}::jsonb, 'Secundario', '3er Año') RETURNING id
  `) as { id: number }[]
  const codigo = `R${Math.random().toString(36).slice(2, 7).toUpperCase()}`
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

const multiple = (i: number) => ({
  id: `l27-q${i}`,
  type: 'multiple_choice',
  topic: 't',
  topicName: 'Fracciones',
  question: `eqa-l27- Consigna ${i + 1}: simplificá la fracción.`,
  options: ['un medio', 'un tercio', 'un cuarto'],
  correctAnswer: 0,
  explanation: 'Se divide arriba y abajo por el mismo número.',
})
const PREGUNTAS_1 = [0, 1, 2, 3, 4, 5].map(multiple)
const PREGUNTAS_TP = [
  { id: 'l27-larga', type: 'essay', topic: 't', topicName: 'Fracciones', question: CONSIGNA_LARGA, rubrica: [{ criterio: 'Explica' }], explanation: 'Dividir por un divisor común.' },
  { id: 'l27-c', type: 'short_answer', topic: 't', topicName: 'Fracciones', question: CONSIGNA_CORTA, acceptedAnswers: ['cuatro'], explanation: 'Cuatro.' },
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
  const m = await materiaConGrupo(sql, DOCENTE_ID, MATERIA, [{ id: 'u', name: 'Unidad 1', topics: [{ id: 't', name: 'Fracciones' }] }], [ANA, BRUNO, CARLA])
  asignacionTarea = await tarea(sql, m, TAREA, PREGUNTAS_1)
  const grupo = m.grupoId
  for (const [a, bien] of [[ANA, 0], [BRUNO, 5], [CARLA, 6]] as const) {
    const id = await intento(sql, { alumno: a.id, grupo, asignacion: asignacionTarea, total: 6, bien, mal: 6 - bien, nota: Math.round((bien / 6) * 1000) / 100, dias: 2 })
    for (let i = 0; i < 6; i++) await respuestaMultiple(sql, id, i, i < bien)
  }
  // La tarea con la consigna larga (la lee el Banco) y la corta por mirar de Bruno.
  const asignacionTp = await tarea(sql, m, TP, PREGUNTAS_TP)
  const deBruno = await intento(sql, { alumno: BRUNO.id, grupo, asignacion: asignacionTp, total: 2, bien: 1, mal: 1, nota: 5, dias: 1 })
  await respuestaEscrita(sql, deBruno, 1, 'dos')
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
  expect(Number(quedan.n), 'no queda ninguna fila eqa-l27-').toBe(0)
})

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

// --- recorrido -----------------------------------------------------------------------------------

const h1 = (page: Page) => contenido(page).getByRole('heading', { level: 1 })

for (const ancho of ANCHOS) {
  test.describe(`a ${ancho} px`, () => {
    test('C441 · en correcciones la pestaña activa queda dentro de la tira', async ({ browser }, info) => {
      test.setTimeout(180_000)
      await conDocente(browser, ancho, async (page) => {
        await page.goto('/teacher/correcciones')
        const tira = contenido(page).locator('[data-desplazable]').filter({ has: page.locator('[data-pestanas-de-tareas]') })
        const activa = contenido(page).locator('[data-pestanas-de-tareas] [aria-current="page"]')
        // Con la cuenta ya puesta, que ensancha la pestaña.
        await expect(activa).toHaveAttribute('data-para-corregir', '1', { timeout: 60_000 })
        await expect
          .poll(async () => {
            const a = await activa.boundingBox()
            const t = await tira.boundingBox()
            if (!a || !t) return 'sin caja'
            return a.x >= t.x - 1 && a.x + a.width <= t.x + t.width + 1 ? 'dentro' : `activa ${a.x}..${a.x + a.width}, tira ${t.x}..${t.x + t.width}`
          })
          .toBe('dentro')
        // A 390 las cinco no entran: la activa (la última) solo se ve porque la tira se desplazó.
        const corrida = await activa.evaluate((el) => {
          for (let n = el.parentElement; n; n = n.parentElement) if (n.scrollLeft > 0) return n.scrollLeft
          return 0
        })
        if (ancho < 640) expect(corrida, 'la tira se desplazó').toBeGreaterThan(0)
        else expect(corrida, 'a 1280 entran todas').toBe(0)
        expect(await page.evaluate(() => window.scrollY), 'la página no se movió').toBe(0)
        await medir(page, info, `c441-pestanas-${ancho}`)
      })
    })

    test('C442 · en el Banco la consigna larga viene recortada y «Ver la consigna entera» la abre', async ({ browser }, info) => {
      test.setTimeout(180_000)
      await conDocente(browser, ancho, async (page) => {
        await page.goto('/teacher/banco')
        const tarjetas = contenido(page).locator('[data-pregunta-del-banco]')
        const larga = tarjetas.filter({ hasText: 'eqa-l27- Trabajo sobre fracciones.' })
        await expect(larga).toHaveCount(1, { timeout: 60_000 })
        const consigna = larga.locator('[data-consigna]')
        const medida = () =>
          consigna.evaluate((el) => {
            const s = getComputedStyle(el)
            return { alto: el.clientHeight, entero: el.scrollHeight, renglon: parseFloat(s.lineHeight), saltos: s.whiteSpace }
          })
        const cerrada = await medida()
        expect(cerrada.saltos).toBe('pre-line')
        expect(cerrada.alto, 'a lo sumo 4 renglones').toBeLessThanOrEqual(cerrada.renglon * 4 + 2)
        expect(cerrada.entero, 'hay texto recortado').toBeGreaterThan(cerrada.alto + 1)

        const ver = larga.getByRole('button', { name: E.verConsigna, exact: true })
        await expect(ver).toHaveAttribute('aria-expanded', 'false')
        expect((await ver.boundingBox())!.height, 'blanco de 44 px').toBeGreaterThanOrEqual(43.5)
        const casilla = larga.getByRole('checkbox')
        await medir(page, info, `c442-recortada-${ancho}`)
        await ver.click()
        const plegar = larga.getByRole('button', { name: E.plegarConsigna, exact: true })
        await expect(plegar).toHaveAttribute('aria-expanded', 'true')
        const abierta = await medida()
        expect(abierta.alto).toBeGreaterThan(cerrada.alto)
        expect(abierta.entero - abierta.alto, 'entera').toBeLessThanOrEqual(1)
        // Siete renglones escritos: cada salto se respeta.
        expect(abierta.alto).toBeGreaterThanOrEqual(abierta.renglon * 7 - 2)
        await expect(consigna.locator('.katex')).toBeVisible()
        await expect(casilla, 'abrir no tilda').not.toBeChecked()
        await medir(page, info, `c442-entera-${ancho}`)
        // Con teclado.
        await plegar.focus()
        await page.keyboard.press('Enter')
        await expect(ver).toHaveAttribute('aria-expanded', 'false')
        expect((await medida()).alto).toBe(cerrada.alto)

        const corta = tarjetas.filter({ hasText: CONSIGNA_CORTA })
        await expect(corta).toHaveCount(1)
        await expect(corta.getByRole('button', { name: E.verConsigna, exact: true })).toHaveCount(0)
      })
    })

    test('C444 · en la ficha con erradas, «Ver lo que erró» lleva a la revisión', async ({ browser }, info) => {
      test.setTimeout(180_000)
      await conDocente(browser, ancho, async (page) => {
        await page.goto(`/teacher/alumnos/${encodeURIComponent(ANA.id)}`)
        const enlace = contenido(page).getByRole('link', { name: FICHA_ALUMNO.planilla.verLoQueErro.etiqueta(TAREA), exact: true })
        await expect(enlace).toBeVisible({ timeout: 60_000 })
        await expect(enlace).toHaveText(FICHA_ALUMNO.planilla.verLoQueErro.boton)
        expect((await enlace.boundingBox())!.height, 'blanco de 44 px').toBeGreaterThanOrEqual(43.5)
        await medir(page, info, `c444-ficha-${ancho}`)
        await enlace.click()
        await page.waitForURL(/\/teacher\/correcciones\?/, { timeout: 60_000 })
        const q = new URL(page.url()).searchParams
        expect(q.get('alumno')).toBe(ANA.id)
        expect(q.get('tarea')).toBe(String(asignacionTarea))
        expect(new URL(page.url()).hash).toBe('#lo-que-erro')
        const seccion = contenido(page).locator('#lo-que-erro')
        await expect(seccion.locator('[data-pregunta-errada]')).toHaveCount(6, { timeout: 60_000 })
        await medir(page, info, `c444-lo-que-erro-${ancho}`)
      })
    })

    test('C444 · sin erradas no hay «Ver lo que erró»', async ({ browser }) => {
      test.setTimeout(180_000)
      await conDocente(browser, ancho, async (page) => {
        await page.goto(`/teacher/alumnos/${encodeURIComponent(CARLA.id)}`)
        await expect(contenido(page).getByRole('link', { name: FICHA_ALUMNO.planilla.verRespuestas(TAREA) })).toBeVisible({ timeout: 60_000 })
        await expect(contenido(page).getByRole('link', { name: /^Ver lo que erró/ })).toHaveCount(0)
      })
    })

    test('C444 · el salto a #lo-que-erro llega a la sección', async ({ browser }) => {
      test.setTimeout(180_000)
      await conDocente(browser, ancho, async (page) => {
        await page.goto(`/teacher/alumnos/${encodeURIComponent(ANA.id)}`)
        await contenido(page).getByRole('link', { name: FICHA_ALUMNO.planilla.verLoQueErro.etiqueta(TAREA), exact: true }).click()
        const seccion = contenido(page).locator('#lo-que-erro')
        await expect(seccion.locator('[data-pregunta-errada]')).toHaveCount(6, { timeout: 60_000 })
        // Llegar es quedar arriba (su margen es de 96 px). Si solo quedara a la vista, podría ser el scroll que venía de la ficha.
        await expect.poll(async () => Math.round((await seccion.boundingBox())!.y), { message: 'tope de la sección', timeout: 10_000 }).toBeLessThanOrEqual(120)
        expect((await seccion.boundingBox())!.y).toBeGreaterThanOrEqual(0)
      })
    })

    test('C444 · si la única errada es una corta, esa tarea no ofrece «Ver lo que erró»', async ({ browser }) => {
      test.setTimeout(180_000)
      await conDocente(browser, ancho, async (page) => {
        await page.goto(`/teacher/alumnos/${encodeURIComponent(BRUNO.id)}`)
        const link = (tarea: string) => contenido(page).getByRole('link', { name: FICHA_ALUMNO.planilla.verLoQueErro.etiqueta(tarea), exact: true })
        // La de opción múltiple sí: la condición SQL corre contra staging y cuenta.
        await expect(link(TAREA)).toHaveAttribute('href', new RegExp(`tarea=${asignacionTarea}#lo-que-erro$`), { timeout: 60_000 })
        await expect(contenido(page).getByRole('link', { name: FICHA_ALUMNO.planilla.verRespuestas(TP) })).toBeVisible()
        await expect(link(TP)).toHaveCount(0)
      })
    })

    test('C444 · sin pendientes el h1 es «Respuestas de {alumno}»', async ({ browser }, info) => {
      test.setTimeout(180_000)
      await conDocente(browser, ancho, async (page) => {
        await page.goto(`/teacher/correcciones?alumno=${encodeURIComponent(ANA.id)}&tarea=${asignacionTarea}`)
        await expect(h1(page)).toHaveText(E.tituloDe(ANA.nombre), { timeout: 60_000 })
        await medir(page, info, `c444-titulo-${ancho}`)
      })
    })

    test('C444 · con algo pendiente, o sin filtro, el h1 queda igual', async ({ browser }) => {
      test.setTimeout(180_000)
      await conDocente(browser, ancho, async (page) => {
        const sql = await sqlPromesa
        const [fila] = (await sql`SELECT assignment_id FROM quiz_attempts WHERE user_id = ${BRUNO.id} AND assignment_id <> ${asignacionTarea}`) as { assignment_id: number }[]
        await page.goto(`/teacher/correcciones?alumno=${encodeURIComponent(BRUNO.id)}&tarea=${fila.assignment_id}`)
        await expect(contenido(page).locator('[data-corta]')).toHaveCount(1, { timeout: 60_000 })
        await expect(h1(page)).toHaveText(E.titulo)
        await page.goto('/teacher/correcciones')
        await expect(h1(page)).toHaveText(E.titulo, { timeout: 60_000 })
      })
    })
  })
}

test('no hubo uso de IA registrado para estas cuentas', async () => {
  const sql = await sqlPromesa
  const [uso] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id LIKE ${`${PREFIJO}%`}`) as { n: number }[]
  expect(Number(uso.n)).toBe(0)
})
