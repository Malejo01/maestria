/**
 * EQC8 · Del lado de la docente, contra la base de verdad (las consultas nuevas solo estaban probadas con dobles).
 *
 *   1. «Para hoy» avisa de la tarea que venció y no entregaron, y «Ver quién» los lista (EQC8.2).
 *   2. «Ya lo superó» marca el error de su materia y no el de la otra (EQC8.4).
 *   3. «Apagar los links» apaga los de todos los grupos de la alumna con esa docente, y no los de otra (EQC8.4).
 *   4. La fecha de examen borrada no vuelve, y la de la otra materia sigue (EQC8.1).
 *   5. Bajo un tema, de dónde sale: diagnóstico, tareas y práctica (EQC8.3).
 *   6. «Sumarme a otro grupo» desde una lista que quedó de otra persona no suma a quien está ahora (EQC6.7).
 *
 * Sin IA ni mails: las entregas y los errores se escriben en la base. Cada caso arma lo suyo y el afterEach lo borra.
 * Sin trazas ni capturas: el caso 3 maneja links con token.
 *
 *   E2E_BASE=http://localhost:3400 npx playwright test e2e/eqc8-docente.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'
import { AGREGAR_ALUMNO, FICHA_PREPARACION, FICHA_ALUMNO, LINK_PERSONAL, PAGINA_DEL_GRUPO } from '../lib/textos'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

let sql: Sql
let suf = ''
let docentes: string[] = []
let alumnos: string[] = []
let contextos: BrowserContext[] = []

test.beforeEach(async () => {
  test.setTimeout(240_000)
  sql = await sqlDeStaging()
  suf = Date.now().toString(36)
  docentes = []
  alumnos = []
  contextos = []
})

test.afterEach(async () => {
  for (const c of contextos) await c.close().catch(() => {})
  // Los invitados primero: uno que está en los grupos de dos docentes se borra una sola vez.
  for (const id of docentes) await borrarTodo(sql, id, alumnos)
})

async function contextoNuevo(browser: Browser, ancho = 1280) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(c)
  await sinPrimeraVez(c)
  return c
}

async function docenteNueva(browser: Browser, letra: string) {
  const id = `eqc8-doc${letra}-${suf}`
  await crearDocente(sql, { id, nombre: `eqc8 Docente Prueba ${letra}`, modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(id)
  const page = await (await contextoNuevo(browser)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (boton) => {
    await boton.click()
  })
  await entrarConId(page, id)
  return { id, page }
}

async function pedir<T>(page: Page, ruta: string, data: object): Promise<T> {
  const r = await page.request.post(ruta, { data, timeout: 90_000 })
  expect(r.ok(), `${ruta}: ${r.status()} ${await r.text()}`).toBe(true)
  return (await r.json()) as T
}

interface Grupo {
  id: number
  codigo: string
  programaId: number
  materia: string
}

async function grupoNuevo(page: Page, nombre: string): Promise<Grupo> {
  const materia = `eqc8 ${nombre} ${suf}`
  const { program } = await pedir<{ program: { id: number } }>(page, '/api/teacher/programs', {
    subjectName: materia,
    units: [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Sumas' }] }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: program.id, name: `eqc8 Grupo ${nombre} ${suf}` })
  return { id: classroom.id, codigo: classroom.join_code, programaId: program.id, materia }
}

async function tarea(page: Page, grupo: Grupo, titulo: string) {
  const preguntas = [1, 2].map((n) => ({ id: `eqc8-q${n}-${titulo.length}-${suf}`, topic: 't1', topicName: 'Sumas', type: 'multiple_choice', question: `¿Cuánto es ${n} + ${n}?`, options: [`${n * 2}`, `${n * 2 + 1}`, `${n * 2 + 2}`, `${n * 2 + 3}`], correctAnswer: 0, explanation: 'Se suman.' }))
  const { quiz } = await pedir<{ quiz: { id: number } }>(page, '/api/teacher/quizzes', {
    teacherProgramId: grupo.programaId, title: titulo, subjectName: grupo.materia, mode: 'practico', status: 'saved', selectedTopics: [{ id: 't1', name: 'Sumas' }], questionCount: preguntas.length, questions: preguntas,
  })
  await pedir(page, `/api/teacher/classrooms/${grupo.id}/assignments`, { teacherQuizId: quiz.id })
  const [fila] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${grupo.id} AND teacher_quiz_id = ${quiz.id}`) as { id: number }[]
  return { id: fila.id, quizId: quiz.id, titulo }
}

/** Un invitado entra por el código. Con `contexto`, es el mismo que ya estaba (suma otro grupo). */
async function unir(browser: Browser, grupo: Grupo, nombre: string, contexto?: BrowserContext) {
  const c = contexto ?? (await contextoNuevo(browser, 390))
  const r = await c.request.post('/api/classrooms/join', { data: { code: grupo.codigo, displayName: nombre }, timeout: 90_000 })
  expect(r.ok(), `unir ${nombre}: ${r.status()} ${await r.text()}`).toBe(true)
  const { id } = (await (await c.request.get('/api/student/viewer', { timeout: 90_000 })).json()) as { id: string }
  if (!alumnos.includes(id)) alumnos.push(id)
  return { id, nombre, contexto: c }
}

