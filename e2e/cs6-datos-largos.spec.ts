import { mkdirSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { contenido, aparece, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { CONSENTIMIENTO_CURSO_VERSION, LARGO_MAXIMO_NOMBRE_DE_CURSO } from '../lib/cursos-institucion'
import { CURSOS_INSTITUTO as C, PAGINA_DEL_GRUPO, SEGUIMIENTO_CURSO as S, WIZARD_TEMARIO } from '../lib/textos'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'

/**
 * CS6 · Datos largos en lo nuevo de `loop6`: se leen enteros a 390 y a 1280 px (docs/tandas/tanda-cs-2026-12-21.md). Sin IA.
 *
 * Todo ficticio, con prefijo `stg-cs6-` y @staging.invalid, sobre el «Instituto Demo» de staging. Los datos largos son palabras
 * sin espacios (el peor caso) y nombres de muchas palabras. En cada pantalla, a 390 y 1280 y en claro y en oscuro, se afirma:
 *   - sin desborde horizontal (la página y el contenedor del dato);
 *   - el dato completo está en el DOM como texto (no solo en `title`);
 *   - un dato con `line-clamp` tiene su texto entero en el DOM y la altura visible no pasa de dos renglones.
 * Pantallas: portada del portal y su carrera abierta, `/teacher/institucion/cursos`, seguimiento del curso (alumna de nombre largo),
 * «Ver cómo respondieron» (opción de 120 caracteres) y el menú de usuario de una docente de nombre largo.
 * Cualquier pedido a una ruta de IA se ataja y se cuenta: tiene que dar 0.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cs6-datos-largos.spec.ts --workers=1
 */
const SUFIJO = Date.now().toString(36)
const DIR = carpetaDeCapturas('cs6')
const SLUG = 'instituto-demo'
const DOCENTE_ID = `stg-cs6-docente-${SUFIJO}`
const ALUMNA_ID = `stg-cs6-alumna-${SUFIJO}`
const ALUMNOS_GRUPO = [0, 1, 2].map((i) => `stg-cs6-g${i}-${SUFIJO}`)

const PALABRA = (n: number, base = 'Interdisciplinariedad') => base.repeat(Math.ceil(n / base.length)).slice(0, n)
const CARRERA = `Tecnicatura-${PALABRA(70)} en Gestion Ficticia`
const MATERIA = `Seminario-${PALABRA(70)} de Practica Profesionalizante Ficticia`
const NOMBRE_DOCENTE = `Docente-${PALABRA(60, 'Prueba')} Apellido-${PALABRA(40, 'Ficticio')}`
const NOMBRE_ALUMNA = `Alumna-${PALABRA(60, 'Ficticia')} Apellido-${PALABRA(50, 'Inventado')}`
// El campo admite 80 (LARGO_MAXIMO_NOMBRE_DE_CURSO): el más largo que puede escribir una docente, con el sufijo adelante para ubicarlo.
const CURSO = `Curso CS6 ${SUFIJO} ${PALABRA(80)}`.slice(0, LARGO_MAXIMO_NOMBRE_DE_CURSO)
const TEMARIO = [
  { name: `Unidad 1 ${PALABRA(70, 'Fundamentacion')}`, topics: [{ name: `Tema-${PALABRA(80, 'Epistemologico')}` }, { name: 'Tema corto' }] },
  { name: 'Unidad 2', topics: [{ name: 'Otro tema' }] },
]
const OPCION_LARGA = `Opcion de 120 caracteres sin cortes: ${PALABRA(60, 'Revolucion')} y ${PALABRA(20, 'Mayo')}`.slice(0, 120)
const PREGUNTA = {
  id: 'cs6-q0',
  texto: `¿Cual de estas respuestas es la larga? ${PALABRA(120, 'Consigna')}`,
  opciones: [OPCION_LARGA, 'Una corta', 'Otra opcion mas', 'La ultima'],
  correcta: 0,
}
const MARCADAS = [0, 1, 1]

const T = PAGINA_DEL_GRUPO.tareas.masErradas
const aIA: string[] = []

// CT2 · «Mis alumnos», el paso de la materia y el Banco con la pregunta reportada. Todo ficticio, con prefijo `stg-ct2-`.
const ALUMNO_CT2_ID = `stg-ct2-g3-${SUFIJO}`
const NOMBRE_ALUMNO_CT2 = `Alumno-${PALABRA(60, 'Ficticio')} Apellido-${PALABRA(50, 'Inventado')}`
const CONTEXTO_CT2 = `Prepara-${PALABRA(70, 'Interdisciplinariedad')} para el final de ${PALABRA(40, 'Epistemologia')}`
const MATERIA_CT2 = `Seminario-${PALABRA(60)} Ficticio CT2 ${SUFIJO}`
const UNIDAD_CT2 = `Unidad-${PALABRA(50, 'Fundamentacion')} CT2`
const TEMA_CT2 = `Tema-${PALABRA(60, 'Epistemologico')} CT2`
const CONSIGNA_CT2 = `¿Cual es la palabra ct2 ${SUFIJO}? ${PALABRA(60, 'Sinespacios')} y ${PALABRA(110, 'Enunciado')}`
const MATERIA_PLAN_CT2 = `${PALABRA(40, 'Interdisciplinariedad')} ${PALABRA(49, 'Epistemologica')}`
const GRAVES = new Set(['critical', 'serious'])

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let programaId = 0
let institucionId = 0
let miembroCreado = false
let cursoId = 0
let materiaAlumna = 0
let grupoId = 0
let asignacionId = 0
let programaGrupoId = 0
let slugPrograma = ''
let grupoCt2Id = 0
let quizCt2Id = 0

const log = (que: string) => (e: unknown) => console.log(`[cs6] limpieza de ${que}:`, String(e).slice(0, 160))

test.beforeAll(async () => {
  mkdirSync(DIR, { recursive: true })
  const sql = await sqlPromesa
  const [inst] = (await sql`SELECT id FROM instituciones WHERE slug = ${SLUG}`) as { id: number }[]
  if (!inst) throw new Error('No está el «Instituto Demo» en staging (scripts/seed-staging-instituto-demo.ts)')
  institucionId = Number(inst.id)
  slugPrograma = `stgcs6${SUFIJO}`.slice(0, 20)
  const [prog] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, nivel, temario, estado, creado_por, institucion_id)
    VALUES (${slugPrograma}, ${MATERIA}, ${CARRERA}, 'Superior', ${JSON.stringify(TEMARIO)}::jsonb, 'publicado', ${DOCENTE_ID}, ${institucionId})
    RETURNING id
  `) as { id: number }[]
  programaId = Number(prog.id)

  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, ${NOMBRE_DOCENTE}, 'DOCENTE', true, 'curso', NOW(), NOW())
  `
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${ALUMNA_ID}, ${`${ALUMNA_ID}@staging.invalid`}, ${NOMBRE_ALUMNA}, 'ALUMNO', true, NULL, NOW(), NOW())
  `
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${institucionId}, ${DOCENTE_ID}, 'docente')`
  miembroCreado = true

  // El grupo con una tarea de una pregunta: la docente (mismo usuario) la ve en «Las que más erraron».
  const [tp] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units) VALUES (${DOCENTE_ID}, ${`E2E CS6 Historia ${SUFIJO}`}, '{}'::jsonb, ${JSON.stringify([{ name: 'Unidad 1', topics: [{ id: 't', name: 'Historia' }] }])}::jsonb) RETURNING id
  `) as { id: number }[]
  programaGrupoId = Number(tp.id)
  const [grupo] = (await sql`
    INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
    VALUES (${DOCENTE_ID}, ${programaGrupoId}, ${`E2E CS6 ${SUFIJO}`}, ${`CS${Math.random().toString(36).slice(2, 6).toUpperCase()}`}, 'open') RETURNING id
  `) as { id: number }[]
  grupoId = Number(grupo.id)
  const preguntas = [{ id: PREGUNTA.id, type: 'multiple_choice', topic: 't', topicName: 'Historia', question: PREGUNTA.texto, options: PREGUNTA.opciones, correctAnswer: PREGUNTA.correcta, explanation: 'Explicación' }]
  const [quiz] = (await sql`
    INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${programaGrupoId}, ${`Tarea CS6 ${SUFIJO}`}, ${`E2E CS6 Historia ${SUFIJO}`}, 'teorico', 'saved', ${JSON.stringify([{ id: 't', name: 'Historia' }])}, 1, ${JSON.stringify(preguntas)}, NOW(), NOW())
    RETURNING id
  `) as { id: number }[]
  const [asignacion] = (await sql`INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id) VALUES (${grupoId}, ${quiz.id}) RETURNING id`) as { id: number }[]
  asignacionId = Number(asignacion.id)
  for (const [i, id] of ALUMNOS_GRUPO.entries()) {
    const nombre = `Alumno Prueba ${i}`
    const acierta = MARCADAS[i] === PREGUNTA.correcta
    await sql`INSERT INTO users (id, email, name, role, is_onboarded, is_guest, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, 'ALUMNO', true, false, NOW(), NOW())`
    await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status) VALUES (${grupoId}, ${id}, ${nombre}, true, 'active')`
    const [fila] = (await sql`
      INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
      VALUES (${id}, ${`E2E CS6 Historia ${SUFIJO}`}, 'teorico', ARRAY['Historia'], 1, ${acierta ? 1 : 0}, ${acierta ? 0 : 1}, ${acierta ? 10 : 0}, ${acierta}, NOW() - make_interval(hours => ${10 - i}), ${grupoId}, ${asignacionId})
      RETURNING id
    `) as { id: number }[]
    await sql`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name)
      VALUES (${fila.id}, 0, ${PREGUNTA.id}, ${PREGUNTA.texto}, 'multiple_choice', ${JSON.stringify(PREGUNTA.opciones)}::jsonb, ${MARCADAS[i]}, ${PREGUNTA.correcta}, NULL, ${acierta}, 'Explicación', 'Historia')
    `
  }

  // CT2 · Un cuarto alumno (nombre y contexto largos, sin intentos) en un grupo propio, para no mover lo que miden los casos 3 y 4.
  // Ese grupo tiene una materia de nombre largo con un cuestionario de una pregunta de consigna larga, reportada por ese alumno.
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, is_guest, created_at, updated_at) VALUES (${ALUMNO_CT2_ID}, ${`${ALUMNO_CT2_ID}@staging.invalid`}, ${NOMBRE_ALUMNO_CT2}, 'ALUMNO', true, false, NOW(), NOW())`
  const unidadesCt2 = [{ name: UNIDAD_CT2, topics: [{ id: 'ct2t', name: TEMA_CT2 }] }]
  const [tp2] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units) VALUES (${DOCENTE_ID}, ${MATERIA_CT2}, '{}'::jsonb, ${JSON.stringify(unidadesCt2)}::jsonb) RETURNING id
  `) as { id: number }[]
  const [grupo2] = (await sql`
    INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
    VALUES (${DOCENTE_ID}, ${tp2.id}, ${`E2E CT2 ${SUFIJO}`}, ${`CT${Math.random().toString(36).slice(2, 6).toUpperCase()}`}, 'open') RETURNING id
  `) as { id: number }[]
  grupoCt2Id = Number(grupo2.id)
  await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status, contexto) VALUES (${grupoCt2Id}, ${ALUMNO_CT2_ID}, ${NOMBRE_ALUMNO_CT2}, true, 'active', ${CONTEXTO_CT2})`
  const preguntaCt2 = [{ id: 'ct2-q1', type: 'multiple_choice', topic: 'ct2t', topicName: TEMA_CT2, question: CONSIGNA_CT2, options: ['Una', 'Dos', 'Tres', 'Cuatro'], correctAnswer: 1, explanation: 'Explicación' }]
  const [quiz2] = (await sql`
    INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, pedagogy_context, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${tp2.id}, ${`Tarea CT2 ${SUFIJO}`}, ${MATERIA_CT2}, 'practico', 'saved', ${JSON.stringify([{ id: 'ct2t', name: TEMA_CT2 }])}, 1, ${JSON.stringify(preguntaCt2)}, NULL, NOW(), NOW())
    RETURNING id
  `) as { id: number }[]
  quizCt2Id = Number(quiz2.id)
  await sql`
    INSERT INTO feedback_reports (user_id, is_guest, role, description, pathname, question_id, question_type, status, teacher_quiz_id, classroom_id, question_index)
    VALUES (${ALUMNO_CT2_ID}, false, 'ALUMNO', ${`Reporte ficticio stg-ct2 ${SUFIJO}`}, '/quiz', 'ct2-q1', 'multiple_choice', 'nuevo', ${quizCt2Id}, ${grupoCt2Id}, 0)
  `
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  // CT2: primero lo que cuelga de la materia y del grupo propios (reporte, miembro, grupo, cuestionario).
  await sql`DELETE FROM feedback_reports WHERE user_id = ${ALUMNO_CT2_ID}`.catch(log('reportes'))
  await sql`DELETE FROM classroom_members WHERE user_id = ${ALUMNO_CT2_ID}`.catch(log('miembro de CT2'))
  if (grupoCt2Id) await sql`DELETE FROM classrooms WHERE id = ${grupoCt2Id}`.catch(log('grupo de CT2'))
  if (quizCt2Id) await sql`DELETE FROM teacher_quizzes WHERE id = ${quizCt2Id}`.catch(log('cuestionario de CT2'))
  const ids = [ALUMNA_ID, ...ALUMNOS_GRUPO, ALUMNO_CT2_ID]
  await sql`UPDATE teacher_programs SET curso_id = NULL WHERE curso_id IN (SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID})`.catch(log('materias del curso'))
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${ALUMNA_ID}`.catch(log('resultados'))
  await sql`DELETE FROM quiz_attempts WHERE user_id = ANY(${ALUMNOS_GRUPO})`.catch(log('intentos'))
  await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${[ALUMNA_ID, DOCENTE_ID]})`.catch(log('materias'))
  await sql`DELETE FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID}`.catch(log('cursos'))
  if (miembroCreado) await sql`DELETE FROM miembros_institucion WHERE user_id = ${DOCENTE_ID}`.catch(log('membresía'))
  await sql`DELETE FROM programas_compartidos WHERE id = ${programaId}`.catch(log('programa'))
  await sql`DELETE FROM users WHERE id = ANY(${[DOCENTE_ID, ...ids]})`.catch(log('usuarios'))
})

async function contexto(browser: import('@playwright/test').Browser, ancho: number, esquema: 'light' | 'dark'): Promise<BrowserContext> {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: ancho > 600 ? 800 : 844 }, colorScheme: esquema, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(ctx)
  // CU5 (P1-3): la app no sigue el esquema del sistema; el oscuro se elige y vive en localStorage (lib/tema.ts: CLAVE_TEMA = 'maestria-tema', valor 'oscuro').
  if (esquema === 'dark') await ctx.addInitScript(() => { try { window.localStorage.setItem('maestria-tema', 'oscuro') } catch { /* sin storage */ } })
  return ctx
}

function vigilarIA(page: Page) {
  page.on('request', (r) => {
    if (/\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/.test(new URL(r.url()).pathname)) aIA.push(r.url())
  })
}

/** Sin desborde horizontal en la página; con `dato`, tampoco en el contenedor, y el texto completo en el DOM. */
async function sinDesborde(page: Page, pantalla: string) {
  const { ancho, visible } = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: window.innerWidth }))
  expect(ancho, `${pantalla}: scrollWidth ${ancho} > innerWidth ${visible}`).toBeLessThanOrEqual(visible)
}

/** El dato (completo en el DOM como texto) cabe en su caja y no sale del ancho de la pantalla. */
async function datoEntero(page: Page, pantalla: string, dato: Locator, texto: string, maxRenglones?: number) {
  await expect(dato.first(), `${pantalla}: el texto completo está en el DOM`).toContainText(texto)
  const medida = await dato.first().evaluate((el) => {
    const r = el.getBoundingClientRect()
    const estilo = getComputedStyle(el)
    const alto = parseFloat(estilo.lineHeight) || parseFloat(estilo.fontSize) * 1.4
    return { derecha: r.right, izquierda: r.left, desbordaCaja: el.scrollWidth > el.clientWidth + 1, renglones: Math.round(r.height / alto) }
  })
  const viewport = page.viewportSize()!.width
  expect(medida.derecha, `${pantalla}: el dato no sale por la derecha`).toBeLessThanOrEqual(viewport + 1)
  expect(medida.izquierda, `${pantalla}: el dato no sale por la izquierda`).toBeGreaterThanOrEqual(-1)
  expect(medida.desbordaCaja, `${pantalla}: el dato no desborda su caja`).toBe(false)
  if (maxRenglones) expect(medida.renglones, `${pantalla}: a lo sumo ${maxRenglones} renglones`).toBeLessThanOrEqual(maxRenglones)
}

const modo = (e: 'light' | 'dark') => (e === 'light' ? 'claro' : 'oscuro')

for (const ancho of [390, 1280]) {
  for (const esquema of ['light', 'dark'] as const) {
    test(`1 · portada del portal, carrera y materia largas (${ancho} px, ${modo(esquema)})`, async ({ browser }) => {
      test.setTimeout(120_000)
      const ctx = await contexto(browser, ancho, esquema)
      try {
        const page = await ctx.newPage()
        vigilarIA(page)
        await page.goto(`/i/${SLUG}`)
        if (esquema === 'dark') await expect(page.locator('html')).toHaveAttribute('data-theme', 'oscuro') // CU5: el oscuro es de verdad
        // BW1: la portada va por pasos. Primero la carrera (su nombre largo se ve entero), después el año si hace falta.
        const botonCarrera = page.getByRole('button', { name: new RegExp(`^${CARRERA.slice(0, 40)}`) })
        await expect(botonCarrera).toBeVisible({ timeout: 60_000 })
        const nombreCarrera = botonCarrera.locator('span', { hasText: CARRERA })
        await datoEntero(page, 'portada: carrera', nombreCarrera, CARRERA)
        await botonCarrera.click()
        // Con un solo año el portal salta directo a las materias; con varios hay que elegir el año de la materia.
        const anios = page.getByRole('button', { name: /^(\d\.(er|º) año|Otras materias)$/ })
        const botonMateria = page.getByRole('button', { name: new RegExp(`^${MATERIA.slice(0, 40)}`) })
        await anios.or(botonMateria).first().waitFor({ state: 'visible', timeout: 30_000 })
        if ((await anios.count()) > 0) await anios.first().click()
        const materia = botonMateria.locator('span', { hasText: MATERIA })
        await datoEntero(page, 'portada: materia', materia, MATERIA)
        await sinDesborde(page, 'portada')
        await page.screenshot({ path: `${DIR}/portada-${ancho}-${modo(esquema)}.png`, fullPage: true })
      } finally {
        await ctx.close().catch(() => {})
      }
    })
  }
}

test('2 · la docente crea un curso de nombre largo y una alumna de nombre largo se suma y comparte', async ({ browser }) => {
  test.setTimeout(240_000)
  const ctxD = await contexto(browser, 1280, 'light')
  const ctxA = await contexto(browser, 390, 'light')
  try {
    const docente = await ctxD.newPage()
    await entrarConId(docente, DOCENTE_ID)
    await docente.goto('/teacher/institucion/cursos')
    await expect(docente.getByRole('heading', { name: C.docente.titulo, level: 1 })).toBeVisible({ timeout: 60_000 })
    await contenido(docente).getByLabel(C.docente.crear.nombre, { exact: true }).fill(CURSO)
    await docente.getByLabel(C.docente.crear.programa, { exact: true }).selectOption(String(programaId))
    await docente.getByRole('button', { name: C.docente.crear.boton }).click()
    const campo = docente.getByRole('textbox', { name: C.docente.link.etiqueta })
    await expect(campo).toBeVisible({ timeout: 60_000 })
    const link = new URL(await campo.inputValue())
    const sql = await sqlPromesa
    const [c] = (await sql`SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} AND nombre = ${CURSO}`) as { id: number }[]
    cursoId = Number(c.id)

    const alumna = await ctxA.newPage()
    await entrarConId(alumna, ALUMNA_ID)
    await alumna.goto(link.pathname)
    await alumna.getByRole('button', { name: C.sumarse.boton }).click()
    await alumna.waitForURL(/\/autodidacta\/\d+/, { timeout: 60_000 })
    materiaAlumna = Number(new URL(alumna.url()).pathname.split('/').pop())
    await sql`UPDATE teacher_programs SET compartir_con_profe = TRUE, compartido_en = NOW(), retirado_en = NULL, consentimiento_version = ${CONSENTIMIENTO_CURSO_VERSION} WHERE id = ${materiaAlumna} AND user_id = ${ALUMNA_ID}`
    const por = JSON.stringify([{ tema: TEMARIO[0].topics[0].name, correctas: 0, total: 3 }, { tema: 'Tema corto', correctas: 3, total: 3 }])
    await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${ALUMNA_ID}, ${materiaAlumna}, 'practica', ${por}::jsonb, NOW() - make_interval(days => 1))`
  } finally {
    await ctxD.close().catch(() => {})
    await ctxA.close().catch(() => {})
  }
})

