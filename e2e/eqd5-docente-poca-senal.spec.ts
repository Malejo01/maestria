/**
 * EQD5.1 · La docente con poca señal y muchos alumnos, contra la base de verdad:
 *  a · confirmar una corrección que ya estaba confirmada;
 *  b · sumar un alumno con fecha de examen y sin ella, un homónimo («Es otro») y dos pedidos a la vez;
 *  c · a quién se ve en «Particulares», según trabaje con cursos o con las dos modalidades;
 *  d · el borrador local de «Revisá y aprobá».
 *
 * Sin IA: el intento con la respuesta larga se carga por SQL y no se toca «Sugerir nota». Datos `eqd5-`, que el spec
 * crea y borra.
 *
 *   E2E_BASE=http://localhost:3400 npx playwright test e2e/eqd5-docente-poca-senal.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion } from './az-ayudas'
import { BASE } from './base'
import { COOKIE_DE_PERFIL } from '../lib/perfil-de-inicio'
import { AGREGAR_ALUMNO, BORRADOR_DE_REVISION, BORRADOR_LOCAL, BUSCAR_ALUMNO, ENSAYO, REVISA_Y_APROBA, REVISION_DEL_CUESTIONARIO } from '../lib/textos'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

const ZONA = 'America/Argentina/Buenos_Aires'
const URL_ALUMNOS = '/teacher?seccion=alumnos&vista=alumnos'

let sql: Sql
let suf = ''
let docentes: string[] = []
let alumnos: string[] = []
let contextos: BrowserContext[] = []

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
  for (const id of docentes) await borrarTodo(sql, id, alumnos)
})

async function contextoNuevo(browser: Browser) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: ZONA })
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

const temas = [{ id: 't1', name: 'Sumas' }]

/** Docente de curso, con una materia y un solo curso, ya con sesión en el celular. */
async function escenario(browser: Browser) {
  const docenteId = `eqd5-doc-${suf}`
  await crearDocente(sql, { id: docenteId, nombre: 'eqd5 Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(docenteId)
  const page = await (await contextoNuevo(browser)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => {
    await b.click()
  })
  await entrarConId(page, docenteId)
  const materia = `eqd5 Matemática ${suf}`
  const { program } = await pedir<{ program: { id: number } }>(page, '/api/teacher/programs', {
    subjectName: materia,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })
  const curso = `eqd5 Curso ${suf}`
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: program.id, name: curso })
  return { docente: page, docenteId, grupoId: classroom.id, codigo: classroom.join_code, programaId: program.id, materia, curso }
}
type Escenario = Awaited<ReturnType<typeof escenario>>

async function alumno(browser: Browser, e: Escenario, nombre: string) {
  const contexto = await contextoNuevo(browser)
  const r = await contexto.request.post('/api/classrooms/join', { data: { code: e.codigo, displayName: `eqd5 ${nombre} ${suf}` }, timeout: 90_000 })
  expect(r.ok(), `unir: ${r.status()} ${await r.text()}`).toBe(true)
  const { id } = (await (await contexto.request.get('/api/student/viewer', { timeout: 90_000 })).json()) as { id: string }
  alumnos.push(id)
  return id
}

async function ir(page: Page, ruta: string) {
  await page.goto(ruta, { timeout: 90_000 })
  await esperarHidratacion(page)
  await page.waitForLoadState('networkidle').catch(() => {})
}