/** Una entrega escrita en la base: `aciertos` de `total` respuestas de `tema`. */
async function entrega(userId: string, grupo: Grupo, asignacionId: number | null, tema: string, aciertos: number, total: number) {
  const nota = Number(((aciertos / total) * 10).toFixed(2))
  const [a] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, ungraded_answers, score, passed, classroom_id, assignment_id, attempt_number, completed_at)
    VALUES (${userId}, ${`classroom-${grupo.id}`}, 'practico', ${[tema]}, ${total}, ${aciertos}, ${total - aciertos}, 0, ${nota}, ${nota >= 6}, ${grupo.id}, ${asignacionId}, ${asignacionId === null ? null : 1}, NOW())
    RETURNING id
  `) as { id: number }[]
  for (let i = 0; i < total; i++) {
    await sql`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, topic_name, question_text, is_correct, question_type)
      VALUES (${a.id}, ${i}, ${`eqc8-r${a.id}-${i}`}, ${tema}, 'Pregunta de prueba', ${i < aciertos}, 'multiple_choice')
    `
  }
}

test('1 · «Para hoy» avisa de la tarea vencida, «Ver quién» los lista, y con todas las entregas se va', async ({ browser }) => {
  const docente = await docenteNueva(browser, 'A')
  const grupo = await grupoNuevo(docente.page, 'Vencidas')
  const t = await tarea(docente.page, grupo, `eqc8 Fracciones ${suf}`)
  const entrego = await unir(browser, grupo, `eqc8 Entrego ${suf}`)
  const debeUno = await unir(browser, grupo, `eqc8 Debe Uno ${suf}`)
  const debeDos = await unir(browser, grupo, `eqc8 Debe Dos ${suf}`)
  await sql`UPDATE classroom_members SET joined_at = NOW() - INTERVAL '5 days' WHERE classroom_id = ${grupo.id}`
  await sql`UPDATE classroom_assignments SET opens_at = NOW() - INTERVAL '4 days', due_at = NOW() - INTERVAL '2 days' WHERE id = ${t.id}`
  await entrega(entrego.id, grupo, t.id, 'Sumas', 2, 2)
  const tarde = await unir(browser, grupo, `eqc8 Tarde ${suf}`)

  const dia = new Intl.DateTimeFormat('es-AR', { weekday: 'long', timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(Date.now() - 2 * 86_400_000))
  const frase = `2 no entregaron «${t.titulo}», que venció el ${dia}.`
  await docente.page.goto('/teacher', { timeout: 90_000 })
  await expect(contenido(docente.page).getByText(frase)).toBeVisible({ timeout: 60_000 })
  await contenido(docente.page).getByRole('link', { name: `Ver quién no entregó «${t.titulo}»` }).click()
  const lista = contenido(docente.page).locator(`[data-quien-falta-de="${t.id}"] [data-quien-falta-lista] > li`)
  await expect(lista).toHaveCount(3, { timeout: 60_000 })
  const textos = await lista.allInnerTexts()
  expect(textos.slice(0, 2).join(' | '), 'primero los dos que deben').toContain(debeUno.nombre)
  expect(textos.slice(0, 2).join(' | ')).toContain(debeDos.nombre)
  expect(textos.slice(0, 2).join(' | ')).not.toContain(PAGINA_DEL_GRUPO.tareas.entroDespues)
  expect(textos[2], 'al final, quien entró después, con su marca').toContain(tarde.nombre)
  expect(textos[2]).toContain(PAGINA_DEL_GRUPO.tareas.entroDespues)

  for (const a of [debeUno, debeDos]) await entrega(a.id, grupo, t.id, 'Sumas', 1, 2)
  const vencidas = async () => ((await (await docente.page.request.get('/api/teacher/esta-semana', { timeout: 90_000 })).json()) as { vencidas?: { id: number }[] }).vencidas ?? []
  const releer = async () => {
    await docente.page.goto('/teacher', { timeout: 90_000 })
    await docente.page.waitForLoadState('networkidle').catch(() => {})
    await expect(contenido(docente.page).getByRole('heading', { level: 1 }).first()).toBeVisible({ timeout: 60_000 })
  }
  expect(await vencidas(), 'entregaron todos (quien entró después no cuenta): no viene como vencida').toEqual([])
  await releer()
  await expect(contenido(docente.page).getByText(/no entreg(ó|aron)/), 'entregaron todos: el aviso se va').toHaveCount(0)

  // Una práctica retirada con «Deshacer»: con una entrega queda cerrada (no se borra), y no «venció».
  const practica = await tarea(docente.page, grupo, `eqc8 Práctica retirada ${suf}`)
  const [reparto] = (await sql`INSERT INTO repartos_de_practica (teacher_id, classroom_id) VALUES (${docente.id}, ${grupo.id}) RETURNING id`) as { id: number }[]
  await sql`
    INSERT INTO reparto_practicas (reparto_id, titulo, plan, user_ids, teacher_quiz_id, assignment_id, asignada_el)
    VALUES (${reparto.id}, ${practica.titulo}, '{}'::jsonb, ${[entrego.id, debeUno.id, debeDos.id]}, ${practica.quizId}, ${practica.id}, NOW())
  `
  await entrega(entrego.id, grupo, practica.id, 'Sumas', 2, 2)
  await pedir(docente.page, `/api/teacher/grupos/${grupo.id}/reparto/${reparto.id}/deshacer`, {})
  const [cerrada] = (await sql`SELECT due_at <= NOW() AS ya FROM classroom_assignments WHERE id = ${practica.id}`) as { ya: boolean | null }[]
  expect(cerrada?.ya, 'el «Deshacer» la dejó cerrada').toBe(true)
  expect(await vencidas(), 'la retirada no viene como vencida').toEqual([])
  await releer()
  await expect(contenido(docente.page).getByText(/no entreg(ó|aron)/)).toHaveCount(0)
})

test('2 · el mismo error en dos materias: «Ya lo superó» marca solo la suya', async ({ browser }) => {
  const docente = await docenteNueva(browser, 'A')
  const mate = await grupoNuevo(docente.page, 'Matemática')
  const lengua = await grupoNuevo(docente.page, 'Lengua')
  const ana = await unir(browser, mate, `eqc8 Ana ${suf}`)
  await unir(browser, lengua, ana.nombre, ana.contexto)
  for (const g of [mate, lengua]) {
    // LS279: la ficha muestra un error solo si hay una respuesta de ese tema en un grupo de la docente.
    await entrega(ana.id, g, null, 'Sumas', 1, 2)
    await sql`
      INSERT INTO student_misconceptions (user_id, subject, topic_id, topic_name, misconception_type, tip)
      VALUES (${ana.id}, ${g.materia}, 't1', 'Sumas', 'Suma los denominadores', 'Pista de prueba')
    `
  }
  await docente.page.goto(`/teacher/alumnos/${encodeURIComponent(ana.id)}`, { timeout: 90_000 })
  const filas = contenido(docente.page).locator('[data-error-del-alumno]')
  await expect(filas).toHaveCount(2, { timeout: 60_000 })
  await expect(filas.filter({ hasText: mate.materia })).toHaveCount(1)
  await expect(filas.filter({ hasText: lengua.materia })).toHaveCount(1)

  const segunda = filas.nth(1)
  const materiaDeLaSegunda = (await segunda.innerText()).includes(lengua.materia) ? lengua.materia : mate.materia
  const otra = materiaDeLaSegunda === lengua.materia ? mate.materia : lengua.materia
  await segunda.getByRole('button', { name: FICHA_ALUMNO.errores.marcarEtiqueta(`Sumas, ${materiaDeLaSegunda}`) }).click()
  await expect(segunda).toHaveAttribute('data-superado', 'true', { timeout: 60_000 })
  await expect(filas.filter({ hasText: otra })).not.toHaveAttribute('data-superado', 'true')
  await expect
    .poll(async () => (await sql`SELECT subject, resolved FROM student_misconceptions WHERE user_id = ${ana.id} ORDER BY subject`) as unknown[], { timeout: 30_000 })
    .toEqual([mate.materia, lengua.materia].sort().map((m) => ({ subject: m, resolved: m === materiaDeLaSegunda })))
})

test('3 · «Apagar los links» apaga los de los dos grupos y no el de otra docente', async ({ browser }) => {
  const docente = await docenteNueva(browser, 'A')
  const otra = await docenteNueva(browser, 'B')
  const mate = await grupoNuevo(docente.page, 'Matemática')
  const lengua = await grupoNuevo(docente.page, 'Lengua')
  const ajeno = await grupoNuevo(otra.page, 'Ajeno')
  const ana = await unir(browser, mate, `eqc8 Ana ${suf}`)
  await unir(browser, lengua, ana.nombre, ana.contexto)
  await unir(browser, ajeno, ana.nombre, ana.contexto)

  const link = async (page: Page, grupo: Grupo) => (await pedir<{ token: string }>(page, '/api/teacher/links-personales', { classroomId: grupo.id, userId: ana.id })).token
  const tokens = [await link(docente.page, mate), await link(docente.page, lengua), await link(otra.page, ajeno)]
  /** Abre el link en un contexto limpio. Los errores no llevan la dirección: tiene el token. */
  const abrir = async (token: string) => {
    const limpio = await contextoNuevo(browser, 390)
    let status = 0
    try {
      status = (await limpio.request.get(`/aula/p/${token}`, { maxRedirects: 0, timeout: 90_000 })).status()
    } catch {
      throw new Error('no se pudo abrir el link personal (la dirección se omite)')
    }
    const viewer = await limpio.request.get('/api/student/viewer', { timeout: 90_000 })
    const quien = viewer.ok() ? ((await viewer.json()) as { id?: string }).id : undefined
    await limpio.close()
    return { status, entra: quien === ana.id }
  }
  for (const [i, token] of tokens.entries()) expect(await abrir(token), `antes de apagar, el link ${i + 1} entra`).toEqual({ status: 303, entra: true })

  const ficha = docente.page
  await ficha.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await ficha.goto(`/teacher/alumnos/${encodeURIComponent(ana.id)}`, { timeout: 90_000 })
  const bloque = contenido(ficha).locator('[data-link-personal]')
  await bloque.getByRole('button', { name: LINK_PERSONAL.copiar(ana.nombre) }).click()
  await bloque.getByRole('button', { name: LINK_PERSONAL.apagar(ana.nombre) }).click({ timeout: 60_000 })
  await ficha.getByRole('alertdialog').getByRole('button', { name: LINK_PERSONAL.apagarConfirmar }).click()
  await expect(bloque.getByRole('status')).toContainText(LINK_PERSONAL.apagados, { timeout: 60_000 })

  expect(await abrir(tokens[0]), 'el de Matemática quedó apagado').toEqual({ status: 404, entra: false })
  expect(await abrir(tokens[1]), 'el de Lengua quedó apagado').toEqual({ status: 404, entra: false })
  expect(await abrir(tokens[2]), 'el de la otra docente sigue').toEqual({ status: 303, entra: true })
  const vivos = (await sql`
    SELECT c.teacher_id, COUNT(*) FILTER (WHERE l.revocado_el IS NULL)::int AS vivos
    FROM links_personales l JOIN classroom_members m ON m.id = l.member_id JOIN classrooms c ON c.id = m.classroom_id
    WHERE m.user_id = ${ana.id} GROUP BY c.teacher_id ORDER BY c.teacher_id
  `) as { teacher_id: string; vivos: number }[]
  expect(vivos).toEqual([{ teacher_id: docente.id, vivos: 0 }, { teacher_id: otra.id, vivos: 1 }])
})

test('4 · la fecha de examen borrada no vuelve, y la de la otra materia sigue', async ({ browser }) => {
  const docente = await docenteNueva(browser, 'A')
  const mate = await grupoNuevo(docente.page, 'Matemática')
  const lengua = await grupoNuevo(docente.page, 'Lengua')
  const ana = await unir(browser, mate, `eqc8 Ana ${suf}`)
  await unir(browser, lengua, ana.nombre, ana.contexto)
  const en = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10)
  const deMate = en(20)
  const deLengua = en(40)
  for (const [g, fecha] of [[mate, deMate], [lengua, deLengua]] as const) {
    const r = await docente.page.request.patch(`/api/teacher/alumnos/${encodeURIComponent(ana.id)}`, { data: { classroomId: g.id, preparacion: { tipo: 'mesa', otro: '', fecha } }, timeout: 90_000 })
    expect(r.ok(), await r.text()).toBe(true)
  }
  // La fecha vieja de la ficha pedagógica, de Matemática: la que antes volvía.
  await sql`INSERT INTO fichas_alumno (teacher_id, user_id, materia_id, fecha_examen) VALUES (${docente.id}, ${ana.id}, ${mate.programaId}, ${deMate})`

  const ruta = `/teacher/alumnos/${encodeURIComponent(ana.id)}`
  await docente.page.goto(ruta, { timeout: 90_000 })
  const fechaDe = (g: Grupo) => contenido(docente.page).getByRole('form', { name: g.materia }).getByLabel(AGREGAR_ALUMNO.fecha.etiqueta, { exact: true })
  await expect(fechaDe(mate)).toHaveValue(deMate, { timeout: 60_000 })
  await expect(fechaDe(lengua)).toHaveValue(deLengua)
  await docente.page.waitForLoadState('networkidle').catch(() => {})
  await fechaDe(mate).fill('')
  const formulario = contenido(docente.page).getByRole('form', { name: mate.materia })
  await formulario.getByRole('button', { name: FICHA_PREPARACION.guardarEste }).click()
  await expect(formulario.getByText(FICHA_PREPARACION.guardado, { exact: true })).toBeVisible({ timeout: 60_000 })

  await docente.page.reload({ timeout: 90_000 })
  await expect(fechaDe(lengua)).toHaveValue(deLengua, { timeout: 60_000 })
  await docente.page.waitForLoadState('networkidle').catch(() => {})
  await expect(fechaDe(mate), 'la fecha borrada no vuelve').toHaveValue('')
  const miembros = (await sql`SELECT classroom_id, fecha_examen::text AS fecha FROM classroom_members WHERE user_id = ${ana.id} ORDER BY classroom_id`) as { classroom_id: number; fecha: string | null }[]
  expect(miembros).toEqual([{ classroom_id: mate.id, fecha: null }, { classroom_id: lengua.id, fecha: deLengua }])
  const [ficha] = (await sql`SELECT fecha_examen::text AS fecha FROM fichas_alumno WHERE teacher_id = ${docente.id} AND user_id = ${ana.id}`) as { fecha: string | null }[]
  expect(ficha.fecha, 'también se borró la de la ficha pedagógica').toBeNull()
})

test('5 · bajo el tema, de dónde sale: diagnóstico, tareas y práctica', async ({ browser }) => {
  const docente = await docenteNueva(browser, 'A')
  const grupo = await grupoNuevo(docente.page, 'Fuentes')
  const comun = await tarea(docente.page, grupo, `eqc8 Tarea ${suf}`)
  const diagnostico = await tarea(docente.page, grupo, `eqc8 Diagnóstico inicial ${suf}`)
  await sql`UPDATE teacher_quizzes SET tipo = 'diagnostico' WHERE id = ${diagnostico.quizId}`
  const ana = await unir(browser, grupo, `eqc8 Ana ${suf}`)
  const tema = 'Sumas'
  await entrega(ana.id, grupo, diagnostico.id, tema, 1, 2)
  await entrega(ana.id, grupo, comun.id, tema, 2, 3)
  await entrega(ana.id, grupo, null, tema, 3, 4)

  const [cuentas] = (await sql`
    SELECT
      COUNT(*) FILTER (WHERE t.assignment_id IS NOT NULL AND q.tipo = 'diagnostico' AND r.is_correct)::int AS dc,
      COUNT(*) FILTER (WHERE t.assignment_id IS NOT NULL AND q.tipo = 'diagnostico')::int AS dn,
      COUNT(*) FILTER (WHERE t.assignment_id IS NOT NULL AND COALESCE(q.tipo, 'tarea') <> 'diagnostico' AND r.is_correct)::int AS tc,
      COUNT(*) FILTER (WHERE t.assignment_id IS NOT NULL AND COALESCE(q.tipo, 'tarea') <> 'diagnostico')::int AS tn,
      COUNT(*) FILTER (WHERE t.assignment_id IS NULL AND r.is_correct)::int AS pc,
      COUNT(*) FILTER (WHERE t.assignment_id IS NULL)::int AS pn
    FROM quiz_attempts t
    JOIN quiz_answers r ON r.quiz_attempt_id = t.id
    LEFT JOIN classroom_assignments a ON a.id = t.assignment_id
    LEFT JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
    WHERE t.user_id = ${ana.id} AND r.topic_name = ${tema}
  `) as { dc: number; dn: number; tc: number; tn: number; pc: number; pn: number }[]
  expect(cuentas).toEqual({ dc: 1, dn: 2, tc: 2, tn: 3, pc: 3, pn: 4 })

  await docente.page.goto(`/teacher/alumnos/${encodeURIComponent(ana.id)}`, { timeout: 90_000 })
  const origen = contenido(docente.page).locator('[data-de-donde-sale]')
  await expect(origen).toHaveCount(1, { timeout: 60_000 })
  await expect(origen.locator('[aria-hidden="true"]')).toHaveText(`Diagnóstico ${cuentas.dc} de ${cuentas.dn} · Tareas ${cuentas.tc} de ${cuentas.tn} · Práctica ${cuentas.pc} de ${cuentas.pn}`)
})

test('6 · «Sumarme a otro grupo» desde la lista de Ana, con la sesión de Beto: Beto no queda en el grupo', async ({ browser }) => {
  const docente = await docenteNueva(browser, 'A')
  const primero = await grupoNuevo(docente.page, 'Primero')
  const segundo = await grupoNuevo(docente.page, 'Segundo')
  await tarea(docente.page, primero, `eqc8 Tarea ${suf}`)
  const celular = await contextoNuevo(browser, 390)
  const ana = await unir(browser, primero, `eqc8 Ana ${suf}`, celular)
  const vieja = await celular.newPage()
  await vieja.goto('/aulas', { timeout: 90_000 })
  const codigo = contenido(vieja).getByLabel(/^Sumarme a otro (grupo|curso) con un código$/)
  await expect(codigo).toBeVisible({ timeout: 60_000 })
  await vieja.waitForLoadState('networkidle').catch(() => {})

  const otra = await celular.newPage()
  await otra.goto(`/aula/${primero.codigo}`, { timeout: 90_000 })
  await contenido(otra).getByRole('button', { name: `¿No sos ${ana.nombre}? Entrar con otro nombre` }).click()
  await otra.getByRole('alertdialog').getByRole('button', { name: 'Entrar con otro nombre', exact: true }).click()
  const beto = `eqc8 Beto ${suf}`
  await contenido(otra).getByLabel('¿Cómo te llamás?', { exact: true }).fill(beto)
  await contenido(otra).getByRole('button', { name: 'Entrar al curso' }).click()
  await otra.waitForURL(/\/aulas/, { timeout: 60_000 })
  const { id: betoId } = (await (await celular.request.get('/api/student/viewer')).json()) as { id: string }
  alumnos.push(betoId)
  expect(betoId).not.toBe(ana.id)

  const rechazo = vieja.waitForResponse((r) => r.url().includes('/api/classrooms/join'), { timeout: 60_000 })
  await codigo.fill(segundo.codigo)
  await contenido(vieja).getByRole('button', { name: /^Entrar al (grupo|curso)$/ }).click()
  expect((await rechazo).status()).toBe(409)
  await expect(contenido(vieja).getByText(beto).first(), 'la pantalla se recargó con quien está ahora').toBeVisible({ timeout: 60_000 })
  const miembros = (await sql`SELECT user_id FROM classroom_members WHERE classroom_id = ${segundo.id}`) as unknown[]
  expect(miembros, 'ni Beto ni Ana quedaron en el segundo grupo').toEqual([])
})