for (const ancho of [390, 1280]) {
  for (const esquema of ['light', 'dark'] as const) {
    test(`3 · cursos del instituto y seguimiento con nombres largos (${ancho} px, ${modo(esquema)})`, async ({ browser }) => {
      test.skip(!cursoId, 'depende del test 2')
      test.setTimeout(120_000)
      const ctx = await contexto(browser, ancho, esquema)
      try {
        const page = await ctx.newPage()
        vigilarIA(page)
        await entrarConId(page, DOCENTE_ID)
        await page.goto('/teacher/institucion/cursos')
        if (esquema === 'dark') await expect(page.locator('html')).toHaveAttribute('data-theme', 'oscuro') // CU5: el oscuro es de verdad
        const tarjeta = page.locator(`[data-curso="${cursoId}"]`)
        await expect(tarjeta).toBeVisible({ timeout: 60_000 })
        await datoEntero(page, 'cursos: nombre del curso', tarjeta.locator('h2'), CURSO)
        await datoEntero(page, 'cursos: programa', tarjeta.locator('p', { hasText: MATERIA }), MATERIA)
        await sinDesborde(page, 'cursos')
        await page.screenshot({ path: `${DIR}/cursos-${ancho}-${modo(esquema)}.png`, fullPage: true })

        await page.goto(`/teacher/institucion/seguimiento?curso=${cursoId}`)
        await expect(contenido(page).locator('[data-comparten]')).toHaveText(S.comparten(1), { timeout: 60_000 })
        const vista = page.locator(ancho < 768 ? '[data-vista="tarjetas"]' : '[data-vista="tabla"]')
        await datoEntero(page, 'seguimiento: alumna', vista.locator('[data-alumno]').first().getByText(NOMBRE_ALUMNA, { exact: true }).first(), NOMBRE_ALUMNA)
        await datoEntero(page, 'seguimiento: curso', page.locator('h2', { hasText: CURSO }).first(), CURSO)
        await sinDesborde(page, 'seguimiento')
        // El tema largo, con los temas de la alumna abiertos.
        await vista.locator('[data-alumno]').first().getByRole('button', { name: /temas/i }).first().click()
        // El de la alumna, a la vista (el mismo tema también está, cerrado, en «Sugerir temas para practicar»).
        await datoEntero(page, 'seguimiento: tema largo', vista.locator('[data-alumno]').first().getByText(TEMARIO[0].topics[0].name, { exact: true }).filter({ visible: true }).first(), TEMARIO[0].topics[0].name)
        await sinDesborde(page, 'seguimiento con temas')
        await page.screenshot({ path: `${DIR}/seguimiento-${ancho}-${modo(esquema)}.png`, fullPage: true })
      } finally {
        await ctx.close().catch(() => {})
      }
    })
  }
}

