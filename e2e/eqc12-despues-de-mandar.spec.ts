/**
 * EQC12 · La docente de curso cambia algo después de mandar la tarea: la fecha, el cierre o una pregunta. Contra la base de verdad.
 *
 * Sin IA ni mails: la tarea es de opción múltiple y la explicación está cortada. Cada caso arma lo suyo y el afterEach lo borra.
 *
 *   E2E_BASE=http://localhost:3400 npx playwright test e2e/eqc12-despues-de-mandar.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { contenido, entrarConId, responderUna, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { AVISO_DE_REPORTE, CONFIRMAR, CUESTIONARIO_A_PANTALLA, CUESTIONARIO_EMPEZADO, ETIQUETAS_ACCESIBLES, REPORTAR, FECHA_DE_LA_TAREA, MIS_TAREAS, MIS_TAREAS_ALUMNO, PAGINA_DEL_GRUPO, REVISA_Y_APROBA } from '../lib/textos'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

const ZONA = 'America/Argentina/Buenos_Aires'

let sql: Sql
let suf = ''
let docentes: string[] = []
let alumnos: string[] = []
let contextos: BrowserContext[] = []

test.beforeEach(async () => {
  test.setTimeout(300_000)
  sql = await sqlDeStaging()
  suf = Date.now().toString(36)
  docentes = []
  alumnos = []
  contextos = []
})

test.afterEach(async () => {
  for (const c of contextos) await c.close().catch(() => {})
  for (const id of alumnos) await sql`DELETE FROM feedback_reports WHERE user_id = ${id}`
  for (const id of docentes) await borrarTodo(sql, id, alumnos)
})

async function contextoNuevo(browser: Browser, ancho = 390) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 844 }, locale: 'es-AR', timezoneId: ZONA })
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

/** El valor de un campo de fecha y hora, en hora de Buenos Aires, de acá a `dias`. */
const enDias = (dias: number, hora = '18:30') => `${new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(new Date(Date.now() + dias * 86_400_000))}T${hora}`
const instante = (valor: string) => new Date(`${valor}:00-03:00`)
/** «3/01» o «03/01»: el día y el mes como los escriba la pantalla. */
const diaYMes = (valor: string) => new RegExp(`0?${Number(valor.slice(8, 10))}/0?${Number(valor.slice(5, 7))}`)

