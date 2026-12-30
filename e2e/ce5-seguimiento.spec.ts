import { expect, test } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'

/**
 * CE1 + CE5 · El seguimiento lleva a la acción (docs/tandas/tanda-ce-2026-12-20.md). Sin IA.
 *
 * Una docente (`stg-ce5-docente-<sufijo>`, @staging.invalid) con un grupo y tres alumnos (Ana, Bruno, Carla), dos tareas:
 *   A · al grupo entero (Carla la entregó con una corta equivocada);
 *   B · solo a Bruno (la entregó, también con una corta equivocada).
 *
 *   CE1 · «Hoy»: Carla cuenta «1 de 1» (la B no le tocaba); Bruno «1 de 2»; Ana, ninguna línea de tareas entregadas.
 *   CE5 · «Ver quién entregó…» abre el grupo en Tareas con la tarea abierta; «Quién falta» con los nombres a la vista;
 *         el nombre de quien entregó lleva a sus respuestas (la revisión filtrada); en la ficha, la fila es un enlace.
 *   De «Hoy» a la respuesta equivocada: 3 clics (con dos tareas entregadas, «Ver quién» abre el grupo sin abrir ninguna).
 *
 * Todo se siembra y se borra por SQL; el docente cae en cascada con sus materias.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/ce5-seguimiento.spec.ts --workers=1
 */
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-ce5-docente-${SUFIJO}`
const ALUMNOS = [
  { id: `stg-ce5-ana-${SUFIJO}`, nombre: `Ana E2E CE5 ${SUFIJO}` },
  { id: `stg-ce5-bruno-${SUFIJO}`, nombre: `Bruno E2E CE5 ${SUFIJO}` },
  { id: `stg-ce5-carla-${SUFIJO}`, nombre: `Carla E2E CE5 ${SUFIJO}` },
] as const
const [ANA, BRUNO, CARLA] = ALUMNOS
const MATERIA = `E2E CE5 Historia ${SUFIJO}`
const TITULO_A = `Tarea A del grupo ${SUFIJO}`
// Con un tema cargado el paso 1 de «Tus primeros pasos» queda hecho; con alumno, tarea mandada e intentos, los cinco: sin el arranque en «lista» (que oculta «entregaron» en «Hoy»).
const UNIDADES = [{ name: 'Unidad 1', topics: [{ id: 't', name: 'Revolución de Mayo' }] }]
const TITULO_B = `Tarea B solo de Bruno ${SUFIJO}`

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let grupoId = 0
let asignacionA = 0

async function tarea(sql: Awaited<typeof sqlPromesa>, programaId: number, titulo: string, consigna: string) {
  const preguntas = [{ id: 'ce5-q1', type: 'short_answer', topic: 't', topicName: 'Revolución de Mayo', question: consigna, acceptedAnswers: ['1810'], explanation: 'Fue en 1810.' }]
  const [quiz] = (await sql`
    INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${programaId}, ${titulo}, ${MATERIA}, 'teorico', 'saved', ${JSON.stringify([{ id: 't', name: 'Revolución de Mayo' }])}, 1, ${JSON.stringify(preguntas)}, NOW(), NOW())
    RETURNING id
  `) as { id: number }[]
  return Number(quiz.id)
}

async function entrega(sql: Awaited<typeof sqlPromesa>, alumnoId: string, asignacionId: number, consigna: string, respuesta: string, haceHoras: number) {
  const [intento] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
    VALUES (${alumnoId}, ${MATERIA}, 'teorico', ARRAY['Revolución de Mayo'], 1, 0, 1, 0, false, NOW() - make_interval(hours => ${haceHoras}), ${grupoId}, ${asignacionId})
    RETURNING id
  `) as { id: number }[]
  const payload = { selectedText: respuesta, acceptedAnswers: ['1810'], correccionIa: { isCorrect: false, feedback: 'La Revolución de Mayo fue en 1810.' } }
  await sql`
    INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name, created_at)
    VALUES (${intento.id}, 0, 'ce5-q1', ${consigna}, 'short_answer', ${[]}, NULL, NULL, ${JSON.stringify(payload)}::jsonb, false, 'Fue en 1810.', 'Revolución de Mayo', NOW() - make_interval(hours => ${haceHoras}))
  `
}