for (const ancho of [390, 1280]) {
  for (const esquema of ['light', 'dark'] as const) {
    test(`4 · «Ver cómo respondieron» con una opción de 120 caracteres (${ancho} px, ${modo(esquema)})`, async ({ browser }) => {
      test.setTimeout(180_000)
      const ctx = await contexto(browser, ancho, esquema)
      try {
        const page = await ctx.newPage()
        vigilarIA(page)
        await entrarConId(page, DOCENTE_ID)
        await page.goto(`/teacher/grupos/${grupoId}?pestaña=tareas&tarea=${asignacionId}`)
        if (esquema === 'dark') await expect(page.locator('html')).toHaveAttribute('data-theme', 'oscuro') // CU5: el oscuro es de verdad
        const seccion = page.locator('section[aria-labelledby^="mas-erradas-"]')
        await expect(seccion.getByRole('heading', { level: 4, name: T.titulo })).toBeVisible({ timeout: 60_000 })
        const item = seccion.getByRole('listitem').first()
        await item.getByRole('button', { name: T.comoRespondieronDe(1) }).click()
        const opcion = item.locator('[data-opcion]').first()
        await expect(opcion).toBeVisible()
        expect(OPCION_LARGA.length).toBe(120)
        // La opción se lee entera en el DOM, en dos renglones a lo sumo, y sin el «…» del recorte.
        const texto = opcion.locator('span[title]').first()
        await datoEntero(page, 'cómo respondieron: opción', texto, OPCION_LARGA, 2)
        await expect(texto).not.toContainText('…')
        await expect(opcion).toContainText(T.deCuantos(1, 3))
        // La consigna larga: completa en el DOM y a dos renglones.
        await datoEntero(page, 'las que más erraron: consigna', item.locator('p[title]').first(), PREGUNTA.texto, 2)
        await sinDesborde(page, 'cómo respondieron')
        await page.screenshot({ path: `${DIR}/como-respondieron-${ancho}-${modo(esquema)}.png`, fullPage: true })
      } finally {
        await ctx.close().catch(() => {})
      }
    })
  }
}