const usoDeIa = async (e: Escenario) => ((await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id = ANY(${[e.docenteId, ...alumnos]}::text[])`) as { n: number }[])[0].n

test('a · confirmar una corrección que ya estaba confirmada muestra la que quedó', async ({ browser }) => {
  const e = await escenario(browser)
  const criterios = ['Nombra la propiedad', 'Da un ejemplo propio']
  const consigna = 'Explicá con tus palabras por qué el orden de los sumandos no cambia el resultado.'
  const rubrica = criterios.map((criterio) => ({ criterio }))
  const { quiz } = await pedir<{ quiz: { id: number } }>(e.docente, '/api/teacher/quizzes', {
    teacherProgramId: e.programaId,
    title: `eqd5 Escrita ${suf}`,
    subjectName: e.materia,
    mode: 'practico',
    status: 'saved',
    selectedTopics: temas,
    questionCount: 1,
    questions: [{ id: `eqd5-larga-${suf}`, topic: 't1', topicName: 'Sumas', question: consigna, explanation: 'Se suman.', type: 'essay', rubrica }],
  })
  await pedir(e.docente, `/api/teacher/classrooms/${e.grupoId}/assignments`, { teacherQuizId: quiz.id, maxAttempts: 2 })
  const [asignacion] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${e.grupoId} AND teacher_quiz_id = ${quiz.id}`) as { id: number }[]
  const userId = await alumno(browser, e, 'Ana')
  const [intento] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
    VALUES (${userId}, ${e.materia}, 'practico', ARRAY['Sumas'], 1, 0, 0, 0, false, NOW() - INTERVAL '1 hour', ${e.grupoId}, ${asignacion.id})
    RETURNING id
  `) as { id: number }[]
  const [respuesta] = (await sql`
    INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name, created_at)
    VALUES (${intento.id}, 0, 'eqd5-r0', ${consigna}, 'essay', ${[]}, NULL, NULL, ${JSON.stringify({ selectedText: 'eqd5: se juntan las mismas cosas.', rubrica })}::jsonb, NULL, 'Se suman.', 'Sumas', NOW() - INTERVAL '1 hour')
    RETURNING id
  `) as { id: number }[]
  const page = e.docente
  const T = ENSAYO.correcciones

  // La pantalla se abre antes: es la «otra pestaña» que quedó vieja.
  await ir(page, '/teacher/correcciones')
  const tarjeta = contenido(page).locator(`[data-ensayo="${respuesta.id}"]`)
  await expect(tarjeta).toBeVisible({ timeout: 90_000 })

  const ruta = `/api/teacher/correcciones/${respuesta.id}/confirmar`
  const primera = { criterios: criterios.map(() => ({ nivel: 'logrado', devolucion: '' })), nota: 8, devolucion: 'eqd5 Muy bien.' }
  type Confirmacion = { ok: boolean; yaCorregida?: boolean; nota: number | null }
  expect((await pedir<Confirmacion>(page, ruta, primera)).ok).toBe(true)
  // El reintento con lo mismo no es un error; con otra cosa, no pisa nada.
  const igual = await pedir<Confirmacion>(page, ruta, primera)
  expect(igual.ok).toBe(true)
  expect(igual.yaCorregida).toBeUndefined()
  expect((await pedir<Confirmacion>(page, ruta, { ...primera, nota: 2 })).yaCorregida).toBe(true)

  for (const criterio of criterios) await tarjeta.getByRole('group', { name: criterio, exact: true }).getByRole('radio', { name: 'No logrado', exact: true }).check()
  await tarjeta.getByRole('textbox', { name: /^Nota \(0 a 10\)/ }).fill('3')
  await tarjeta.getByRole('button', { name: new RegExp(`^(${T.confirmar}|${T.confirmarYSeguir})$`) }).click()
  await expect(tarjeta.getByRole('alert')).toContainText(T.yaEstabaCorregida, { timeout: 60_000 })
  await expect(tarjeta.getByRole('alert')).toContainText('eqd5 Muy bien.')
  await tarjeta.getByRole('button', { name: T.sacarDeLaLista, exact: true }).click()
  await expect(tarjeta).toHaveCount(0)
  const [quedo] = (await sql`SELECT nota::float AS nota FROM correcciones_ensayo WHERE quiz_answer_id = ${respuesta.id}`) as { nota: number }[]
  expect(quedo.nota).toBe(8)
  expect(await usoDeIa(e)).toBe(0)
})

interface Invitacion {
  preparacion: string | null
  fecha: string | null
}
const invitaciones = async (e: Escenario, nombre: string) =>
  (await sql`SELECT preparacion, fecha_examen::text AS fecha FROM classroom_invitations WHERE classroom_id = ${e.grupoId} AND nombre = ${nombre} ORDER BY id`) as Invitacion[]

const enUnMes = () => new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000))

/** Abre «Agregar alumno», lo completa (con la materia ya elegida) y manda. */
async function sumar(page: Page, nombre: string, fecha?: string) {
  await ir(page, `${URL_ALUMNOS}&agregar=1`)
  const dialogo = page.getByRole('dialog')
  await dialogo.getByRole('textbox', { name: AGREGAR_ALUMNO.nombre.etiqueta, exact: true }).fill(nombre, { timeout: 90_000 })
  if (fecha) {
    await dialogo.getByRole('button', { name: AGREGAR_ALUMNO.masDatos, exact: true }).click()
    await dialogo.getByRole('combobox', { name: AGREGAR_ALUMNO.preparacion.etiqueta, exact: true }).selectOption('mesa')
    await dialogo.getByLabel(AGREGAR_ALUMNO.fecha.etiqueta, { exact: true }).fill(fecha)
  }
  await dialogo.getByRole('button', { name: AGREGAR_ALUMNO.boton, exact: true }).click()
  return dialogo
}

const listo = (nombre: string) => AGREGAR_ALUMNO.listo.titulo(nombre.split(' ')[0])

test('b · alta con y sin fecha de examen, un homónimo y dos pedidos a la vez', async ({ browser }) => {
  const e = await escenario(browser)
  const page = e.docente
  const fecha = enUnMes()
  const conFecha = `eqd5 Con Fecha ${suf}`
  const sinFecha = `eqd5 Sin Fecha ${suf}`

  await expect((await sumar(page, conFecha, fecha)).getByRole('heading', { name: listo(conFecha) })).toBeVisible({ timeout: 90_000 })
  expect(await invitaciones(e, conFecha)).toEqual([{ preparacion: 'mesa', fecha }])

  await expect((await sumar(page, sinFecha)).getByRole('heading', { name: listo(sinFecha) })).toBeVisible({ timeout: 90_000 })
  expect(await invitaciones(e, sinFecha)).toEqual([{ preparacion: null, fecha: null }])

  // El mismo nombre: pregunta. «Es el mismo» no suma; «Es otro», sí (con fecha y sin ella).
  const mismo = await sumar(page, conFecha, fecha)
  await expect(mismo).toContainText(AGREGAR_ALUMNO.repetido.pregunta(conFecha), { timeout: 90_000 })
  await mismo.getByRole('button', { name: AGREGAR_ALUMNO.repetido.esElMismo, exact: true }).click()
  await expect(mismo.getByRole('heading', { name: listo(conFecha) })).toBeVisible({ timeout: 90_000 })
  expect(await invitaciones(e, conFecha)).toHaveLength(1)

  for (const [nombre, dia] of [[conFecha, fecha], [sinFecha, undefined]] as const) {
    const dialogo = await sumar(page, nombre, dia)
    await expect(dialogo).toContainText(AGREGAR_ALUMNO.repetido.pregunta(nombre), { timeout: 90_000 })
    await dialogo.getByRole('button', { name: AGREGAR_ALUMNO.repetido.esOtro, exact: true }).click()
    await expect(dialogo.getByRole('heading', { name: listo(nombre) })).toBeVisible({ timeout: 90_000 })
    expect(await invitaciones(e, nombre)).toHaveLength(2)
  }

  // «Es otro» cuya respuesta se pierde (el servidor lo creó igual): tocarlo de nuevo pregunta, no duplica.
  const sinRespuesta = await sumar(page, sinFecha)
  await expect(sinRespuesta).toContainText(AGREGAR_ALUMNO.repetido.pregunta(sinFecha), { timeout: 90_000 })
  await page.route(
    '**/api/teacher/alumnos',
    async (ruta) => {
      await ruta.fetch()
      await ruta.abort()
    },
    { times: 1 },
  )
  const esOtro = sinRespuesta.getByRole('button', { name: AGREGAR_ALUMNO.repetido.esOtro, exact: true })
  await esOtro.click()
  await expect.poll(async () => (await invitaciones(e, sinFecha)).length, { timeout: 90_000 }).toBe(3)
  await expect(sinRespuesta.getByRole('button', { name: AGREGAR_ALUMNO.repetido.esOtro, exact: true })).toBeEnabled({ timeout: 90_000 })
  const respuesta = page.waitForResponse((r) => r.url().endsWith('/api/teacher/alumnos') && r.request().method() === 'POST', { timeout: 90_000 })
  await esOtro.click()
  expect((await respuesta).status()).toBe(409)
  await sinRespuesta.getByRole('button', { name: AGREGAR_ALUMNO.repetido.esElMismo, exact: true }).click()
  await expect(sinRespuesta.getByRole('heading', { name: listo(sinFecha) })).toBeVisible({ timeout: 90_000 })
  expect(await invitaciones(e, sinFecha)).toHaveLength(3)

  // Dos envíos a la vez del mismo alta (un doble toque con poca señal): queda uno solo.
  for (const [i, preparacion] of [{ tipo: 'mesa', otro: '', fecha }, undefined, { tipo: 'mesa', otro: '', fecha }, undefined].entries()) {
    const nombre = `eqd5 A La Vez ${i} ${suf}`
    const data = { nombre, materia: { tipo: 'existente', id: e.programaId }, preparacion }
    const respuestas = await Promise.all([1, 2].map(() => page.request.post('/api/teacher/alumnos', { data, timeout: 90_000 })))
    expect(respuestas.map((r) => r.status()).sort(), nombre).toEqual([200, 409])
    expect(await invitaciones(e, nombre), nombre).toEqual([{ preparacion: preparacion ? 'mesa' : null, fecha: preparacion ? fecha : null }])
  }
  expect(await usoDeIa(e)).toBe(0)
})

test('c · con sólo cursos, el que sumó va en su curso; con las dos, en «Particulares»', async ({ browser }) => {
  const e = await escenario(browser)
  const page = e.docente
  await alumno(browser, e, 'Entro')
  const importado = `eqd5 Importado ${suf}`
  await pedir(page, '/api/teacher/alumnos', { nombre: importado, materia: { tipo: 'existente', id: e.programaId } })

  const particularesDeLaSemana = async () => {
    const r = await page.request.get('/api/teacher/esta-semana', { timeout: 90_000 })
    expect(r.ok(), `esta-semana: ${r.status()}`).toBe(true)
    const { resumen } = (await r.json()) as { resumen: { filas: { nombre: string; soloParticular?: boolean }[] } }
    return resumen.filas.filter((f) => f.soloParticular).map((f) => f.nombre)
  }
  const filtros = page.getByRole('group', { name: BUSCAR_ALUMNO.filtro.etiqueta })
  const particulares = page.getByRole('heading', { level: 2, name: BUSCAR_ALUMNO.particulares, exact: true })

  await ir(page, URL_ALUMNOS)
  await expect(contenido(page).getByText(importado).first()).toBeVisible({ timeout: 90_000 })
  await expect(particulares).toHaveCount(0)
  await expect(filtros).toHaveCount(0)
  expect(await particularesDeLaSemana()).toEqual([])

  await page.context().addCookies([{ name: COOKIE_DE_PERFIL, value: 'ambos', url: BASE }])
  await ir(page, URL_ALUMNOS)
  await expect(particulares).toBeVisible({ timeout: 90_000 })
  await expect(filtros.getByRole('button', { name: BUSCAR_ALUMNO.filtro.particulares, exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: `${e.materia} · ${e.curso}`, exact: true })).toBeVisible()
  expect(await particularesDeLaSemana()).toEqual([importado])
  expect(await usoDeIa(e)).toBe(0)
})

test('d · lo escrito en «Revisá y aprobá» se recupera al volver, y no pisa lo que cambió', async ({ browser }) => {
  const e = await escenario(browser)
  const original = '¿Cuánto es 2 + 2?'
  const { quiz } = await pedir<{ quiz: { id: number } }>(e.docente, '/api/teacher/quizzes', {
    teacherProgramId: e.programaId,
    title: `eqd5 Guía ${suf}`,
    subjectName: e.materia,
    mode: 'practico',
    status: 'saved',
    selectedTopics: temas,
    questionCount: 1,
    questions: [{ id: `eqd5-q1-${suf}`, topic: 't1', topicName: 'Sumas', question: original, explanation: 'Se suman.', type: 'multiple_choice', options: ['4', '5', '6', '7'], correctAnswer: 0 }],
  })
  const page = e.docente
  // Recargar con cambios sin guardar pide confirmación del navegador.
  page.on('dialog', (d) => void d.accept())
  const ruta = `/teacher/tareas/${quiz.id}/revisar`
  const enunciado = async () => ((await sql`SELECT questions -> 0 ->> 'question' AS q FROM teacher_quizzes WHERE id = ${quiz.id}`) as { q: string }[])[0].q
  const guardado = () =>
    page.evaluate((fin) => Object.keys(window.localStorage).filter((k) => k.startsWith('maestria:borrador-local:') && k.endsWith(fin)).map((k) => window.localStorage.getItem(k)).join(''), `revision-${quiz.id}`)

  async function escribir(texto: string) {
    await contenido(page).getByRole('button', { name: REVISA_Y_APROBA.editarEtiqueta(1), exact: true }).click({ timeout: 90_000 })
    await contenido(page).getByRole('textbox', { name: 'Enunciado', exact: true }).fill(texto)
    await contenido(page).getByRole('button', { name: REVISA_Y_APROBA.terminarEdicionEtiqueta(1), exact: true }).click()
    await expect.poll(guardado, { timeout: 30_000 }).toContain(texto)
  }
  /** Vence la sesión y vuelve a entrar. */
  async function volver() {
    await page.context().clearCookies()
    await entrarConId(page, e.docenteId)
    await ir(page, ruta)
    await expect(contenido(page).getByText(BORRADOR_LOCAL.detalle)).toBeVisible({ timeout: 90_000 })
    await contenido(page).getByRole('button', { name: BORRADOR_LOCAL.recuperar, exact: true }).click()
  }
  const guardar = () => contenido(page).getByRole('button', { name: /^Guardar( cambios)?$/ }).and(page.locator(':enabled')).first().click()

  await ir(page, ruta)
  await escribir('¿Cuánto da 2 + 2?')
  await volver()
  await expect(contenido(page).getByText('¿Cuánto da 2 + 2?').first()).toBeVisible()
  await expect(contenido(page).locator('[data-barra-fija]')).toContainText(REVISION_DEL_CUESTIONARIO.cambiosSinGuardar)
  await guardar()
  await expect.poll(enunciado, { timeout: 60_000 }).toBe('¿Cuánto da 2 + 2?')
  await expect.poll(guardado, { timeout: 30_000 }).toBe('')

  await escribir('¿Cuánto suman 2 y 2?')
  await sql`UPDATE teacher_quizzes SET questions = jsonb_set(questions, '{0,question}', to_jsonb(${'eqd5 Cambiada desde otro lado'}::text)) WHERE id = ${quiz.id}`
  await volver()
  await expect(contenido(page).getByText(BORRADOR_DE_REVISION.cambio)).toBeVisible({ timeout: 60_000 })
  await expect(contenido(page).getByText('eqd5 Cambiada desde otro lado').first()).toBeVisible()
  await contenido(page).getByRole('button', { name: BORRADOR_DE_REVISION.usarLoMio, exact: true }).click()
  await expect(contenido(page).getByText(BORRADOR_DE_REVISION.cambio)).toHaveCount(0)
  await guardar()
  await expect.poll(enunciado, { timeout: 60_000 }).toBe('¿Cuánto suman 2 y 2?')
  expect(await usoDeIa(e)).toBe(0)
})