test.beforeAll(async () => {
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba CE5', 'DOCENTE', true, 'particular', NOW(), NOW())
  `
  const [programa] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units) VALUES (${DOCENTE_ID}, ${MATERIA}, '{}'::jsonb, ${JSON.stringify(UNIDADES)}::jsonb) RETURNING id
  `) as { id: number }[]
  const [grupo] = (await sql`
    INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
    VALUES (${DOCENTE_ID}, ${programa.id}, ${`E2E CE5 ${SUFIJO}`}, ${`CE${Math.random().toString(36).slice(2, 6).toUpperCase()}`}, 'open') RETURNING id
  `) as { id: number }[]
  grupoId = Number(grupo.id)
  for (const a of ALUMNOS) {
    await sql`
      INSERT INTO users (id, email, name, role, is_onboarded, is_guest, created_at, updated_at)
      VALUES (${a.id}, ${`${a.id}@staging.invalid`}, ${a.nombre}, 'ALUMNO', true, false, NOW(), NOW())
    `
    await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status) VALUES (${grupoId}, ${a.id}, ${a.nombre}, true, 'active')`
  }
  const quizA = await tarea(sql, Number(programa.id), TITULO_A, '¿En qué año fue la Revolución de Mayo? (A)')
  const quizB = await tarea(sql, Number(programa.id), TITULO_B, '¿En qué año fue la Revolución de Mayo? (B)')
  const [a] = (await sql`INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id) VALUES (${grupoId}, ${quizA}) RETURNING id`) as { id: number }[]
  const [b] = (await sql`INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id, solo_user_id) VALUES (${grupoId}, ${quizB}, ${BRUNO.id}) RETURNING id`) as { id: number }[]
  asignacionA = Number(a.id)
  // Bruno entregó B hace 3 h; Carla entregó A hace 1 h (la entrega más reciente de la semana).
  await entrega(sql, BRUNO.id, Number(b.id), '¿En qué año fue la Revolución de Mayo? (B)', 'En 1816 (Bruno)', 3)
  await entrega(sql, CARLA.id, asignacionA, '¿En qué año fue la Revolución de Mayo? (A)', 'En 1816 (Carla)', 1)
  // CE7a · Carla también erró 2 de opción múltiple en la A: una con las columnas de siempre (legado) y otra con el payload.
  const [intentoCarla] = (await sql`SELECT id FROM quiz_attempts WHERE user_id = ${CARLA.id} AND assignment_id = ${asignacionA} LIMIT 1`) as { id: number }[]
  await sql`
    INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name)
    VALUES (${intentoCarla.id}, 1, 'ce7a-q2', ${'¿Quién fue el primer presidente? (opción)'}, 'multiple_choice', ${JSON.stringify(['Moreno', 'Rivadavia', 'Belgrano'])}::jsonb, 0, 1, NULL, false, 'Fue Rivadavia.', 'Revolución de Mayo')
  `
  await sql`
    INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name)
    VALUES (${intentoCarla.id}, 2, 'ce7a-q3', ${'La Revolución fue en 1816 (verdadero o falso)'}, 'true_false', ${[]}, NULL, NULL, ${JSON.stringify({ selectedAnswer: true, correctAnswer: false })}::jsonb, false, 'Fue en 1810.', 'Revolución de Mayo')
  `
  // CH3 · Una de verdadero o falso sin payload: falta el dato, no «No respondió» ni «Falso».
  await sql`
    INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name)
    VALUES (${intentoCarla.id}, 3, 'ch3-q4', ${'El Cabildo fue en 1810 (sin dato)'}, 'true_false', ${[]}, NULL, NULL, NULL::jsonb, false, 'Fue en 1810.', 'Revolución de Mayo')
  `
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  // quiz_answers cae en cascada de quiz_attempts (FK ON DELETE CASCADE, 001) y los intentos, de users: se borran los intentos primero, explícito.
  await sql`DELETE FROM quiz_attempts WHERE user_id = ANY(${ALUMNOS.map((x) => x.id)})`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${DOCENTE_ID}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ANY(${[DOCENTE_ID, ...ALUMNOS.map((x) => x.id)]})`.catch(() => {})
})