for (const ancho of [390, 1280]) {
  for (const esquema of ['light', 'dark'] as const) {
    test(`5 · menú de usuario con nombre y correo largos (${ancho} px, ${modo(esquema)})`, async ({ browser }) => {
      test.setTimeout(120_000)
      const ctx = await contexto(browser, ancho, esquema)
      try {
        const page = await ctx.newPage()
        vigilarIA(page)
        await entrarConId(page, DOCENTE_ID)
        await page.goto('/teacher/institucion/cursos')
        if (esquema === 'dark') await expect(page.locator('html')).toHaveAttribute('data-theme', 'oscuro') // CU5: el oscuro es de verdad
        await page.getByRole('button', { name: /Abrir el menú de tu cuenta/ }).click()
        const menu = page.getByRole('menu')
        await expect(menu).toBeVisible()
        await datoEntero(page, 'menú: nombre', menu.getByText(NOMBRE_DOCENTE, { exact: true }).first(), NOMBRE_DOCENTE)
        await datoEntero(page, 'menú: correo', menu.getByText(`${DOCENTE_ID}@staging.invalid`, { exact: true }).first(), `${DOCENTE_ID}@staging.invalid`)
        await sinDesborde(page, 'menú de usuario')
        await page.screenshot({ path: `${DIR}/menu-${ancho}-${modo(esquema)}.png` })
      } finally {
        await ctx.close().catch(() => {})
      }
    })
  }
}

