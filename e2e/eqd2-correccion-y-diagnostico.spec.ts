/**
 * EQD2 en pantalla, a 390 y 1280:
 *   EQD2.1 · La campanita avisa «Tenés una corrección de tu docente» (corta revisada y larga confirmada), sin nota, y abre ese intento.
 *   EQD1.4 · Sin la columna de la 084 el diagnóstico anda como siempre (rendir, Mi progreso sin nota, la docente lo ve, corregir la copia).
 *   EQD2.2 · «En vivo»: 3 minutos sin latido sigue «Rindiendo»; 6, «Dejó de responder».
 * Sin IA: las cortas y largas pendientes se siembran por SQL, nunca por entrega. No crea ni corre la migración 084.
 *
 *   E2E_BASE=http://localhost:3400 npx playwright test e2e/eqd2-correccion-y-diagnostico.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { AVISOS, DIAGNOSTICO } from '../lib/textos'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

const AVISO = 'Tenés una corrección de tu docente'

let sql: Sql
let suf = ''
let docentes: string[] = []
let alumnos: string[] = []
let contextos: BrowserContext[] = []
let idsAlEmpezar = 0

test.beforeAll(async () => {
  const s = await sqlDeStaging()
  const [r] = (await s`SELECT COALESCE(MAX(id), 0)::int AS n FROM ai_usage_log`) as { n: number }[]
  idsAlEmpezar = r.n
})

test.beforeEach(async () => {
  test.setTimeout(420_000)
  sql = await sqlDeStaging()
  suf = Date.now().toString(36)
  docentes = []
  alumnos = []
  contextos = []
})

test.afterEach(async () => {
  for (const c of contextos) await c.close().catch(() => {})
  for (const id of alumnos) {
    await sql`DELETE FROM student_misconceptions WHERE user_id = ${id}`
    await sql`DELETE FROM quiz_attempts WHERE user_id = ${id}`
    await sql`DELETE FROM teacher_programs WHERE user_id = ${id}`
  }
  for (const id of docentes) await borrarTodo(sql, id, alumnos)
  for (const id of alumnos) await sql`DELETE FROM users WHERE id = ${id}`
})

test.afterAll(async () => {
  const s = await sqlDeStaging()
  const filas = await s`SELECT * FROM ai_usage_log WHERE id > ${idsAlEmpezar} ORDER BY id`
  console.log(`[eqd2] ai_usage_log nuevas: ${JSON.stringify(filas)}`)
})

async function contextoNuevo(browser: Browser, ancho: number) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: ancho < 800 ? 844 : 800 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(c)
  await sinPrimeraVez(c)
  await c.route('**/api/explain-error', (ruta) => ruta.abort())
  return c
}

async function pedir<T>(page: Page, ruta: string, data: object): Promise<T> {
  const r = await page.request.post(ruta, { data, timeout: 90_000 })
  expect(r.ok(), `${ruta}: ${r.status()} ${await r.text()}`).toBe(true)
  return (await r.json()) as T
}

async function ir(page: Page, ruta: string) {
  await page.goto(ruta, { timeout: 90_000 })
  await esperarHidratacion(page)
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
}
const archivo = (nombre: string) => `${carpetaDeCapturas('eqd')}/${nombre}.png`
const plano = (s: string) => s.replace(/\s+/g, ' ').trim()
const sinDesborde = async (page: Page, donde: string) => expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `desborde: ${donde}`).toBeLessThanOrEqual(0)

const temas = [{ id: 't1', name: 'Sumas' }]
const opcion = (n: number) => ({ id: `eqd2-q${n}-${suf}`, topic: 't1', topicName: 'Sumas', type: 'multiple_choice', question: `eqd2 ¿Cuánto es ${n} + ${n}?`, options: [`${n * 2}`, `${n * 2 + 1}`, `${n * 2 + 2}`, `${n * 2 + 3}`], correctAnswer: 0, explanation: 'Se suman.' })
const corta = () => ({ id: `eqd2-corta-${suf}`, topic: 't1', topicName: 'Sumas', type: 'short_answer', question: 'eqd2 ¿Cómo se llama la propiedad del orden?', acceptedAnswers: ['conmutativa'], explanation: 'Se suman.' })
const larga = () => ({ id: `eqd2-larga-${suf}`, topic: 't1', topicName: 'Sumas', type: 'essay', question: 'eqd2 Explicá con tus palabras por qué el orden no cambia una suma.', rubrica: [{ criterio: 'Lo explica con un ejemplo' }], explanation: 'El orden no cambia el total.' })