test('CE1 · «Hoy» cuenta solo lo que le tocaba a cada alumno', async ({ page }) => {
  test.setTimeout(120_000)
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (boton) => boton.click())
  await page.goto('/')
  await entrarConId(page, DOCENTE_ID)
  await page.goto('/teacher')
  const fila = (nombre: string) => page.getByRole('listitem').filter({ hasText: nombre }).filter({ hasText: /Tareas de esta semana|Práctica|No practicó/ }).first()
  await expect(page.getByText(/Tareas de esta semana: 1 de 1 entregada/).first()).toBeVisible({ timeout: 60_000 })
  // Carla: la B era solo de Bruno, así que su denominador es 1.
  await expect(fila(CARLA.nombre)).toContainText('1 de 1 entregada')
  await expect(fila(CARLA.nombre)).not.toContainText('de 2')
  // Bruno: la del grupo y la suya.
  await expect(fila(BRUNO.nombre)).toContainText('1 de 2 entregadas')
  // Ana no entregó nada: sin línea de tareas entregadas.
  await expect(fila(ANA.nombre)).not.toContainText('entregada')
})

test('CE5 · de «Hoy» a la respuesta equivocada en 3 clics, y «Quién falta» con nombres', async ({ page }) => {
  test.setTimeout(120_000)
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (boton) => boton.click())
  await page.goto('/')
  await entrarConId(page, DOCENTE_ID)
  await page.goto('/teacher')

  // Clic 1: «Ver quién» (de quienes entregaron). Se entregaron dos tareas distintas (A y B), así que abre el grupo en Tareas SIN abrir ninguna.
  await page.getByRole('link', { name: 'Ver quién entregó la tarea esta semana' }).click()
  await page.waitForURL(new RegExp(`/teacher/grupos/${grupoId}\\?`), { timeout: 60_000 })
  expect(new URL(page.url()).searchParams.get('pestaña')).toBe('tareas')
  expect(new URL(page.url()).searchParams.get('tarea'), 'EQB9.5c: abre la tarea que nombra la frase (la que más falta)').not.toBeNull()

  // «Quién falta» muestra los nombres sin desplegar (de la tarea A faltan Ana y Bruno).
  const falta = page.locator(`[data-quien-falta-de="${asignacionA}"] [data-quien-falta-nombres]`)
  await expect(falta).toBeVisible({ timeout: 60_000 })
  await expect(falta).toContainText(ANA.nombre)
  await expect(falta).toContainText(BRUNO.nombre)
  await expect(falta).not.toContainText(CARLA.nombre)

  // EQB9.5c: el clic 1 ya abrió la tarea A (la que nombra la frase) con su planilla «Quién hizo» a la vista: no hace falta otro clic.
  await expect(page.getByRole('heading', { name: `Quién hizo «${TITULO_A}»` })).toBeVisible({ timeout: 60_000 })

  // CI4 · El menú «…» de la fila, con teclado: Enter abre, las flechas recorren, Esc cierra y el foco vuelve al botón.
  const masAcciones = page.getByRole('button', { name: `Más acciones para ${CARLA.nombre}` });
  await masAcciones.focus();
  await page.keyboard.press('Enter');
  const items = page.getByRole('menuitem');
  await expect(items).toHaveText(['Ver sus respuestas', 'Ver su ficha', 'Armarle una tarea']);
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Ver su ficha' })).toBeFocused();
  await expect(page.getByRole('menuitem', { name: 'Ver su ficha' })).toHaveAttribute('href', `/teacher/alumnos/${CARLA.id}`);
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Armarle una tarea' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(items).toHaveCount(0);
  await expect(masAcciones).toBeFocused();

  // Clic 3: el nombre de quien entregó abre sus respuestas, filtradas por ese alumno y esa tarea.
  const enlace = page.getByRole('link', { name: `Ver las respuestas de ${CARLA.nombre}` })
  await expect(enlace).toHaveAttribute('href', `/teacher/correcciones?alumno=${CARLA.id}&tarea=${asignacionA}`)
  await enlace.click()
  await page.waitForURL(/\/teacher\/correcciones\?/, { timeout: 60_000 })
  const tarjeta = page.locator('[data-corta]')
  await expect(tarjeta).toHaveCount(1, { timeout: 60_000 })
  await expect(tarjeta.first()).toContainText('En 1816 (Carla)')
  await expect(page.locator('body')).not.toContainText('En 1816 (Bruno)')
  await expect(page.locator('[data-filtro-de-revision]')).toContainText(CARLA.nombre)

  // CE7a · Debajo, «Lo que erró en esta tarea»: las 3 cerradas, con lo que marcó y la correcta (y ninguna del otro alumno).
  const erradas = page.locator('[data-preguntas-erradas]')
  await expect(erradas).toContainText('Lo que erró en esta tarea')
  await expect(erradas.locator('[data-pregunta-errada]')).toHaveCount(3)
  const opcion = erradas.locator('[data-pregunta-errada]', { hasText: '(opción)' })
  await expect(opcion.locator('[data-marco]')).toHaveText('A) Moreno')
  await expect(opcion.locator('[data-correcta]')).toHaveText('B) Rivadavia')
  const vf = erradas.locator('[data-pregunta-errada]', { hasText: 'verdadero o falso' })
  await expect(vf.locator('[data-marco]')).toHaveText('Verdadero')
  await expect(vf.locator('[data-correcta]')).toHaveText('Falso')
  // CH3 · La fila sin payload no dice «No respondió» ni inventa «Falso».
  const sinDato = erradas.locator('[data-pregunta-errada]', { hasText: '(sin dato)' })
  await expect(sinDato.locator('[data-marco]')).toHaveText('No quedó guardado lo que marcó')
  await expect(sinDato.locator('[data-correcta]')).toHaveText('No disponible')
  await expect(sinDato).toContainText('No es algo que hizo el alumno')
  // CH8b · En el orden del cuestionario, y el enlace del filtro baja a la sección.
  await expect(erradas.locator('[data-pregunta-errada]')).toHaveText([/\(opción\)/, /verdadero o falso/, /\(sin dato\)/])
  await expect(page.getByRole('link', { name: 'Ir a lo que erró (3)', exact: true })).toHaveAttribute('href', '#lo-que-erro')

  // «Ver las de todos» quita el filtro.
  await page.getByRole('link', { name: 'Ver las de todos' }).click()
  await expect(page.locator('[data-corta]')).toHaveCount(2, { timeout: 60_000 })
  await expect(page.locator('[data-preguntas-erradas]')).toHaveCount(0)
})

test('CE5 · en la ficha, la fila de «Lo que hizo» es un enlace con destino correcto', async ({ page }) => {
  test.setTimeout(120_000)
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (boton) => boton.click())
  await page.goto('/')
  await entrarConId(page, DOCENTE_ID)
  await page.goto(`/teacher/alumnos/${encodeURIComponent(CARLA.id)}`)
  const enlace = page.locator('a[data-ver-respuestas]').first()
  await expect(enlace).toBeVisible({ timeout: 60_000 })
  await expect(enlace).toHaveAttribute('href', `/teacher/correcciones?alumno=${CARLA.id}&tarea=${asignacionA}`)
  await enlace.click()
  await page.waitForURL(/\/teacher\/correcciones\?/, { timeout: 60_000 })
  await expect(page.locator('[data-corta]')).toHaveCount(1, { timeout: 60_000 })
})