/** axe, sin serious ni critical (en el esquema de color del contexto). */
async function sinGravesDeAxe(page: Page, pantalla: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  expect(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), `${pantalla}: axe`).toEqual([])
}

for (const ancho of [390, 1280]) {
  for (const esquema of ['light', 'dark'] as const) {
    test(`6 · «Mis alumnos» con un alumno de nombre y contexto largos (${ancho} px, ${modo(esquema)})`, async ({ browser }) => {
      test.setTimeout(120_000)
      const ctx = await contexto(browser, ancho, esquema)
      try {
        const page = await ctx.newPage()
        vigilarIA(page)
        await entrarConId(page, DOCENTE_ID)
        await page.goto('/teacher?seccion=alumnos&vista=alumnos')
        if (esquema === 'dark') await expect(page.locator('html')).toHaveAttribute('data-theme', 'oscuro') // CU5: el oscuro es de verdad
        const nombre = page.getByText(NOMBRE_ALUMNO_CT2, { exact: true }).first()
        await expect(nombre).toBeVisible({ timeout: 60_000 })
        await datoEntero(page, 'mis alumnos: nombre', nombre, NOMBRE_ALUMNO_CT2)
        await datoEntero(page, 'mis alumnos: contexto', page.getByText(CONTEXTO_CT2, { exact: true }).first(), CONTEXTO_CT2)
        await sinDesborde(page, 'mis alumnos')
        await sinGravesDeAxe(page, 'mis alumnos')
        await page.screenshot({ path: `${DIR}/ct2-mis-alumnos-${ancho}-${modo(esquema)}.png`, fullPage: true })
      } finally {
        await ctx.close().catch(() => {})
      }
    })
  }
}

