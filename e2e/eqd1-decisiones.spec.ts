/**
 * EQD1 · Las decisiones F3, F5 y F6 en pantalla, más el Escape del aviso de práctica a medias, a 390 y 1280.
 * Sin IA: todo sembrado por SQL (nunca por entrega).
 *
 *   E2E_BASE=http://localhost:3400 npx playwright test e2e/eqd1-decisiones.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { armarBorrador, claveDeBorrador, serializarBorrador } from '../lib/borrador-cuestionario'
import { AGREGAR_ALUMNO, CUESTIONARIO_EMPEZADO as E, MI_PROGRESO } from '../lib/textos'
import type { Answer, Question, QuizConfig } from '../lib/types'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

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
  for (const id of alumnos) {
    await sql`DELETE FROM student_misconceptions WHERE user_id = ${id}`
    await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${id}`
    await sql`DELETE FROM quiz_attempts WHERE user_id = ${id}`
    await sql`DELETE FROM teacher_programs WHERE user_id = ${id}`
  }
  for (const id of docentes) await borrarTodo(sql, id, alumnos)
  for (const id of alumnos) await sql`DELETE FROM users WHERE id = ${id}`
})

async function contextoNuevo(browser: Browser, ancho: number) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: ancho < 800 ? 844 : 800 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(c)
  await sinPrimeraVez(c)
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
const captura = (page: Page, nombre: string) => page.screenshot({ path: `${carpetaDeCapturas('eqd')}/${nombre}.png` })

async function docenteNuevo(browser: Browser, ancho: number) {
  const id = `eqd1-doc-${suf}`
  await crearDocente(sql, { id, nombre: 'eqd1 Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(id)
  const page = await (await contextoNuevo(browser, ancho)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => { await b.click() })
  await entrarConId(page, id)
  return { id, page }
}

const temasDe = (nombres: string[]) => nombres.map((name, i) => ({ id: `t${i + 1}`, name }))
async function materia(docente: Page, nombre: string, temas: string[]) {
  const { program } = await pedir<{ program: { id: number } }>(docente, '/api/teacher/programs', {
    subjectName: nombre,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temasDe(temas) }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })
  return program.id
}
async function grupo(docente: Page, nombreMateria: string, temas: string[]) {
  const programaId = await materia(docente, nombreMateria, temas)
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(docente, '/api/teacher/classrooms', { teacherProgramId: programaId, name: `${nombreMateria} curso` })
  return { materia: nombreMateria, programaId, grupoId: classroom.id, codigo: classroom.join_code }
}
type Grupo = Awaited<ReturnType<typeof grupo>>

async function alumna(browser: Browser, apodo: string, ancho: number) {
  const id = `eqd1-al-${apodo.toLowerCase()}-${suf}`
  const nombre = `eqd1 ${apodo} ${suf}`
  const contexto = await contextoNuevo(browser, ancho)
  const page = await contexto.newPage()
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, nivel, grado, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, 'ALUMNO', true, 'Secundario', '3° año', NOW(), NOW())`
  alumnos.push(id)
  await entrarConId(page, id)
  return { id, nombre, contexto, page }
}
async function unir(a: { contexto: BrowserContext; nombre: string }, g: Grupo) {
  const r = await a.contexto.request.post('/api/classrooms/join', { data: { code: g.codigo, displayName: a.nombre }, timeout: 90_000 })
  expect(r.ok(), `unir: ${r.status()} ${await r.text()}`).toBe(true)
}

/** Un intento ya entregado de un tema: `bien` de `total`. Con `grupo` null es una práctica suelta. */
async function intento(userId: string, g: Grupo | null, tema: string, bien: number, total: number, extra: { materia?: string; materiaPropia?: number } = {}) {
  const [f] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, materia_personal_id)
    VALUES (${userId}, ${g?.materia ?? extra.materia ?? 'eqd1 Suelta'}, 'practico', ARRAY[${tema}], ${total}, ${bien}, ${total - bien}, ${(10 * bien) / total}, ${bien / total >= 0.6}, NOW() - interval '2 days', ${g?.grupoId ?? null}, ${extra.materiaPropia ?? null})
    RETURNING id
  `) as { id: number }[]
  for (let i = 0; i < total; i++) {
    const acierta = i < bien
    await sql`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name)
      VALUES (${f.id}, ${i}, ${`eqd1-${f.id}-${i}`}, ${`eqd1 pregunta ${i + 1}`}, 'multiple_choice', ${JSON.stringify(['Una', 'Dos'])}::jsonb, ${acierta ? 0 : 1}, 0, ${JSON.stringify({ selectedIndex: acierta ? 0 : 1 })}::jsonb, ${acierta}, 'Explicación', ${tema})
    `
  }
}

const enPantalla = async (page: Page) => (await contenido(page).innerText()).replace(/\s+/g, ' ')

for (const ancho of [390, 1280]) {
  test(`F3 · a ${ancho}: la alumna lee «A reforzar» en Mi progreso, nunca «Flojo»; la docente sigue leyendo «Flojo»`, async ({ browser }) => {
    const d = await docenteNuevo(browser, ancho)
    const g = await grupo(d.page, `eqd1 Mate ${suf}`, ['Funciones', 'Vectores'])
    const a = await alumna(browser, 'Tres', ancho)
    await unir(a, g)
    await intento(a.id, g, 'Funciones', 0, 3)
    // Con 3 respuestas la docente lee «Empieza flojo»; con 5 lee «Flojo».
    await intento(a.id, g, 'Vectores', 0, 5)
    const dia = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10)
    const propia = await pedir<{ id: number }>(a.page, '/api/autodidacta/materias', { nombre: `eqd1 Propia ${suf}`, fechaExamen: dia, unidades: [{ name: 'Unidad 1', topics: [{ name: 'Derivadas' }] }] })
    await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema) VALUES (${a.id}, ${propia.id}, 'practica', ${JSON.stringify([{ tema: 'Derivadas', correctas: 0, total: 3 }])}::jsonb)`
    await sql`INSERT INTO student_misconceptions (user_id, subject, topic_id, topic_name, misconception_type, tip) VALUES (${a.id}, ${g.materia}, 'funciones', 'Funciones', 'confunde dominio e imagen', 'Repasá.')`

    await ir(a.page, '/history')
    const pestana = async (nombre: string) => {
      await contenido(a.page).getByRole('tab', { name: nombre, exact: true }).click({ timeout: 90_000 })
      await expect(contenido(a.page).getByRole('tabpanel')).toBeVisible()
      await a.page.waitForTimeout(1500)
    }
    const vistas: Record<string, string> = {}

    await pestana(MI_PROGRESO.pestanas.temas)
    // 0 de 5 ya es «A reforzar»; con 0 de 3 «Por tema» todavía dice «Sin datos» (pide 5 respuestas, regla anterior a EQD1).
    const fila = (tema: string) => contenido(a.page).getByRole('listitem').filter({ hasText: tema }).first()
    await expect(fila('Vectores')).toContainText('A reforzar', { timeout: 60_000 })
    await expect(fila('Funciones')).toContainText('Sin datos')
    vistas['Por tema'] = await enPantalla(a.page)
    await captura(a.page, `f3-por-tema-${ancho}`)
    await sinViolacionesGraves(a.page, `Por tema ${ancho}`)

    await pestana(MI_PROGRESO.pestanas.materias)
    const tarjeta = contenido(a.page).getByRole('listitem').filter({ hasText: `eqd1 Propia ${suf}` }).first()
    await expect(tarjeta).toBeVisible({ timeout: 60_000 })
    await tarjeta.getByText(MI_PROGRESO.materias.verTemas).click()
    await tarjeta.getByText('Unidad 1').click()
    await expect(tarjeta.getByText('A reforzar', { exact: true }).first()).toBeVisible()
    vistas['Mis materias'] = await enPantalla(a.page)
    await sinViolacionesGraves(a.page, `Mis materias ${ancho}`)

    await pestana(MI_PROGRESO.pestanas.reforzar(1))
    vistas['Errores que se repiten'] = await enPantalla(a.page)
    await contenido(a.page).getByRole('tabpanel').getByRole('button', { name: /^Ver/ }).first().click()
    await expect(a.page.getByRole('dialog')).toBeVisible()
    vistas['Errores, el detalle'] = await a.page.getByRole('dialog').innerText()
    await a.page.keyboard.press('Escape')

    await pestana(MI_PROGRESO.pestanas.historial)
    vistas['Lo que hice'] = await enPantalla(a.page)

    for (const [donde, texto] of Object.entries(vistas)) expect.soft(texto.match(/.{0,40}floj.{0,20}/i)?.[0] ?? null, `«flojo» en ${donde}`).toBeNull()

    await ir(d.page, `/teacher/alumnos/${a.id}`)
    await expect(contenido(d.page).getByText(a.nombre).first()).toBeVisible({ timeout: 90_000 })
    await expect(contenido(d.page).getByText(/Empieza flojo · 0 de 3 bien/).first()).toBeVisible({ timeout: 60_000 })
    await expect(contenido(d.page).getByText(/Flojo/).first()).toBeVisible()
    expect(await enPantalla(d.page), 'la docente no lee el vocabulario del alumno').not.toContain('A reforzar')
  })

  test(`F5 · a ${ancho}: con plan Aula, dar de alta a un alumno suelto dice que no viene y no crea nada`, async ({ browser }) => {
    const d = await docenteNuevo(browser, ancho)
    await sql`UPDATE users SET plan_tipo = 'aula', aula_cursos = 1 WHERE id = ${d.id}`
    // Una materia sin curso: es donde un alta podría abrir uno de más.
    await materia(d.page, `eqd1 Mate ${suf}`, ['Funciones'])
    const contar = async () => (await sql`
      SELECT
        (SELECT COUNT(*) FROM classrooms WHERE teacher_id = ${d.id})::int AS cursos,
        (SELECT COUNT(*) FROM teacher_programs WHERE user_id = ${d.id})::int AS materias,
        (SELECT COUNT(*) FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id WHERE c.teacher_id = ${d.id})::int AS miembros,
        (SELECT COUNT(*) FROM classroom_invitations i JOIN classrooms c ON c.id = i.classroom_id WHERE c.teacher_id = ${d.id})::int AS invitaciones,
        (SELECT COUNT(*) FROM users WHERE name = ${`eqd1 Suelto ${suf}`})::int AS personas
    `)[0]
    const antes = await contar()

    await ir(d.page, '/teacher?seccion=alumnos&vista=alumnos')
    await contenido(d.page).getByRole('button', { name: /^(\+ Alumno|Agregar alumno)$/ }).first().click({ timeout: 90_000 })
    const dialogo = d.page.getByRole('dialog')
    await dialogo.getByRole('textbox', { name: AGREGAR_ALUMNO.nombre.etiqueta }).fill(`eqd1 Suelto ${suf}`)
    await dialogo.getByLabel(AGREGAR_ALUMNO.materia.etiqueta, { exact: true }).selectOption({ index: 0 })
    await dialogo.getByRole('button', { name: AGREGAR_ALUMNO.boton, exact: true }).click()
    await expect(dialogo.getByText('No viene con el plan Aula')).toBeVisible({ timeout: 60_000 })
    const texto = (await dialogo.innerText()).replace(/\s+/g, ' ')
    console.log(`[eqd1 F5 ${ancho}] ${texto}`)
    expect(texto, 'no cuenta lugares').not.toMatch(/\d+ de \d+ alumnos|tope/i)
    await captura(d.page, `f5-plan-aula-${ancho}`)
    await sinViolacionesGraves(d.page, `límite del plan Aula ${ancho}`)
    expect(await contar(), 'no se creó nada').toEqual(antes)
  })

  test(`F6 · a ${ancho}: el nivel de un tema es por materia; con una sola no se nombra`, async ({ browser }) => {
    const d = await docenteNuevo(browser, ancho)
    const MAT = `eqd1 Mate ${suf}`
    const FIS = `eqd1 Física ${suf}`
    const mat = await grupo(d.page, MAT, ['Funciones'])
    const fis = await grupo(d.page, FIS, ['Funciones'])
    const dos = await alumna(browser, 'Dos', ancho)
    const una = await alumna(browser, 'Una', ancho)
    await unir(dos, mat)
    await unir(dos, fis)
    await unir(una, mat)
    await intento(dos.id, mat, 'Funciones', 8, 8)
    await intento(dos.id, fis, 'Funciones', 0, 5)
    await intento(una.id, mat, 'Funciones', 0, 5)

    // La ficha: dos niveles, cada uno con su materia.
    await ir(d.page, `/teacher/alumnos/${dos.id}`)
    for (const m of [MAT, FIS]) await expect(contenido(d.page).getByText(`Funciones (${m})`).first(), `ficha: ${m}`).toBeVisible({ timeout: 90_000 })
    await sinViolacionesGraves(d.page, `ficha con dos materias ${ancho}`)
    const armar = contenido(d.page).getByRole('link', { name: /Armarle una tarea/ }).first()
    const destino = new URL((await armar.getAttribute('href'))!, BASE)
    console.log(`[eqd1 F6 ${ancho}] armarle: ${destino.search} (mate ${mat.programaId}, física ${fis.programaId})`)
    expect([...destino.searchParams.values()], 'la materia floja').toContain(String(fis.programaId))
    expect([...destino.searchParams.values()]).not.toContain(String(mat.programaId))
    expect(destino.search).toContain('Funciones')

    await ir(d.page, `/teacher/alumnos/${una.id}`)
    await expect(contenido(d.page).getByText('Funciones').first()).toBeVisible({ timeout: 90_000 })
    expect(await enPantalla(d.page), 'ficha con una materia: sin paréntesis').not.toContain('Funciones (')

    // Mis alumnos.
    await ir(d.page, '/teacher?seccion=alumnos&vista=alumnos')
    const fila = (nombre: string) => contenido(d.page).getByRole('listitem').filter({ hasText: nombre }).first()
    await expect(fila(dos.nombre)).toBeVisible({ timeout: 90_000 })
    await expect.soft(fila(dos.nombre)).toContainText(`Funciones (${FIS})`)
    await expect.soft(fila(una.nombre)).toContainText('Funciones')
    await expect.soft(fila(una.nombre)).not.toContainText('Funciones (')
    console.log(`[eqd1 F6 ${ancho}] fila de dos materias: ${(await fila(dos.nombre).innerText()).replace(/\s+/g, ' ')}`)
    await fila(dos.nombre).scrollIntoViewIfNeeded()
    await captura(d.page, `f6-mis-alumnos-${ancho}`)
    await sinViolacionesGraves(d.page, `Mis alumnos ${ancho}`)

    // «Los flojos en estos temas» en una tarea de Matemática.
    const preguntas = [{ id: `eqd1-q-${suf}`, topic: 't1', topicName: 'Funciones', type: 'multiple_choice', question: 'eqd1 ¿qué es una función?', options: ['Una', 'Dos', 'Tres', 'Cuatro'], correctAnswer: 0, explanation: 'Sí.' }]
    const titulo = `eqd1 Tarea ${suf}`
    await pedir(d.page, '/api/teacher/quizzes', { teacherProgramId: mat.programaId, title: titulo, subjectName: MAT, mode: 'practico', status: 'saved', selectedTopics: temasDe(['Funciones']), questionCount: 1, questions: preguntas })
    await ir(d.page, '/teacher?seccion=tareas')
    await contenido(d.page).getByRole('listitem').filter({ hasText: titulo }).first().getByRole('button', { name: /^Mandar a mi/ }).click({ timeout: 90_000 })
    const mandar = d.page.getByRole('dialog', { name: 'Mandar la tarea' })
    await mandar.getByLabel('Elegir alumnos', { exact: true }).check({ timeout: 60_000 })
    await mandar.getByRole('button', { name: 'Elegir a los que andan flojos en estos temas' }).click({ timeout: 60_000 })
    await expect(mandar.getByRole('checkbox', { name: `Mandarle la tarea a ${una.nombre}` })).toBeChecked()
    await expect(mandar.getByRole('checkbox', { name: `Mandarle la tarea a ${dos.nombre}` }), 'flojo en Física no cuenta para Matemática').not.toBeChecked()
    await d.page.keyboard.press('Escape')

    // El informe a la familia.
    const informeDe = async (userId: string) => {
      await ir(d.page, `/teacher/alumnos/${userId}`)
      await contenido(d.page).getByRole('button', { name: 'Compartir informe' }).click({ timeout: 90_000 })
      const dialogo = d.page.getByRole('dialog')
      await dialogo.getByRole('button', { name: 'Armar el link' }).click({ timeout: 60_000 })
      const parrafo = dialogo.getByText(/\/informe\/[A-Za-z0-9_-]{20,}/).first()
      await expect(parrafo).toBeVisible({ timeout: 60_000 })
      const ruta = new URL((await parrafo.innerText()).trim()).pathname
      const familia = await contextoNuevo(browser, ancho)
      const page = await familia.newPage()
      await ir(page, ruta)
      return page
    }
    const conDos = await informeDe(dos.id)
    const titulos = conDos.getByRole('heading', { level: 2 })
    await expect(conDos.getByRole('heading', { level: 2, name: MAT, exact: true })).toBeVisible({ timeout: 60_000 })
    await expect(conDos.getByRole('heading', { level: 2, name: FIS, exact: true })).toBeVisible()
    console.log(`[eqd1 F6 ${ancho}] informe con dos, h2: ${JSON.stringify(await titulos.allInnerTexts())}; h3: ${JSON.stringify(await conDos.getByRole('heading', { level: 3 }).allInnerTexts())}`)
    await captura(conDos, `f6-informe-${ancho}`)
    await sinViolacionesGraves(conDos, `informe con dos materias ${ancho}`)
    const conUna = await informeDe(una.id)
    await expect(conUna.getByRole('heading', { level: 2, name: 'Lo que ya domina' })).toBeVisible({ timeout: 60_000 })
    await expect(conUna.getByRole('heading', { level: 2, name: MAT, exact: true })).toHaveCount(0)
    await expect(conUna.getByRole('heading', { level: 3 })).toHaveCount(0)
    console.log(`[eqd1 F6 ${ancho}] informe con una, h2: ${JSON.stringify(await conUna.getByRole('heading', { level: 2 }).allInnerTexts())}`)
  })

  test(`Escape · a ${ancho}: cierra el aviso de práctica a medias; con la confirmación abierta, solo la confirmación`, async ({ browser }) => {
    const a = await alumna(browser, 'Escape', ancho)
    await intento(a.id, null, 'Potencias', 0, 3)
    const pedidos: string[] = []
    await a.contexto.route('**/api/generate-quiz', async (ruta) => {
      pedidos.push('generate')
      await ruta.fulfill({ status: 503, json: { error: 'eqd1: sin IA' } })
    })
    const config = { subject: 'eqd1 Historia', subjectName: 'eqd1 Historia', topics: [], mode: 'practico', questionCount: 2 } as unknown as QuizConfig
    const p = (id: string) => ({ id, type: 'multiple_choice', topic: 't1', topicName: 'T', question: `eqd1 vieja ${id}`, explanation: '', options: ['uno', 'dos'], correctAnswer: 0 }) as unknown as Question
    const respondida = { type: 'multiple_choice', questionId: 'a1', questionText: 'eqd1 vieja a1', options: ['uno', 'dos'], selectedAnswer: 0, correctAnswer: 0, isCorrect: true, topic: 't1', topicName: 'T' } as unknown as Answer
    const b = armarBorrador({ config, questions: [p('a1'), p('a2')], answers: [respondida], currentIndex: 1, startedAt: new Date().toISOString() }, { ahora: new Date() })!
    const clave = claveDeBorrador(a.id, b.id)

    await ir(a.page, '/history')
    await a.page.evaluate(([k, v]) => localStorage.setItem(k, v), [clave, serializarBorrador(b)])
    const guardado = await a.page.evaluate((k) => localStorage.getItem(k), clave)
    await contenido(a.page).getByRole('tab', { name: MI_PROGRESO.pestanas.temas, exact: true }).click({ timeout: 90_000 })
    const practicar = contenido(a.page).getByRole('listitem').filter({ hasText: 'Potencias' }).getByRole('button', { name: /practicar/i }).first()
    const aviso = a.page.getByRole('dialog', { name: E.titulo })
    const confirmacion = a.page.getByRole('dialog', { name: E.confirmar.titulo })
    const abrir = async () => {
      await practicar.click()
      await expect(aviso).toBeVisible()
    }

    // Recién abierto (el foco en la capa).
    await abrir()
    await a.page.keyboard.press('Escape')
    await expect(aviso).toHaveCount(0)
    await expect(practicar, 'el foco vuelve al botón').toBeFocused()

    // Con el foco en un botón del aviso.
    await abrir()
    await a.page.keyboard.press('Tab')
    await a.page.keyboard.press('Escape')
    await expect(aviso).toHaveCount(0)

    // Con la confirmación abierta: primero la confirmación, después el aviso.
    await abrir()
    await aviso.getByRole('button', { name: E.empezarDeNuevo, exact: true }).click()
    await expect(confirmacion).toBeVisible()
    await a.page.keyboard.press('Escape')
    await expect(confirmacion).toHaveCount(0)
    await a.page.waitForTimeout(800)
    await expect(a.page.getByTestId('retomar-cuestionario'), 'el aviso sigue').toBeVisible()
    await a.page.keyboard.press('Escape')
    await expect(aviso).toHaveCount(0)

    expect(await a.page.evaluate((k) => localStorage.getItem(k), clave), 'lo guardado no se toca').toBe(guardado)
    expect(pedidos).toEqual([])
  })
}