async function escenario(browser: Browser, ancho: number) {
  const docenteId = `eqd2-doc-${ancho}-${suf}`
  await crearDocente(sql, { id: docenteId, nombre: 'eqd2 Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(docenteId)
  const page = await (await contextoNuevo(browser, ancho)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => { await b.click() })
  await entrarConId(page, docenteId)
  const materia = `eqd2 Mate ${suf}`
  const { program } = await pedir<{ program: { id: number } }>(page, '/api/teacher/programs', {
    subjectName: materia,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: program.id, name: `eqd2 Curso ${suf}` })
  return { docente: page, docenteId, materia, programaId: program.id, grupoId: classroom.id, codigo: classroom.join_code }
}
type Escenario = Awaited<ReturnType<typeof escenario>>

async function tarea(e: Escenario, titulo: string, preguntas: { id: string }[]) {
  const { quiz } = await pedir<{ quiz: { id: number } }>(e.docente, '/api/teacher/quizzes', {
    teacherProgramId: e.programaId, title: titulo, subjectName: e.materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: preguntas.length, questions: preguntas,
  })
  await pedir(e.docente, `/api/teacher/classrooms/${e.grupoId}/assignments`, { teacherQuizId: quiz.id, maxAttempts: 2 })
  const [fila] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${e.grupoId} AND teacher_quiz_id = ${quiz.id}`) as { id: number }[]
  const [q] = (await sql`SELECT questions FROM teacher_quizzes WHERE id = ${quiz.id}`) as { questions: { id: string }[] }[]
  return { quizId: quiz.id, asignacionId: fila.id, titulo, preguntas: q.questions }
}
type Tarea = Awaited<ReturnType<typeof tarea>>

async function comoDiagnostico(e: Escenario, t: Tarea) {
  const [d] = (await sql`INSERT INTO diagnosticos (teacher_id, classroom_id, teacher_program_id, modo) VALUES (${e.docenteId}, ${e.grupoId}, ${e.programaId}, 'integral') RETURNING id`) as { id: number }[]
  await sql`UPDATE teacher_quizzes SET tipo = 'diagnostico', diagnostico_id = ${d.id} WHERE id = ${t.quizId}`
  return d.id
}

async function unir(e: Escenario, contexto: BrowserContext, nombre: string) {
  const r = await contexto.request.post('/api/classrooms/join', { data: { code: e.codigo, displayName: nombre }, timeout: 90_000 })
  expect(r.ok(), `unir: ${r.status()} ${await r.text()}`).toBe(true)
}

async function conCuenta(browser: Browser, e: Escenario, apodo: string, ancho: number) {
  const id = `eqd2-al-${apodo.toLowerCase()}-${ancho}-${suf}`
  const nombre = `eqd2 ${apodo} ${suf}`
  const contexto = await contextoNuevo(browser, ancho)
  const page = await contexto.newPage()
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, nivel, grado, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, 'ALUMNO', true, 'Secundario', '1er Año', NOW(), NOW())`
  alumnos.push(id)
  await entrarConId(page, id)
  await unir(e, contexto, nombre)
  return { id, nombre, contexto, page }
}

async function invitado(browser: Browser, e: Escenario, ancho: number, apodo = 'Invitado') {
  const nombre = `eqd2 ${apodo} ${suf}`
  const contexto = await contextoNuevo(browser, ancho)
  await unir(e, contexto, nombre)
  const { id } = (await (await contexto.request.get('/api/student/viewer', { timeout: 90_000 })).json()) as { id: string }
  alumnos.push(id)
  return { id, nombre, contexto, page: await contexto.newPage() }
}

/** Un intento entregado, con la primera pregunta bien y la escrita todavía sin corregir. Escrito en la base: nunca pasa por la IA. */
async function intentoPendiente(e: Escenario, userId: string, t: Tarea, tipo: 'short_answer' | 'essay') {
  const [fila] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id, ungraded_answers)
    VALUES (${userId}, ${e.materia}, 'practico', ARRAY['Sumas'], 2, 1, 0, 10, true, NOW() - INTERVAL '1 hour', ${e.grupoId}, ${t.asignacionId}, 1)
    RETURNING id
  `) as { id: number }[]
  await sql`
    INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name, created_at)
    VALUES (${fila.id}, 0, ${t.preguntas[0].id}, 'eqd2 ¿Cuánto es 1 + 1?', 'multiple_choice', ${JSON.stringify(['2', '3', '4', '5'])}::jsonb, 0, 0, ${JSON.stringify({ selectedIndex: 0 })}::jsonb, true, 'Se suman.', 'Sumas', NOW() - INTERVAL '1 hour')
  `
  const payload = tipo === 'essay' ? { selectedText: 'Porque dos más tres da lo mismo que tres más dos.', rubrica: larga().rubrica } : { selectedText: 'la del orden', acceptedAnswers: ['conmutativa'] }
  const [r] = (await sql`
    INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name, created_at)
    VALUES (${fila.id}, 1, ${t.preguntas[1].id}, ${tipo === 'essay' ? larga().question : corta().question}, ${tipo}, ${JSON.stringify([])}::jsonb, NULL, NULL, ${JSON.stringify(payload)}::jsonb, NULL, 'Se suman.', 'Sumas', NOW() - INTERVAL '1 hour')
    RETURNING id
  `) as { id: number }[]
  return { intentoId: fila.id, respuestaId: r.id }
}

async function abrirCampanita(page: Page) {
  await ir(page, '/aulas')
  await page.getByRole('button', { name: /^Avisos/ }).first().click()
  const panel = page.getByRole('dialog', { name: AVISOS.titulo })
  await expect(panel).toBeVisible({ timeout: 30_000 })
  // Las filas entran con una animación: medir o capturar antes de que termine da colores a medio aparecer.
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))))
  return panel
}
const correcciones = (panel: ReturnType<Page['getByRole']>) => panel.locator('[data-aviso="tareaCorregida"]')

/** Mis tareas y la base: la tarea corregida figura una vez; lo único que queda al lado es la versión anterior, con su marca. */
async function enMisTareas(e: Escenario, titulo: string, esperadas: number[]) {
  const filas = (await sql`SELECT id, title, to_jsonb(q) ->> 'tipo' AS tipo FROM teacher_quizzes q WHERE user_id = ${e.docenteId} ORDER BY id`) as { id: number; title: string; tipo: string }[]
  console.log(`[eqd2 mis tareas] base: ${JSON.stringify(filas)}`)
  expect(filas.map((f) => f.id), 'no hay ninguna copia suelta en la base').toEqual(esperadas)
  await ir(e.docente, '/teacher?seccion=tareas')
  await expect(contenido(e.docente).getByText(titulo, { exact: true }).first()).toBeVisible({ timeout: 90_000 })
  const titulos = (await contenido(e.docente).getByText(new RegExp(titulo)).allInnerTexts()).map(plano)
  console.log(`[eqd2 mis tareas] en pantalla: ${JSON.stringify(titulos)}`)
  expect.soft(titulos.filter((x) => x === titulo), 'una sola sin marca').toHaveLength(1)
  expect.soft(titulos.filter((x) => x !== titulo && !x.includes('(versión anterior)')), 'ninguna otra con ese nombre').toEqual([])
}

for (const ancho of [390, 1280]) {
  test(`EQD2.6 · a ${ancho}: corregir una tarea común ya rendida deja una sola mandada, con lo rendido a la vista`, async ({ browser }) => {
    const e = await escenario(browser, ancho)
    const t = await tarea(e, `eqd2 Común ${suf}`, [opcion(1), corta()])
    const ana = await conCuenta(browser, e, 'Ana', ancho)
    await intentoPendiente(e, ana.id, t, 'short_answer')
    const corregidas = [{ ...t.preguntas[0], question: 'eqd2 ¿Cuánto es 1 + 1? (corregida)' }, t.preguntas[1]]
    const sinDecidir = await e.docente.request.patch(`/api/teacher/quizzes/${t.quizId}`, { data: { questions: corregidas }, timeout: 90_000 })
    expect.soft(sinDecidir.status(), 'sin elegir, avisa que ya se rindió').toBe(409)
    const r = await e.docente.request.patch(`/api/teacher/quizzes/${t.quizId}`, { data: { questions: corregidas, strategy: 'copy' }, timeout: 90_000 })
    expect(r.ok(), `copia: ${r.status()} ${await r.text()}`).toBe(true)
    const respuesta = (await r.json()) as { quiz: { id: number; tipo?: string }; reasignadas: number }
    const copiaId = Number(respuesta.quiz.id)
    console.log(`[eqd2 común] ${ancho}: ${JSON.stringify({ tipo: respuesta.quiz.tipo, reasignadas: respuesta.reasignadas })}`)
    expect(respuesta.reasignadas).toBe(1)
    const asignadas = await sql`SELECT id, teacher_quiz_id FROM classroom_assignments WHERE classroom_id = ${e.grupoId}`
    expect(asignadas.map((x) => [Number(x.id), Number(x.teacher_quiz_id)])).toEqual([[t.asignacionId, copiaId]])
    const [copia] = await sql`SELECT to_jsonb(q) ->> 'tipo' AS tipo, questions FROM teacher_quizzes q WHERE id = ${copiaId}`
    expect(copia.tipo).toBe('tarea')
    expect(JSON.stringify(copia.questions)).toContain('(corregida)')
    await ir(e.docente, `/teacher/grupos/${e.grupoId}?pestana=tareas`)
    const tarjeta = contenido(e.docente).getByRole('listitem').filter({ hasText: t.titulo }).filter({ hasText: 'Intentos' })
    await expect(tarjeta, 'una sola tarea en el grupo').toHaveCount(1, { timeout: 60_000 })
    await tarjeta.getByRole('button', { name: /^Ver quién/ }).click()
    await expect(contenido(e.docente).locator('[data-planilla-abierta]'), 'la docente ve lo rendido').toContainText(ana.nombre, { timeout: 60_000 })
    await enMisTareas(e, t.titulo, [t.quizId, copiaId])
    await ir(ana.page, '/history')
    await expect.soft(contenido(ana.page).locator('[data-intento]'), 'la alumna conserva su intento').toHaveCount(1, { timeout: 60_000 })
  })

  test(`EQD2.5 · a ${ancho}: una tarea importada sin categoría se lee «Sin tema», nunca «Importadas»`, async ({ browser }) => {
    const e = await escenario(browser, ancho)
    const importada = (n: number) => ({ ...opcion(n), topic: 'Importadas', topicName: 'Importadas' })
    const t = await tarea(e, `eqd2 De Moodle ${suf}`, [importada(1), importada(2)])
    const ana = await conCuenta(browser, e, 'Ana', ancho)
    const inv = await invitado(browser, e, ancho)
    for (const a of [ana, inv]) {
      const quien = a === ana ? 'con cuenta' : 'invitado'
      const page = a.page
      const revisar = async (donde: string, zona = contenido(page)) => {
        await expect(zona.getByText('Buscando tus temas')).toHaveCount(0, { timeout: 60_000 })
        const texto = plano(await zona.innerText())
        const titulos = await zona.locator('[title]').evaluateAll((els) => els.map((x) => x.getAttribute('title') ?? ''))
        console.log(`[eqd2 5] ${ancho} ${quien} ${donde}: «Sin tema» ${(texto.match(/sin tema/gi) ?? []).length} · ${texto.replaceAll(suf, '').slice(0, 700)}`)
        expect.soft(`${texto} ${titulos.join(' ')}`, `${quien} ${donde}: sin «Importadas»`).not.toMatch(/importadas/i)
        return texto
      }
      await ir(page, '/aulas')
      await contenido(page).getByRole('listitem').filter({ hasText: t.titulo }).first().getByRole('button', { name: /^Empezar/ }).click()
      const capa = page.getByRole('dialog').first()
      await expect(capa.getByRole('radio').first()).toBeVisible({ timeout: 90_000 })
      expect.soft(await revisar('cuestionario', capa)).toMatch(/sin tema/i)
      const barra = capa.locator('[data-quiz-action-bar]')
      for (const i of [0, 1]) {
        await capa.getByRole('radio').nth(1).click()
        await barra.getByRole('button', { name: /^Verificar/ }).click()
        await barra.getByRole('button', { name: i === 0 ? /^Siguiente/ : /^Ver resultados/ }).click()
      }
      await expect.poll(async () => ((await sql`SELECT COUNT(*)::int AS n FROM quiz_attempts WHERE user_id = ${a.id}`) as { n: number }[])[0].n, { timeout: 90_000 }).toBe(1)
      await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
      // Las preguntas falladas están detrás de «Incorrectas».
      const todo = page.getByRole('dialog', { name: 'Cuestionario' })
      await todo.getByRole('button', { name: /Incorrectas/ }).click({ timeout: 60_000 })
      await expect(todo.getByText(/¿Cuánto es 1 \+ 1\?/).first()).toBeVisible({ timeout: 60_000 })
      expect.soft(await revisar('resultados', todo)).toMatch(/sin tema/i)
      await sinDesborde(page, `resultados ${ancho}`)
      if (ancho === 390 && a === ana) await page.screenshot({ path: archivo('d3-resultados-sin-tema-390') })
      const [intento] = (await sql`SELECT id FROM quiz_attempts WHERE user_id = ${a.id}`) as { id: number }[]
      await ir(page, `/history?intento=${intento.id}`)
      await expect(contenido(page).getByText(/¿Cuánto es 1 \+ 1\?/).first()).toBeVisible({ timeout: 60_000 })
      await revisar('Mi progreso, el intento')
      await ir(page, '/history')
      await revisar('Mi progreso')
      for (const pestana of [/^Por tema/, /^Errores para practicar/, /^Mis consejos/]) {
        const boton = contenido(page).getByRole('tab', { name: pestana })
        if (!(await boton.count())) continue
        await boton.click()
        const panel = contenido(page).getByRole('tabpanel')
        await expect(panel).toContainText(/\S{3,}/, { timeout: 60_000 })
        // Lo plegado también cuenta: se abre lo que haya.
        for (let i = 0; i < 6 && (await panel.getByRole('button', { expanded: false }).count()); i++) await panel.getByRole('button', { expanded: false }).first().click()
        await expect(panel.getByText('Buscando tus')).toHaveCount(0, { timeout: 60_000 })
        const texto = await revisar(`pestaña ${pestana}`, panel)
        // La materia de los errores se abre con «Ver»: adentro está el nombre del tema.
        const ver = panel.getByRole('button', { name: /^Ver/ })
        if (texto.includes('errores para practicar') && (await ver.count())) {
          await ver.first().click()
          const ventana = page.getByRole('dialog')
          await expect.soft(ventana.getByText('Sin tema').first(), `${quien}: el tema de los errores`).toBeVisible()
          await revisar(`pestaña ${pestana} abierta`, ventana)
          await page.keyboard.press('Escape')
          await expect(ventana).toHaveCount(0)
        }
      }
    }
  })

  test(`EQD2.5 · a ${ancho}: «Repasar hoy» le llega a la invitada con una materia del portal y no a la que solo tiene tareas`, async ({ browser }) => {
    // El portal va detrás de variables del servidor: sin ellas no hay nada que mirar.
    const portada = await (await contextoNuevo(browser, ancho)).request.get('/i/instituto-demo', { timeout: 90_000 })
    test.skip(portada.status() === 404, 'el portal de institución está apagado en este servidor')
    const e = await escenario(browser, ancho)
    const conPortal = await invitado(browser, e, ancho)
    const soloGrupo = await invitado(browser, e, ancho, 'Solo Grupo')
    // El instituto de prueba se lee y no se toca: la materia y los intentos son de la invitada y se borran con ella.
    const [programa] = (await sql`SELECT p.id, i.slug FROM programas_compartidos p JOIN instituciones i ON i.id = p.institucion_id WHERE i.slug = 'instituto-demo' AND i.portal_activo = TRUE AND p.estado = 'publicado' ORDER BY p.id LIMIT 1`) as { id: number; slug: string }[]
    const nombre = `eqd2 Portal ${suf}`
    const [m] = (await sql`
      INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal, programa_compartido_id, created_at, updated_at)
      VALUES (${conPortal.id}, ${nombre}, 'book-open', 'teal', ${JSON.stringify({ level: 'Superior' })}::jsonb, ${JSON.stringify([{ id: 'u1', name: 'Unidad 1', topics: temas }])}::jsonb, 'Superior', 'upload', 'active', TRUE, ${programa.id}, NOW(), NOW())
      RETURNING id
    `) as { id: number }[]
    for (const [userId, materiaId, materia] of [[conPortal.id, m.id, nombre], [soloGrupo.id, null, e.materia]] as const) {
      const [f] = (await sql`
        INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, materia_personal_id)
        VALUES (${userId}, ${materia}, 'practico', ARRAY['Sumas'], 2, 0, 2, 0, false, NOW() - INTERVAL '4 days', ${materiaId})
        RETURNING id
      `) as { id: number }[]
      for (const i of [0, 1]) {
        await sql`
          INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name, created_at)
          VALUES (${f.id}, ${i}, ${`eqd2-p${i}-${suf}`}, ${`eqd2 ¿Cuánto es ${i + 3} + ${i + 3}?`}, 'multiple_choice', ${JSON.stringify(['6', '8', '10', '12'])}::jsonb, 1, 0, ${JSON.stringify({ selectedIndex: 1 })}::jsonb, false, 'Se suman.', 'Sumas', NOW() - INTERVAL '4 days')
        `
      }
    }
    const repaso = async (page: Page) => (await abrirCampanita(page)).locator('[data-aviso="repasoDelDia"]')
    const suyo = await repaso(conPortal.page)
    await expect(suyo, 'con materia del portal').toHaveCount(1, { timeout: 30_000 })
    await expect.soft(suyo).toHaveAttribute('href', `/i/${programa.slug}`)
    console.log(`[eqd2 5 portal] ${ancho}: ${plano(await suyo.innerText())}`)
    await expect(await repaso(soloGrupo.page), 'quien solo tiene un grupo no ve «Repasar hoy»').toHaveCount(0)
    await (await repaso(conPortal.page)).click()
    await expect(conPortal.page).toHaveURL(new RegExp(`/i/${programa.slug}$`), { timeout: 60_000 })
    await expect.soft(conPortal.page.getByText(nombre).first(), 'la portada muestra su materia').toBeVisible({ timeout: 60_000 })
  })

  test(`EQD2.1 · a ${ancho}: la corrección de la docente llega a la campanita, sin nota, y abre ese intento`, async ({ browser }) => {
    const e = await escenario(browser, ancho)
    const tc = await tarea(e, `eqd2 Cortas ${suf}`, [opcion(1), corta()])
    const tl = await tarea(e, `eqd2 Largas ${suf}`, [opcion(1), larga()])
    const td = await tarea(e, `eqd2 Diagnóstico ${suf}`, [opcion(1), corta()])
    await comoDiagnostico(e, td)

    const ana = await conCuenta(browser, e, 'Ana', ancho)
    const inv = await invitado(browser, e, ancho)
    const otra = await conCuenta(browser, e, 'Otra', ancho)

    const casos = []
    for (const a of [ana, inv]) casos.push({ a, c: await intentoPendiente(e, a.id, tc, 'short_answer'), l: await intentoPendiente(e, a.id, tl, 'essay') })
    const diagAna = await intentoPendiente(e, ana.id, td, 'short_answer')

    // Antes de corregir no hay aviso de corrección.
    await expect(correcciones(await abrirCampanita(ana.page))).toHaveCount(0)

    // La docente corrige desde la pantalla. «Sugerir» (IA) no se toca nunca.
    const sugerencias: string[] = []
    e.docente.on('request', (r) => { if (r.url().includes('/sugerir')) sugerencias.push(r.url()) })
    await ir(e.docente, '/teacher/correcciones')
    for (const { a, c } of casos) {
      const tarjeta = contenido(e.docente).locator(`article[data-corta="${c.respuestaId}"]`)
      await tarjeta.getByRole('radio', { name: 'Bien', exact: true }).check({ timeout: 90_000 })
      const r = e.docente.waitForResponse((x) => x.url().endsWith('/api/teacher/correcciones/cortas') && x.request().method() === 'POST', { timeout: 90_000 })
      await tarjeta.getByRole('button', { name: `Guardar revisión de ${a.nombre}` }).click()
      expect((await r).status()).toBe(200)
    }
    for (const { a, l } of casos) {
      const tarjeta = contenido(e.docente).locator(`article[data-ensayo="${l.respuestaId}"]`)
      const cabeza = tarjeta.getByRole('button', { name: new RegExp(a.nombre) })
      await expect(cabeza).toBeVisible({ timeout: 60_000 })
      if ((await cabeza.getAttribute('aria-expanded')) !== 'true') await cabeza.click()
      await tarjeta.getByRole('radio', { name: 'Logrado', exact: true }).check()
      await tarjeta.getByRole('textbox', { name: /^Nota \(0 a 10\)/ }).fill('7,5')
      await tarjeta.getByRole('textbox', { name: /^Devolución para el alumno/ }).fill('eqd2 Muy buen ejemplo.')
      const r = e.docente.waitForResponse((x) => x.url().endsWith(`/correcciones/${l.respuestaId}/confirmar`), { timeout: 90_000 })
      await tarjeta.getByRole('button', { name: /^Confirmar y/ }).click()
      expect((await r).status()).toBe(200)
    }
    expect(sugerencias, 'no se pidió ninguna sugerencia a la IA').toEqual([])

    // El diagnóstico corregido no avisa.
    const rd = await e.docente.request.post('/api/teacher/correcciones/cortas', { data: { respuestaId: diagAna.respuestaId, valoracion: 'bien' }, timeout: 90_000 })
    console.log(`[eqd2 1] ${ancho}: corregir la corta de un diagnóstico -> ${rd.status()}`)
    expect(rd.status()).toBe(200)

    for (const { a, c, l } of casos) {
      const quien = a === ana ? 'con cuenta' : 'invitado'
      const panel = await abrirCampanita(a.page)
      await expect(correcciones(panel), `${quien}: dos correcciones (corta y larga), ninguna del diagnóstico`).toHaveCount(2, { timeout: 30_000 })
      const textos = (await correcciones(panel).allInnerTexts()).map(plano)
      console.log(`[eqd2 1] ${ancho} ${quien}: ${JSON.stringify(textos)}`)
      for (const t of textos) {
        expect.soft(t, `${quien}: el título`).toContain(AVISO)
        expect.soft(t.replaceAll(suf, ''), `${quien}: sin la nota`).not.toMatch(/\bnota\b|\/\s?10|\d[,.]\d|logrado|\bbien\b|\bmal\b|parcial/i)
        expect.soft(t, `${quien}: no nombra el diagnóstico`).not.toContain(td.titulo)
      }
      await sinDesborde(a.page, `campanita ${ancho}`)
      if (ancho === 390 && a === ana) await a.page.screenshot({ path: archivo('d2-campanita-390') })

      for (const [titulo, intento, texto] of [[tc.titulo, c.intentoId, 'Revisada por tu profe: Bien'], [tl.titulo, l.intentoId, 'eqd2 Muy buen ejemplo.']] as const) {
        const p = await abrirCampanita(a.page)
        await correcciones(p).filter({ hasText: titulo }).click()
        await expect(a.page, `${quien}: abre Mi progreso en ese intento`).toHaveURL(new RegExp(`/history\\?intento=${intento}$`), { timeout: 60_000 })
        const boton = contenido(a.page).locator(`[data-intento="${intento}"]`)
        await expect.soft(boton, `${quien}: ${titulo} queda abierto`).toHaveAttribute('aria-expanded', 'true', { timeout: 60_000 })
        await expect.soft(contenido(a.page), `${quien}: se ve lo corregido de ${titulo}`).toContainText(texto, { timeout: 30_000 })
        await sinDesborde(a.page, `intento ${titulo} ${ancho}`)
      }
    }

    await expect(correcciones(await abrirCampanita(otra.page)), 'otra alumna del grupo no ve nada').toHaveCount(0)
    await expect(correcciones(await abrirCampanita(ana.page))).toHaveCount(2)
    await sinViolacionesGraves(ana.page, `campanita ${ancho}`)
  })

  test(`EQD1.4 · a ${ancho}: sin la 084 el diagnóstico se rinde, no muestra nota y la copia sigue siendo diagnóstico`, async ({ browser }) => {
    const columna = await sql`SELECT 1 FROM information_schema.columns WHERE table_name = 'quiz_attempts' AND column_name = 'fue_diagnostico'`
    test.skip(columna.length > 0, 'staging ya tiene quiz_attempts.fue_diagnostico (migración 084 corrida): el camino sin la columna no se puede probar ahí')

    const e = await escenario(browser, ancho)
    const t = await tarea(e, `eqd2 Diagnóstico ${suf}`, [opcion(1), opcion(2)])
    const diagnosticoId = await comoDiagnostico(e, t)
    const ana = await conCuenta(browser, e, 'Ana', ancho)
    const inv = await invitado(browser, e, ancho)
    const otra = await conCuenta(browser, e, 'Otra', ancho)

    // Rendir y guardar, por la pantalla: una bien y una mal.
    for (const a of [ana, inv]) {
      const quien = a === ana ? 'con cuenta' : 'invitado'
      const page = a.page
      await ir(page, '/aulas')
      await contenido(page).getByRole('listitem').filter({ hasText: t.titulo }).first().getByRole('button', { name: /^(Empezar|Hacer|Rendir)/ }).click()
      const empezar = page.getByRole('button', { name: DIAGNOSTICO.alumno.empezar, exact: true })
      const radio = page.getByRole('radio')
      await expect(radio.first().or(empezar)).toBeVisible({ timeout: 90_000 })
      if (await empezar.isVisible()) await empezar.click()
      for (const [i, boton] of [DIAGNOSTICO.alumno.siguiente, DIAGNOSTICO.alumno.terminar].entries()) {
        await expect(page.getByText(`¿Cuánto es ${i + 1} + ${i + 1}?`)).toBeVisible({ timeout: 60_000 })
        await radio.nth(i).click()
        await page.getByRole('button', { name: boton, exact: true }).click()
      }
      await expect.poll(async () => ((await sql`SELECT COUNT(*)::int AS n FROM quiz_attempts WHERE user_id = ${a.id} AND assignment_id = ${t.asignacionId}`) as { n: number }[])[0].n, { message: `${quien}: guardado`, timeout: 90_000 }).toBe(1)
      await expect.soft(page.getByRole('heading', { level: 1 }).last(), `${quien}: pantalla de «diagnóstico terminado»`).toBeVisible()
      await expect.soft(page.getByText(/correctas|\/\s?10|aprobad/i), `${quien}: sin resultado al terminar`).toHaveCount(0)
    }

    const invitadoSinResultado = async () => {
      await ir(inv.page, '/history')
      await expect(contenido(inv.page).getByRole('heading', { name: 'Mi progreso' })).toBeVisible({ timeout: 60_000 })
      await expect(contenido(inv.page).getByText('Buscando tus temas')).toHaveCount(0, { timeout: 60_000 })
      const [i] = (await sql`SELECT id FROM quiz_attempts WHERE user_id = ${inv.id} AND assignment_id = ${t.asignacionId}`) as { id: number }[]
      for (const ruta of ['/history', `/history?intento=${i.id}`]) {
        await ir(inv.page, ruta)
        await expect(contenido(inv.page).getByText('Buscando tus temas')).toHaveCount(0, { timeout: 60_000 })
        const texto = plano(await contenido(inv.page).innerText()).replaceAll(suf, '')
        console.log(`[eqd2 2] ${ancho} invitado ${ruta}: ${texto}`)
        expect.soft(texto, `invitado ${ruta}: sin nota ni respuestas`).not.toMatch(/\/\s?10\b|\b\d{1,2},\d\b|aprobad|¿Cuánto es/i)
      }
    }
    const revisarMiProgreso = async (a: typeof ana, quien: string, momento: string) => {
      const historia = await (await a.contexto.request.get('/api/quiz/history', { timeout: 90_000 })).json()
      const json = JSON.stringify(historia)
      expect.soft(json, `${quien} ${momento}: la API lo marca como diagnóstico`).toContain('"diagnostico":true')
      expect.soft(json, `${quien} ${momento}: la API no manda nota ni clave`).not.toMatch(/"(score|passed|correct_answers|incorrect_answers|correct_answer|is_correct)":/)
      await ir(a.page, '/history')
      await expect(contenido(a.page).getByRole('listitem').filter({ hasText: t.titulo }).first(), `${quien} ${momento}: el diagnóstico figura, sin nota`).toContainText('No lleva nota', { timeout: 60_000 })
      await expect.soft(contenido(a.page).locator('[data-intento]'), `${quien} ${momento}: no se puede abrir`).toHaveCount(0)
      for (const pestana of [null, /^Por tema/, /^Errores para practicar/]) {
        if (pestana) await contenido(a.page).getByRole('tab', { name: pestana }).click()
        await expect(contenido(a.page).getByText('Buscando tus temas')).toHaveCount(0, { timeout: 60_000 })
        const texto = plano(await contenido(a.page).getByRole('tabpanel').innerText()).replaceAll(suf, '')
        console.log(`[eqd2 2] ${ancho} ${quien} ${momento} Mi progreso${pestana ? ` ${pestana}` : ''}: ${texto}`)
        expect.soft(texto, `${quien} ${momento}: sin nota ni resultado`).not.toMatch(/\/\s?10\b|\b\d{1,2},\d\b|aprobad|desaprobad|\b\d+ de \d+\b/i)
        expect.soft(texto, `${quien} ${momento}: sin preguntas ni respuestas`).not.toMatch(/¿Cuánto es/)
      }
      await contenido(a.page).getByRole('tab', { name: /^Lo que hice/ }).click()
      await sinDesborde(a.page, `Mi progreso ${ancho}`)
    }
    await revisarMiProgreso(ana, 'con cuenta', 'recién rendido')
    await invitadoSinResultado()
    await sinViolacionesGraves(ana.page, `Mi progreso diagnóstico ${ancho}`)
    if (ancho === 390) await ana.page.screenshot({ path: archivo('d1-diagnostico-sin-nota-390') })

    // La docente lo ve.
    const verQuien = async (momento: string) => {
      await ir(e.docente, `/teacher/grupos/${e.grupoId}?pestana=tareas`)
      const tarjeta = contenido(e.docente).getByRole('listitem').filter({ hasText: t.titulo }).filter({ hasText: 'Intentos' })
      await expect(tarjeta, `${momento}: una sola tarea en el grupo`).toHaveCount(1, { timeout: 60_000 })
      await tarjeta.getByRole('button', { name: /^Ver quién/ }).click()
      const planilla = contenido(e.docente).locator('[data-planilla-abierta]')
      await expect(planilla).toContainText(ana.nombre, { timeout: 60_000 })
      await expect(planilla).toContainText(inv.nombre)
      console.log(`[eqd2 2] ${ancho} planilla ${momento}: ${plano(await planilla.innerText())}`)
    }
    await verQuien('antes de corregir')

    // Corregir un diagnóstico ya mandado: primero pide decidir, y la copia sigue siendo diagnóstico.
    const corregidas = [{ ...t.preguntas[0], question: 'eqd2 ¿Cuánto es 1 + 1? (corregida)' }, t.preguntas[1]]
    const sinDecidir = await e.docente.request.patch(`/api/teacher/quizzes/${t.quizId}`, { data: { questions: corregidas }, timeout: 90_000 })
    expect.soft(sinDecidir.status(), 'sin elegir, avisa que ya se rindió').toBe(409)
    const r = await e.docente.request.patch(`/api/teacher/quizzes/${t.quizId}`, { data: { questions: corregidas, strategy: 'copy' }, timeout: 90_000 })
    expect(r.ok(), await r.text()).toBe(true)
    const respuesta = (await r.json()) as { quiz: { id: number; tipo?: string } }
    const copiaId = Number(respuesta.quiz.id)
    expect.soft(respuesta.quiz.tipo).toBe('diagnostico')
    const asignadas = await sql`SELECT teacher_quiz_id FROM classroom_assignments WHERE classroom_id = ${e.grupoId}`
    expect(asignadas.map((x) => Number(x.teacher_quiz_id)), 'una sola tarea mandada, la copia').toEqual([copiaId])
    const [copia] = await sql`SELECT tipo, diagnostico_id FROM teacher_quizzes WHERE id = ${copiaId}`
    expect(copia.tipo).toBe('diagnostico')
    expect(Number(copia.diagnostico_id)).toBe(diagnosticoId)
    const [vieja] = await sql`SELECT tipo, diagnostico_id, title FROM teacher_quizzes WHERE id = ${t.quizId}`
    console.log(`[eqd2 2] ${ancho} original tras la copia: ${JSON.stringify(vieja)}`)
    expect.soft(vieja.tipo, 'la versión anterior sigue marcada como diagnóstico').toBe('diagnostico')

    await verQuien('después de corregir')
    await enMisTareas(e, t.titulo, [t.quizId, copiaId])
    await revisarMiProgreso(ana, 'con cuenta', 'después de la copia')

    // Quien no lo rindió ve una sola, y es un diagnóstico.
    await ir(otra.page, '/aulas')
    const suya = contenido(otra.page).getByRole('listitem').filter({ hasText: t.titulo })
    await expect(suya).toHaveCount(1, { timeout: 60_000 })
    await suya.getByRole('button', { name: /^(Empezar|Hacer|Rendir)/ }).click()
    await expect.soft(otra.page.getByText(DIAGNOSTICO.alumno.avisoAlCierre), 'se abre como diagnóstico').toBeVisible({ timeout: 90_000 })
  })

  test(`EQD2.2 · a ${ancho}: con 3 minutos sin latido sigue rindiendo; con 6, «Dejó de responder»`, async ({ browser }) => {
    const e = await escenario(browser, ancho)
    const t = await tarea(e, `eqd2 En vivo ${suf}`, [opcion(1), opcion(2), opcion(3)])
    const tres = await conCuenta(browser, e, 'Tres', ancho)
    const seis = await conCuenta(browser, e, 'Seis', ancho)
    for (const [a, minutos] of [[tres, 3], [seis, 6]] as const) {
      await sql`
        INSERT INTO progreso_en_vivo (user_id, assignment_id, intento_clave, question_id, respondida, abierta_desde, actualizada_el)
        VALUES (${a.id}, ${t.asignacionId}, 1, ${t.preguntas[0].id}, false, NOW() - make_interval(mins => ${minutos}), NOW() - make_interval(mins => ${minutos}))
      `
    }
    await ir(e.docente, `/teacher/grupos/${e.grupoId}?pestana=tareas&tarea=${t.asignacionId}`)
    const vivo = contenido(e.docente).getByRole('region', { name: 'En vivo', exact: true })
    const fila = (nombre: string) => vivo.getByRole('listitem').filter({ hasText: nombre })
    await expect(fila(tres.nombre)).toBeVisible({ timeout: 90_000 })
    const de3 = plano(await fila(tres.nombre).innerText())
    const de6 = plano(await fila(seis.nombre).innerText())
    console.log(`[eqd2 3] ${ancho}: 3 min «${de3}» · 6 min «${de6}»`)
    expect.soft(de3).toContain('Rindiendo')
    expect.soft(de3).not.toMatch(/Dejó de responder|Sin novedades/)
    expect.soft(de6).toContain('Dejó de responder hace 6 min')
    expect.soft(de6).not.toContain('Rindiendo')
    await expect.soft(vivo.getByRole('status').first(), 'solo uno cuenta como rindiendo').toHaveText('1 alumno rindiendo ahora')
    await sinDesborde(e.docente, `en vivo ${ancho}`)
    await sinViolacionesGraves(e.docente, `en vivo ${ancho}`)
    if (ancho === 1280) await vivo.screenshot({ path: archivo('d2-en-vivo-1280') })
  })
}