for (const ancho of [390, 1280]) {
  for (const esquema of ['light', 'dark'] as const) {
    test(`7 · paso de la materia con una materia del plan de 90 caracteres (${ancho} px, ${modo(esquema)})`, async ({ browser }) => {
      test.setTimeout(120_000)
      expect(MATERIA_PLAN_CT2.length).toBe(90)
      const ctx = await contexto(browser, ancho, esquema)
      try {
        const page = await ctx.newPage()
        vigilarIA(page)
        // Las materias del plan oficial se simulan: no se toca la base ni hay IA.
        await page.route('**/api/curriculum/grades**', (ruta) => ruta.fulfill({ json: { grades: ['1er Año'] } }))
        await page.route('**/api/curriculum/subjects**', (ruta) => ruta.fulfill({ json: { subjects: [MATERIA_PLAN_CT2, 'Matemática'] } }))
        await entrarConId(page, DOCENTE_ID)
        await page.goto('/teacher?seccion=materias&crear=materia')
        if (esquema === 'dark') await expect(page.locator('html')).toHaveAttribute('data-theme', 'oscuro') // CU5: el oscuro es de verdad
        const wizard = page.getByRole('dialog', { name: WIZARD_TEMARIO.tituloCrear })
        const botonCrear = page.getByRole('button', { name: /Crear materia/ }).first()
        // `crear=materia` abre primero «¿Cómo querés armar tu temario?» (otro diálogo, con otro nombre): se elige el plan oficial.
        // Si ya está el armado, se sigue; si no hay ninguno de los dos, se abre con el botón.
        const camino = page.getByRole('button', { name: /Usar el plan oficial/ })
        await wizard.or(camino).or(botonCrear).first().waitFor({ state: 'visible', timeout: 60_000 })
        if (!(await wizard.isVisible()) && !(await camino.isVisible())) await botonCrear.click()
        await wizard.or(camino).first().waitFor({ state: 'visible', timeout: 30_000 })
        if (await camino.isVisible()) await camino.click()
        await expect(wizard).toBeVisible({ timeout: 30_000 })
        await wizard.getByRole('button', { name: /Nivel Secundario/ }).click()
        const botonAnio = wizard.getByRole('button', { name: /^(1er|2do|3er|4to) Año$/ }).first()
        if (await aparece(botonAnio, 15_000)) await botonAnio.click()
        await wizard.getByRole('button', { name: WIZARD_TEMARIO.continuar }).click()
        const nombre = wizard.locator('span[title]', { hasText: MATERIA_PLAN_CT2 }).first()
        await expect(nombre).toBeVisible({ timeout: 30_000 })
        // CU5 (P2-1): el nombre se lee ENTERO, sin recorte (revierte el line-clamp-2 de C154), y no sale de la pantalla.
        await datoEntero(page, 'paso de la materia: nombre del plan', nombre, MATERIA_PLAN_CT2)
        expect(await nombre.evaluate((el) => el.scrollHeight <= el.clientHeight), 'paso de la materia: el nombre se ve entero, sin recorte').toBe(true)
        await sinDesborde(page, 'paso de la materia')
        await sinGravesDeAxe(page, 'paso de la materia')
        await page.screenshot({ path: `${DIR}/ct2-paso-materia-${ancho}-${modo(esquema)}.png` })
        // Se cierra SIN crear la materia.
        await page.keyboard.press('Escape')
        await expect(wizard).toBeHidden()
      } finally {
        await ctx.close().catch(() => {})
      }
    })
  }
}