/** Docente de curso, grupo y una tarea de tres preguntas que vence en dos días. */
async function escenario(browser: Browser) {
  const docenteId = `eqc12-doc-${suf}`
  await crearDocente(sql, { id: docenteId, nombre: 'eqc12 Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(docenteId)
  const page = await (await contextoNuevo(browser, 1280)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => {
    await b.click()
  })
  await entrarConId(page, docenteId)
  const materia = `eqc12 Matemática ${suf}`
  const temas = [{ id: 't1', name: 'Sumas' }]
  const { program } = await pedir<{ program: { id: number } }>(page, '/api/teacher/programs', {
    subjectName: materia,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: program.id, name: `eqc12 Curso ${suf}` })
  const titulo = `eqc12 Guía ${suf}`
  const preguntas = [1, 2, 3].map((n) => ({ id: `eqc12-q${n}-${suf}`, topic: 't1', topicName: 'Sumas', type: 'multiple_choice', question: `¿Cuánto es ${n} + ${n}?`, options: [`${n * 2}`, `${n * 2 + 1}`, `${n * 2 + 2}`, `${n * 2 + 3}`], correctAnswer: 0, explanation: 'Se suman.' }))
  const { quiz } = await pedir<{ quiz: { id: number } }>(page, '/api/teacher/quizzes', {
    teacherProgramId: program.id, title: titulo, subjectName: materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: preguntas.length, questions: preguntas,
  })
  await pedir(page, `/api/teacher/classrooms/${classroom.id}/assignments`, { teacherQuizId: quiz.id, maxAttempts: 2, dueAt: instante(enDias(2)).toISOString() })
  const [fila] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${classroom.id} AND teacher_quiz_id = ${quiz.id}`) as { id: number }[]
  return { docente: page, grupoId: classroom.id, codigo: classroom.join_code, programaId: program.id, quizId: quiz.id, tareaId: fila.id, titulo }
}
type Escenario = Awaited<ReturnType<typeof escenario>>

/** Un alumno invitado, con su celular, parado en Mis tareas. */
async function alumno(browser: Browser, e: Escenario, nombre: string) {
  const contexto = await contextoNuevo(browser)
  const r = await contexto.request.post('/api/classrooms/join', { data: { code: e.codigo, displayName: `eqc12 ${nombre} ${suf}` }, timeout: 90_000 })
  expect(r.ok(), `unir: ${r.status()} ${await r.text()}`).toBe(true)
  const { id } = (await (await contexto.request.get('/api/student/viewer', { timeout: 90_000 })).json()) as { id: string }
  alumnos.push(id)
  return { id, contexto, page: await contexto.newPage() }
}

async function misTareas(page: Page) {
  await page.goto('/aulas', { timeout: 90_000 })
  await esperarHidratacion(page)
  await page.waitForLoadState('networkidle').catch(() => {})
}
const tarjetaDelAlumno = (page: Page, e: Escenario) => contenido(page).getByRole('listitem').filter({ hasText: e.titulo }).first()

async function rendirEntera(page: Page, e: Escenario) {
  await misTareas(page)
  await tarjetaDelAlumno(page, e).getByRole('button', { name: 'Empezar tarea' }).click()
  for (let i = 0; i < 3; i++) await responderUna(page)
  await expect(page.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 60_000 })
}

/** Responde una y se va: queda empezada en su celular. */
async function dejarEmpezada(page: Page, e: Escenario) {
  await misTareas(page)
  await tarjetaDelAlumno(page, e).getByRole('button', { name: 'Empezar tarea' }).click()
  await page.getByRole('radio').first().click()
  await page.getByRole('button', { name: 'Verificar', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Siguiente', exact: true })).toBeVisible({ timeout: 30_000 })
  await misTareas(page)
  await expect(tarjetaDelAlumno(page, e)).toContainText('1 de 3 respondidas')
}

const fechas = async (e: Escenario) =>
  ((await sql`SELECT opens_at, due_at, max_attempts, teacher_quiz_id FROM classroom_assignments WHERE id = ${e.tareaId}`) as { opens_at: Date | null; due_at: Date | null; max_attempts: number | null; teacher_quiz_id: number }[])[0]

async function paginaDelGrupo(page: Page, e: Escenario) {
  await page.goto(`/teacher/grupos/${e.grupoId}?pestana=tareas`, { timeout: 90_000 })
  await esperarHidratacion(page)
  const tarjeta = contenido(page).getByRole('listitem').filter({ hasText: e.titulo }).filter({ has: page.getByRole('button', { name: new RegExp(`^${FECHA_DE_LA_TAREA.cambiar}`) }) })
  await expect(tarjeta).toHaveCount(1, { timeout: 90_000 })
  return tarjeta
}

async function cerrarTarea(page: Page, tarjeta: Locator, e: Escenario) {
  const T = PAGINA_DEL_GRUPO.tareas
  await tarjeta.getByRole('button', { name: new RegExp(`^${T.cerrar}`) }).click()
  await page.getByRole('dialog').getByRole('button', { name: T.cerrarDialogo.confirmar, exact: true }).click()
  await expect(tarjeta.getByText(T.cerrada, { exact: true })).toBeVisible({ timeout: 60_000 })
  await expect(tarjeta).toContainText(T.cerroAviso(e.titulo))
}

const botonDeFecha = (tarjeta: Locator) => tarjeta.getByRole('button', { name: new RegExp(`^${FECHA_DE_LA_TAREA.cambiar}`) })
const dialogoDeFecha = (page: Page, e: Escenario) => page.getByRole('dialog', { name: FECHA_DE_LA_TAREA.titulo(e.titulo) })

test('a · «Mandar de nuevo» con «Hasta» de ayer: lo dice, no deja, y el servidor tampoco', async ({ browser }) => {
  const e = await escenario(browser)
  const page = e.docente
  const antes = await fechas(e)
  const envios: string[] = []
  page.on('request', (r) => { if (r.method() !== 'GET' && r.url().includes('/assignments')) envios.push(r.method()) })
  await page.goto('/teacher?seccion=tareas', { timeout: 90_000 })
  await esperarHidratacion(page)
  await contenido(page).getByRole('button', { name: new RegExp(`^${MIS_TAREAS.mandarDeNuevo}`) }).click({ timeout: 90_000 })
  const dialogo = page.getByRole('dialog')
  const hasta = dialogo.locator('input[type="datetime-local"]').first()
  await expect(hasta).toHaveValue(enDias(2), { timeout: 60_000 })
  const mandar = dialogo.getByRole('button', { name: 'Volver a mandar la tarea', exact: true })
  await expect(mandar).toBeEnabled()
  await hasta.fill(enDias(-1))
  await expect(dialogo.getByRole('alert').filter({ hasText: FECHA_DE_LA_TAREA.yaPaso })).toBeVisible()
  await expect(mandar).toBeDisabled()
  await expect(mandar).toHaveAccessibleDescription(new RegExp(FECHA_DE_LA_TAREA.yaPaso.slice(0, 20)))
  await hasta.press('Enter')
  await page.waitForTimeout(1500)
  expect(envios, 'no salió nada de la pantalla').toEqual([])
  expect(await fechas(e)).toEqual(antes)

  const ayer = instante(enDias(-1)).toISOString()
  const post = await page.request.post(`/api/teacher/classrooms/${e.grupoId}/assignments`, { data: { teacherQuizId: e.quizId, dueAt: ayer }, timeout: 90_000 })
  const patch = await page.request.patch(`/api/teacher/classrooms/${e.grupoId}/assignments/${e.tareaId}`, { data: { dueAt: ayer }, timeout: 90_000 })
  console.log(`[eqc12 a] POST ${post.status()} PATCH ${patch.status()}`)
  expect(post.status()).toBe(400)
  expect(patch.status()).toBe(400)
  expect(((await post.json()) as { error: string }).error).toBe(FECHA_DE_LA_TAREA.yaPaso)
  expect(((await patch.json()) as { error: string }).error).toBe(FECHA_DE_LA_TAREA.yaPaso)
  expect(await fechas(e)).toEqual(antes)
})

test('b y d · «Cambiar la fecha» de una abierta, y «Cerrar tarea» con «Deshacer»', async ({ browser }) => {
  const e = await escenario(browser)
  const debe = await alumno(browser, e, 'Debe')
  const page = e.docente
  const tarjeta = await paginaDelGrupo(page, e)
  await tarjeta.locator('[data-recorrido="grupo-quienes"]').click()
  await expect(contenido(page).locator('[data-planilla-abierta]')).toBeVisible()
  const recordatorios = async () => {
    const hrefs = await contenido(page).getByRole('link').evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? '').filter((h) => h.startsWith('https://wa.me/')))
    return hrefs.map((h) => (new URL(h).searchParams.get('text') ?? '').split('\n')[0])
  }
  await expect.poll(async () => (await recordatorios()).length, { timeout: 60_000 }).toBeGreaterThan(0)
  console.log(`[eqc12 b] recordatorios antes: ${JSON.stringify(await recordatorios())}`)
  const antes = await recordatorios()
  await page.evaluate(() => ((window as unknown as { marca: number }).marca = 1))

  const nueva = enDias(6, '18:30')
  await botonDeFecha(tarjeta).click()
  const dialogo = dialogoDeFecha(page, e)
  await expect(dialogo).not.toContainText(FECHA_DE_LA_TAREA.seReabre.replace('grupo', 'curso'))
  await dialogo.locator('input[type="datetime-local"]').fill(nueva)
  await dialogo.getByRole('button', { name: FECHA_DE_LA_TAREA.guardar, exact: true }).click()
  await expect(dialogo).toBeHidden({ timeout: 60_000 })
  await expect(botonDeFecha(tarjeta)).toBeFocused()
  const aviso = new RegExp(`Listo: «${e.titulo}» ahora es hasta el .*18:30`)
  await expect(tarjeta.getByRole('status').filter({ hasText: aviso }), 'se anuncia').toHaveCount(1)
  await expect(tarjeta.getByText(/^Hasta: /)).toContainText('18:30', { timeout: 60_000 })
  await expect(tarjeta.getByText(/^Hasta: /)).toContainText(diaYMes(nueva))
  await expect.poll(async () => JSON.stringify(await recordatorios()), { timeout: 60_000 }).not.toBe(JSON.stringify(antes))
  console.log(`[eqc12 b] recordatorios después: ${JSON.stringify(await recordatorios())}`)
  expect(await page.evaluate(() => (window as unknown as { marca?: number }).marca), 'sin recargar').toBe(1)
  expect(new Date((await fechas(e)).due_at!).getTime()).toBe(instante(nueva).getTime())

  await misTareas(debe.page)
  await expect(tarjetaDelAlumno(debe.page, e)).toContainText('18:30')
  await expect(tarjetaDelAlumno(debe.page, e)).toContainText(diaYMes(nueva))

  // d · «Cerrar tarea» y «Deshacer».
  const T = PAGINA_DEL_GRUPO.tareas
  const guardada = await fechas(e)
  await cerrarTarea(page, tarjeta, e)
  const cerrada = await fechas(e)
  expect(Math.abs(new Date(cerrada.due_at!).getTime() - Date.now()), 'cerrar pone la hora de ahora').toBeLessThan(120_000)
  await tarjeta.getByRole('button', { name: T.deshacer, exact: true }).click()
  await expect(tarjeta).toContainText(T.deshizoAviso(e.titulo), { timeout: 60_000 })
  await expect(tarjeta.getByText(T.cerrada, { exact: true })).toHaveCount(0)
  expect(await fechas(e)).toEqual(guardada)
})

test('c · en una cerrada, el diálogo avisa que se vuelve a abrir, y quien la había empezado sigue donde estaba', async ({ browser }) => {
  const e = await escenario(browser)
  const empezo = await alumno(browser, e, 'Empezo')
  await dejarEmpezada(empezo.page, e)
  const page = e.docente
  const tarjeta = await paginaDelGrupo(page, e)
  await cerrarTarea(page, tarjeta, e)
  await misTareas(empezo.page)
  // EQD6.2 · Cerrada no se puede empezar ni seguir; sí puede ofrecer «Practicar los mismos temas».
  await expect(tarjetaDelAlumno(empezo.page, e).getByRole('button', { name: /^(Empezar|Seguir)/ })).toHaveCount(0)
  console.log(`[eqc12 c] botones de la cerrada: ${JSON.stringify(await tarjetaDelAlumno(empezo.page, e).getByRole('button').allInnerTexts())}`)

  await botonDeFecha(tarjeta).click()
  const dialogo = dialogoDeFecha(page, e)
  await expect(dialogo).toContainText('Está cerrada: con una fecha nueva se vuelve a abrir para el curso.')
  const guardar = dialogo.getByRole('button', { name: FECHA_DE_LA_TAREA.guardar, exact: true })
  await expect(dialogo.getByRole('button', { name: 'Cancelar', exact: true })).toBeVisible()
  await expect(dialogo.getByRole('button', { name: 'No cerrar' })).toHaveCount(0)
  await expect(dialogo.locator('input[type="datetime-local"]')).toHaveValue('')
  await expect(guardar).toBeDisabled()
  const nueva = enDias(4, '20:15')
  await dialogo.locator('input[type="datetime-local"]').fill(nueva)
  await guardar.click()
  await expect(dialogo).toBeHidden({ timeout: 60_000 })
  await expect(tarjeta.getByRole('status').filter({ hasText: new RegExp(`Volviste a abrir «${e.titulo}» hasta el .*20:15`) })).toHaveCount(1)
  await expect(tarjeta.getByText(PAGINA_DEL_GRUPO.tareas.cerrada, { exact: true })).toHaveCount(0, { timeout: 60_000 })
  await expect(tarjeta.getByRole('button', { name: new RegExp(`^${PAGINA_DEL_GRUPO.tareas.cerrar}`) })).toBeVisible()
  expect(new Date((await fechas(e)).due_at!).getTime()).toBe(instante(nueva).getTime())

  await misTareas(empezo.page)
  await expect(tarjetaDelAlumno(empezo.page, e)).toContainText('1 de 3 respondidas')
  await expect(tarjetaDelAlumno(empezo.page, e)).not.toContainText(MIS_TAREAS_ALUMNO.cambiada)
  await tarjetaDelAlumno(empezo.page, e).getByRole('button', { name: 'Seguir la tarea' }).click()
  await empezo.page.getByRole('button', { name: 'Seguir donde estaba', exact: true }).click()
  await expect(empezo.page.getByText(/^[12]\/3$/)).toBeVisible({ timeout: 30_000 })
  console.log(`[eqc12 c] al seguir queda en ${await empezo.page.getByText(/^\d\/3$/).innerText()}; «Siguiente» a la vista: ${await empezo.page.getByRole('button', { name: 'Siguiente', exact: true }).count()}`)
})

test('e y f · quitar una pregunta de una rendida: la copia, lo que ve quien entregó y lo que ve quien la había empezado', async ({ browser }) => {
  const e = await escenario(browser)
  const entrego = await alumno(browser, e, 'Entrego')
  const empezo = await alumno(browser, e, 'Empezo')
  await rendirEntera(entrego.page, e)
  await dejarEmpezada(empezo.page, e)

  const page = e.docente
  await page.goto(`/teacher?seccion=tareas&revisar=${e.quizId}`, { timeout: 90_000 })
  await esperarHidratacion(page)
  await contenido(page).getByRole('button', { name: REVISA_Y_APROBA.quitarEtiqueta(2), exact: true }).click({ timeout: 90_000 })
  await page.getByRole('button', { name: CONFIRMAR.quitarPregunta.si, exact: true }).click()
  await page.evaluate(() => ((window as unknown as { marca: number }).marca = 1))
  await contenido(page).getByRole('button', { name: /^Guardar( cambios)?$/ }).and(page.locator(':enabled')).first().click()
  const dialogo = page.getByRole('dialog')
  await expect(dialogo).toBeVisible({ timeout: 60_000 })
  console.log(`[eqc12 e] ${(await dialogo.innerText()).replace(/\s+/g, ' ')}`)
  await expect(dialogo).toContainText(/1 alumno ya la rindió, con 1 intento en total\./)
  await expect(dialogo).toContainText('los cursos pasen a usar')
  await expect(dialogo).not.toContainText(/grupo/i)
  await dialogo.getByRole('button', { name: 'Guardar como copia', exact: true }).click()
  await expect(dialogo).toBeHidden({ timeout: 60_000 })
  await contenido(page).getByRole('button', { name: /^Volver/ }).first().click()
  await expect(contenido(page).getByText(`${e.titulo} ${MIS_TAREAS.versionAnterior}`, { exact: true })).toBeVisible({ timeout: 30_000 })
  await expect(contenido(page).getByText(e.titulo, { exact: true })).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { marca?: number }).marca), 'sin recargar').toBe(1)
  const enBase = (await sql`SELECT id, title FROM teacher_quizzes WHERE teacher_program_id = ${e.programaId} ORDER BY id`) as { id: number; title: string }[]
  expect(enBase.map((q) => q.title)).toEqual([`${e.titulo} ${MIS_TAREAS.versionAnterior}`, e.titulo])
  expect((await fechas(e)).teacher_quiz_id, 'la asignación pasó a la copia').toBe(enBase[1].id)

  // La asignación pasó a la copia: la copia figura mandada y la vieja no, sin recargar y recargando.
  const vieja = contenido(page).getByRole('listitem').filter({ hasText: MIS_TAREAS.versionAnterior })
  const copia = contenido(page).getByRole('listitem').filter({ hasText: e.titulo }).filter({ hasNotText: MIS_TAREAS.versionAnterior })
  const comoQueda = async (cuando: string) => {
    await expect.soft(copia, `${cuando}: la copia figura mandada`).toContainText('Mandada a')
    await expect.soft(copia.getByRole('button', { name: new RegExp(`^${MIS_TAREAS.mandarDeNuevo}`) }), cuando).toBeVisible()
    await expect.soft(vieja, `${cuando}: la versión anterior sin mandar`).not.toContainText('Mandada a')
    await expect.soft(vieja.getByRole('button', { name: new RegExp(`^${MIS_TAREAS.mandarDeNuevo}`) }), cuando).toHaveCount(0)
    await expect.soft(vieja.getByRole('link', { name: /^Ver quién la hizo/ }), cuando).toHaveCount(0)
    console.log(`[eqc12 e] lista ${cuando}: vieja «${(await vieja.innerText()).replace(/\s+/g, ' ')}» · copia «${(await copia.innerText()).replace(/\s+/g, ' ')}»`)
  }
  await comoQueda('sin recargar')
  await page.goto('/teacher?seccion=tareas', { timeout: 90_000 })
  await esperarHidratacion(page)
  await expect(vieja).toBeVisible({ timeout: 90_000 })
  await page.waitForLoadState('networkidle').catch(() => {})
  await comoQueda('recargada')

  // Quien entregó no ve el agregado en ningún lado.
  const a = entrego.page
  const sinAgregado = async (donde: string) => {
    await a.waitForLoadState('networkidle').catch(() => {})
    await a.waitForTimeout(1000)
    await expect.soft(a.locator('body'), donde).not.toContainText(/versi[oó]n anterior/i)
  }
  await misTareas(a)
  await expect(tarjetaDelAlumno(a, e)).toBeVisible()
  await expect(tarjetaDelAlumno(a, e)).not.toContainText(MIS_TAREAS_ALUMNO.cambiada)
  await sinAgregado('Mis tareas')
  const resultados = tarjetaDelAlumno(a, e).getByRole('link')
  await expect(resultados).toHaveCount(1)
  await resultados.click()
  await a.waitForURL((u) => !u.pathname.startsWith('/aulas'), { timeout: 60_000 })
  await expect(contenido(a)).toContainText('2 + 2', { timeout: 60_000 })
  await sinAgregado('resultados')
  await a.goto('/history')
  await esperarHidratacion(a)
  await sinAgregado('Mi progreso · lo que hice')
  // Un invitado no tiene pestañas: Mi progreso es una sola pantalla.
  await expect(contenido(a)).toContainText('Sumas', { timeout: 60_000 })
  await sinAgregado('Mi progreso')

  // f · Quien la había empezado.
  const b = empezo.page
  await misTareas(b)
  await expect(tarjetaDelAlumno(b, e)).toContainText(MIS_TAREAS_ALUMNO.cambiada)
  await expect.soft(b.locator('body')).not.toContainText(/versi[oó]n anterior/i)
  const carpeta = carpetaDeCapturas('eqc/verif-eqc12')
  mkdirSync(carpeta, { recursive: true })
  await b.screenshot({ path: `${carpeta}/alumno-cambio-390.png` })
  await tarjetaDelAlumno(b, e).getByRole('button', { name: 'Empezar tarea' }).click()
  await expect(b.getByText(/^1\/2$/)).toBeVisible({ timeout: 30_000 })
  await misTareas(b)
  await expect(tarjetaDelAlumno(b, e)).toBeVisible()
  await expect(tarjetaDelAlumno(b, e)).not.toContainText(MIS_TAREAS_ALUMNO.cambiada)
})

/** Desborde y blancos de 44 px de un bloque y sus controles. */
async function medir(bloque: Locator, etiqueta: string, ancho: number) {
  const medida = await bloque.evaluate((d) => {
    const controles = [...d.querySelectorAll('button, a[href], input, summary')].filter((el) => (el as HTMLElement).getClientRects().length > 0)
    const nombre = (el: Element) => `${el.tagName.toLowerCase()} «${(el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 30)}»`
    const r = d.getBoundingClientRect()
    return {
      pagina: document.documentElement.scrollWidth - window.innerWidth,
      bloque: d.scrollWidth - d.clientWidth,
      izquierda: Math.round(r.left),
      derecha: Math.round(r.right),
      salidos: controles.filter((el) => { const c = el.getBoundingClientRect(); return c.left < r.left - 0.5 || c.right > r.right + 0.5 }).map(nombre),
      chicos: controles.filter((el) => { const c = el.getBoundingClientRect(); return c.height < 43.5 || c.width < 43.5 }).map((el) => `${nombre(el)} ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`),
    }
  })
  console.log(`[eqc12 g] ${etiqueta}: ${JSON.stringify(medida)}`)
  expect.soft(medida.pagina, `${etiqueta}: desborde de la página`).toBeLessThanOrEqual(0)
  expect.soft(medida.bloque, `${etiqueta}: desborde`).toBeLessThanOrEqual(0)
  expect.soft(medida.izquierda).toBeGreaterThanOrEqual(0)
  expect.soft(medida.derecha).toBeLessThanOrEqual(ancho)
  expect.soft(medida.salidos, `${etiqueta}: se salen`).toEqual([])
  expect.soft(medida.chicos, `${etiqueta}: menos de 44 px`).toEqual([])
}

test('g · a 360 y 390: la tarjeta del grupo y el diálogo de la fecha, abierta y cerrada', async ({ browser }) => {
  const e = await escenario(browser)
  await alumno(browser, e, 'Debe')
  const page = e.docente
  const carpeta = carpetaDeCapturas('eqc/verif-eqc12')
  mkdirSync(carpeta, { recursive: true })
  for (const estado of ['abierta', 'cerrada'] as const) {
    if (estado === 'cerrada') await sql`UPDATE classroom_assignments SET opens_at = NOW() - INTERVAL '3 days', due_at = NOW() - INTERVAL '1 hour' WHERE id = ${e.tareaId}`
    for (const ancho of [360, 390]) {
      await page.setViewportSize({ width: ancho, height: 844 })
      const tarjeta = await paginaDelGrupo(page, e)
      await page.waitForLoadState('networkidle').catch(() => {})
      await page.waitForTimeout(900)
      await medir(tarjeta, `${ancho} tarjeta ${estado}`, ancho)
      await sinViolacionesGraves(page, `grupo ${ancho} ${estado}`)
      if (estado === 'abierta' && ancho === 390) {
        await tarjeta.scrollIntoViewIfNeeded()
        await page.screenshot({ path: `${carpeta}/tarjeta-del-grupo-390.png` })
      }
      await botonDeFecha(tarjeta).click()
      const dialogo = dialogoDeFecha(page, e)
      await expect(dialogo).toBeVisible()
      await page.waitForTimeout(900)
      await medir(dialogo, `${ancho} diálogo ${estado}`, ancho)
      await sinViolacionesGraves(page, `diálogo ${ancho} ${estado}`)
      if (estado === 'cerrada' && ancho === 390) await page.screenshot({ path: `${carpeta}/dialogo-reabrir-390.png` })
      await page.keyboard.press('Escape')
      await expect(dialogo).toBeHidden()
      await expect(botonDeFecha(tarjeta)).toBeFocused()
    }
  }
})

test('h · cambió una pregunta por otra: al seguir se dice que va desde la primera, sin tomar el foco', async ({ browser }) => {
  const e = await escenario(browser)
  const a = await alumno(browser, e, 'Cambio')
  await dejarEmpezada(a.page, e)
  const [{ questions }] = (await sql`SELECT questions FROM teacher_quizzes WHERE id = ${e.quizId}`) as { questions: Record<string, unknown>[] }[]
  const otra = { ...questions[1], id: `eqc12-otra-${suf}`, question: '¿Cuánto es 10 + 10?', options: ['20', '21', '22', '23'] }
  const r = await e.docente.request.patch(`/api/teacher/quizzes/${e.quizId}`, { data: { questions: [questions[0], otra, questions[2]] }, timeout: 90_000 })
  expect(r.ok(), `${r.status()} ${await r.text()}`).toBe(true)

  const page = a.page
  await misTareas(page)
  await expect(tarjetaDelAlumno(page, e)).not.toContainText(MIS_TAREAS_ALUMNO.cambiada)
  await tarjetaDelAlumno(page, e).getByRole('button', { name: 'Seguir la tarea' }).click()
  const aviso = page.getByRole('status').filter({ hasText: CUESTIONARIO_EMPEZADO.tareaCambiada })
  const mirar = async (cuando: string) => {
    await expect(aviso, cuando).toBeVisible({ timeout: 60_000 })
    await expect(page.getByText(/^1\/3$/)).toBeVisible()
    await page.waitForTimeout(800)
    const pregunta = page.getByText('¿Cuánto es 1 + 1?').first()
    const [arriba, abajo] = [await aviso.boundingBox(), await pregunta.boundingBox()]
    expect(arriba!.y + arriba!.height, `${cuando}: arriba de la pregunta`).toBeLessThanOrEqual(abajo!.y)
    expect(arriba!.y, `${cuando}: a la vista`).toBeGreaterThanOrEqual(0)
    expect(await aviso.evaluate((n) => n.contains(document.activeElement)), `${cuando}: no toma el foco`).toBe(false)
    console.log(`[eqc12 h] ${cuando}: aviso y=${Math.round(arriba!.y)}, foco en ${await page.evaluate(() => `${document.activeElement?.tagName} «${(document.activeElement?.textContent ?? '').slice(0, 30)}»`)}`)
  }
  await mirar('al seguir')
  const carpeta = carpetaDeCapturas('eqc/verif-eqc12')
  mkdirSync(carpeta, { recursive: true })
  await page.screenshot({ path: `${carpeta}/aviso-de-tarea-cambiada-390.png` })
  await sinViolacionesGraves(page, 'aviso de tarea cambiada')

  await page.reload()
  await esperarHidratacion(page)
  const seguir = page.getByRole('button', { name: /^(Seguir donde estaba|Seguir la tarea|Empezar tarea)(:|$)/ })
  await expect(aviso.or(seguir).first()).toBeVisible({ timeout: 60_000 })
  if (await seguir.count()) {
    console.log(`[eqc12 h] al recargar pide «${await seguir.first().innerText()}»`)
    await seguir.first().click()
  }
  await mirar('al recargar')

  await responderUna(page)
  await expect(page.getByText(/^2\/3$/)).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('¿Cuánto es 10 + 10?').first()).toBeVisible()
  await expect(page.getByText(CUESTIONARIO_EMPEZADO.tareaCambiada)).toHaveCount(0)
})

test('i · reporta una pregunta, se corrige con copia y se resuelve: ni el aviso ni /reportes/<id> dicen «(versión anterior)»', async ({ browser }) => {
  const e = await escenario(browser)
  const a = await alumno(browser, e, 'Reporta')
  const page = a.page
  await misTareas(page)
  await tarjetaDelAlumno(page, e).getByRole('button', { name: 'Empezar tarea' }).click()
  await page.getByRole('dialog', { name: CUESTIONARIO_A_PANTALLA.etiqueta }).getByRole('button', { name: REPORTAR.abrir }).click({ timeout: 60_000 })
  const texto = `eqc12 la pregunta está mal ${suf}`
  await page.getByRole('textbox', { name: ETIQUETAS_ACCESIBLES.descripcionDelProblema, exact: true }).fill(texto)
  await page.getByRole('button', { name: 'Enviar reporte', exact: true }).click()
  await expect(page.getByText('Gracias. Quedó registrado.')).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: REPORTAR.cerrar, exact: true }).first().click()
  for (let i = 0; i < 3; i++) await responderUna(page)
  await expect(page.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 60_000 })

  const [{ questions }] = (await sql`SELECT questions FROM teacher_quizzes WHERE id = ${e.quizId}`) as { questions: Record<string, unknown>[] }[]
  const corregida = { ...questions[0], question: '¿Cuánto da 1 + 1?' }
  const r = await e.docente.request.patch(`/api/teacher/quizzes/${e.quizId}`, { data: { questions: [corregida, questions[1], questions[2]], strategy: 'copy' }, timeout: 90_000 })
  expect(r.ok(), `${r.status()} ${await r.text()}`).toBe(true)
  const [viejo] = (await sql`SELECT title FROM teacher_quizzes WHERE id = ${e.quizId}`) as { title: string }[]
  expect(viejo.title).toBe(`${e.titulo} ${MIS_TAREAS.versionAnterior}`)

  const reportes = (await sql`SELECT id, to_jsonb(f) ->> 'teacher_quiz_id' AS tq, to_jsonb(f) ->> 'assignment_id' AS asig FROM feedback_reports f WHERE user_id = ${a.id}`) as { id: number; tq: string | null; asig: string | null }[]
  expect(reportes).toHaveLength(1)
  console.log(`[eqc12 i] reporte ${JSON.stringify(reportes[0])} (original ${e.quizId}, asignación ${e.tareaId})`)
  expect(Number(reportes[0].tq)).toBe(e.quizId)
  // Lo resuelve el admin; acá se hace lo mismo que `cambiarEstadoDeReporte`.
  await sql`UPDATE feedback_reports SET status = 'resuelto', resuelto_el = NOW(), aviso_visto_el = NULL, respuesta = NULL, respondido_por = NULL WHERE id = ${reportes[0].id}`

  const despues = await a.contexto.newPage()
  await misTareas(despues)
  const aviso = despues.getByText(/^Gracias por avisarnos\./)
  await expect(aviso).toBeVisible({ timeout: 60_000 })
  console.log(`[eqc12 i] aviso: ${await aviso.innerText()}`)
  expect(await aviso.innerText()).toContain(AVISO_DE_REPORTE.uno('X', e.titulo).split('sobre')[1])
  await expect(despues.locator('body')).not.toContainText(/versi[oó]n anterior/i)

  await despues.getByRole('button', { name: /^Avisos/ }).click()
  await expect(despues.getByText('Tu reporte se resolvió').first()).toBeVisible({ timeout: 30_000 })
  await expect(despues.locator('body')).not.toContainText(/versi[oó]n anterior/i)

  await despues.goto(`/reportes/${reportes[0].id}`, { timeout: 90_000 })
  await expect(contenido(despues)).toContainText(texto, { timeout: 60_000 })
  console.log(`[eqc12 i] /reportes: ${(await contenido(despues).innerText()).replace(/\s+/g, ' ')}`)
  await expect(contenido(despues)).toContainText(e.titulo)
  await expect(despues.locator('body')).not.toContainText(/versi[oó]n anterior/i)
})