for (const ancho of [390, 1280]) {
  for (const esquema of ['light', 'dark'] as const) {
    test(`8 · Banco con una pregunta reportada de consigna, materia, unidad y tema largos (${ancho} px, ${modo(esquema)})`, async ({ browser }) => {
      test.setTimeout(120_000)
      const ctx = await contexto(browser, ancho, esquema)
      try {
        const page = await ctx.newPage()
        vigilarIA(page)
        await entrarConId(page, DOCENTE_ID)
        await page.goto('/teacher/banco')
        if (esquema === 'dark') await expect(page.locator('html')).toHaveAttribute('data-theme', 'oscuro') // CU5: el oscuro es de verdad
        const tarjeta = page.locator('li[data-pregunta-del-banco]', { hasText: `ct2 ${SUFIJO}` })
        await expect(tarjeta).toBeVisible({ timeout: 60_000 })
        await datoEntero(page, 'banco: consigna', tarjeta.locator('p').first(), CONSIGNA_CT2)
        const linea = tarjeta.locator('p', { hasText: MATERIA_CT2 }).first()
        await datoEntero(page, 'banco: materia, unidad y tema', linea, MATERIA_CT2)
        await expect(linea).toContainText(UNIDAD_CT2)
        await expect(linea).toContainText(TEMA_CT2)
        const reportada = tarjeta.locator('[data-reportada]')
        await expect(reportada).toHaveCount(1)
        await datoEntero(page, 'banco: aviso de reportada', reportada, 'Un alumno la reportó el')
        await sinDesborde(page, 'banco')
        await sinGravesDeAxe(page, 'banco')
        await page.screenshot({ path: `${DIR}/ct2-banco-${ancho}-${modo(esquema)}.png`, fullPage: true })
      } finally {
        await ctx.close().catch(() => {})
      }
    })
  }
}

test('9 · ninguna ruta de IA recibió pedidos', () => {
  expect(aIA).toEqual([])
})
