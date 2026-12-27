/**
 * EQC11.1 · Una entrega terminada sin red que el servidor rechaza en el reintento de fondo se dice en Mis tareas; y EQC10.6,
 * la planilla de «Mis alumnos» en el celular. Contra la base de verdad.
 *
 * Sin IA ni mails: tareas de opción múltiple y la explicación cortada. Cada caso arma lo suyo y el afterEach lo borra.
 *
 *   E2E_BASE=http://localhost:3400 npx playwright test e2e/eqc11-entrega-rechazada.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Page, type Route } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { contenido, entrarConId, responderUna, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { ENTREGA_SIN_GUARDAR, MIS_ALUMNOS } from '../lib/textos'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

const SAVE = '**/api/quiz/save-result'
const PREGUNTAS = 2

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
  for (const id of docentes) await borrarTodo(sql, id, alumnos)
})

async function contextoNuevo(browser: Browser, ancho = 390) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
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

/** Docente, grupo y una tarea con un intento y vencimiento mañana. */
async function escenario(browser: Browser, { modalidad = 'curso' as 'curso' | 'particular', tema = 'Sumas' } = {}) {
  const docenteId = `eqc11-doc-${suf}`
  await crearDocente(sql, { id: docenteId, nombre: 'eqc11 Docente Prueba', modalidad, planPago: true, nivelPlan: 5 })
  docentes.push(docenteId)
  const page = await (await contextoNuevo(browser, 1280)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => {
    await b.click()
  })
  await entrarConId(page, docenteId)
  const materia = `eqc11 Matemática ${suf}`
  const temas = [{ id: 't1', name: tema }]
  const { program } = await pedir<{ program: { id: number } }>(page, '/api/teacher/programs', {
    subjectName: materia,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: program.id, name: `eqc11 Grupo ${suf}` })
  const titulo = `eqc11 Fracciones ${suf}`
  const preguntas = Array.from({ length: PREGUNTAS }, (_, i) => i + 1).map((n) => ({ id: `eqc11-q${n}-${suf}`, topic: 't1', topicName: tema, type: 'multiple_choice', question: `¿Cuánto es ${n} + ${n}?`, options: [`${n * 2}`, `${n * 2 + 1}`, `${n * 2 + 2}`, `${n * 2 + 3}`], correctAnswer: 0, explanation: 'Se suman.' }))
  const { quiz } = await pedir<{ quiz: { id: number } }>(page, '/api/teacher/quizzes', {
    teacherProgramId: program.id, title: titulo, subjectName: materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: PREGUNTAS, questions: preguntas,
  })
  await pedir(page, `/api/teacher/classrooms/${classroom.id}/assignments`, { teacherQuizId: quiz.id, maxAttempts: 1, dueAt: new Date(Date.now() + 86_400_000).toISOString() })
  const [fila] = (await sql`SELECT id, max_attempts FROM classroom_assignments WHERE classroom_id = ${classroom.id} AND teacher_quiz_id = ${quiz.id}`) as { id: number; max_attempts: number }[]
  expect(fila.max_attempts).toBe(1)
  return { docente: page, grupoId: classroom.id, codigo: classroom.join_code, tareaId: fila.id, titulo, materia }
}
type Escenario = Awaited<ReturnType<typeof escenario>>

async function invitado(contexto: BrowserContext, e: Escenario, nombre: string) {
  const r = await contexto.request.post('/api/classrooms/join', { data: { code: e.codigo, displayName: nombre }, timeout: 90_000 })
  expect(r.ok(), `unir: ${r.status()} ${await r.text()}`).toBe(true)
  const { id } = (await (await contexto.request.get('/api/student/viewer', { timeout: 90_000 })).json()) as { id: string }
  alumnos.push(id)
  return id
}

const claves = (page: Page, prefijo: string) => page.evaluate((p) => Object.keys(localStorage).filter((k) => k.startsWith(p)), prefijo)

/** Rinde la tarea con el guardado cortado y cierra la pestaña: el resultado queda pendiente en el navegador. */
async function terminarSinRed(contexto: BrowserContext) {
  const page = await contexto.newPage()
  let cortados = 0
  await page.route(SAVE, async (ruta) => {
    cortados += 1
    await ruta.abort('internetdisconnected')
  })
  await page.goto('/aulas', { timeout: 90_000 })
  await esperarHidratacion(page)
  await contenido(page).getByRole('button', { name: 'Empezar tarea' }).click({ timeout: 90_000 })
  for (let i = 0; i < PREGUNTAS; i++) await responderUna(page)
  await expect.poll(() => cortados, { timeout: 60_000 }).toBeGreaterThan(0)
  expect(await claves(page, 'maestria:pendiente:')).toHaveLength(1)
  await page.close()
}

const intentos = async (tareaId: number) => ((await sql`SELECT COUNT(*)::int AS n FROM quiz_attempts WHERE assignment_id = ${tareaId}`) as { n: number }[])[0].n
const vencer = (tareaId: number) => sql`UPDATE classroom_assignments SET opens_at = NOW() - INTERVAL '3 days', due_at = NOW() - INTERVAL '1 hour' WHERE id = ${tareaId}`
const aviso = (page: Page) => contenido(page).getByRole('region', { name: ENTREGA_SIN_GUARDAR.region })

/** Abre Mis tareas y espera a que el reintento de fondo termine (no queda nada pendiente). */
async function volverAMisTareas(contexto: BrowserContext) {
  const page = await contexto.newPage()
  const respuesta = page.waitForResponse((r) => r.url().includes('/api/quiz/save-result'), { timeout: 90_000 })
  await page.goto('/aulas', { timeout: 90_000 })
  const estado = (await respuesta).status()
  await expect.poll(() => claves(page, 'maestria:pendiente:'), { timeout: 30_000 }).toHaveLength(0)
  return { page, estado }
}

test('a y b · la tarea venció mientras no había red: Mis tareas lo dice, y «Entendido» lo saca para siempre', async ({ browser }) => {
  const e = await escenario(browser)
  const contexto = await contextoNuevo(browser)
  await invitado(contexto, e, `eqc11 Alumno ${suf}`)
  await terminarSinRed(contexto)
  await vencer(e.tareaId)
  const { page, estado } = await volverAMisTareas(contexto)
  expect(estado).toBe(403)
  expect(await intentos(e.tareaId)).toBe(0)

  const texto = new RegExp(`^Tu entrega de «${e.titulo}» no se guardó: la tarea ya venció\\. La terminaste el (domingo|lunes|martes|miércoles|jueves|viernes|sábado) \\d{1,2}/\\d{1,2}(/\\d{2,4})? a las \\d{1,2}:\\d{2}\\. Contale a tu docente\\.$`)
  const frase = aviso(page).locator('p')
  await expect(frase).toHaveText(texto, { timeout: 30_000 })
  console.log(`[eqc11 a] ${await frase.innerText()}`)
  const boton = aviso(page).getByRole('button', { name: new RegExp(`^${ENTREGA_SIN_GUARDAR.entendido}`) })
  const carpeta = carpetaDeCapturas('eqc/verif-eqc11')
  mkdirSync(carpeta, { recursive: true })

  for (const ancho of [360, 390]) {
    await page.setViewportSize({ width: ancho, height: 844 })
    await page.waitForTimeout(900)
    const medida = await aviso(page).evaluate((s) => {
      const b = s.querySelector('button') as HTMLElement
      const r = b.getBoundingClientRect()
      return { pagina: document.documentElement.scrollWidth - window.innerWidth, region: s.scrollWidth - s.clientWidth, derecha: Math.round(s.getBoundingClientRect().right), alto: r.height, anchoDelBoton: Math.round(r.width) }
    })
    console.log(`[eqc11 a] ${ancho}: ${JSON.stringify(medida)}`)
    expect.soft(medida.pagina, `${ancho}: desborde de la página`).toBeLessThanOrEqual(0)
    expect.soft(medida.region, `${ancho}: desborde del aviso`).toBeLessThanOrEqual(0)
    expect.soft(medida.derecha).toBeLessThanOrEqual(ancho)
    expect.soft(medida.alto, `${ancho}: botón`).toBeGreaterThanOrEqual(43.5)
    expect.soft(medida.anchoDelBoton).toBeGreaterThanOrEqual(44)
    await sinViolacionesGraves(page, `aviso a ${ancho}`)
  }
  await page.screenshot({ path: `${carpeta}/aviso-390.png` })

  await boton.click()
  await expect(aviso(page)).toHaveCount(0)
  await expect(contenido(page).getByRole('heading', { level: 1 })).toBeFocused()
  await page.reload()
  await esperarHidratacion(page)
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.waitForTimeout(2000)
  await expect(contenido(page).getByRole('heading', { level: 1 })).toBeVisible()
  await expect(aviso(page)).toHaveCount(0)
  expect(await claves(page, 'maestria:rechazado:')).toHaveLength(0)
})

test('c · el mismo resultado sale en dos pestañas a la vez, con un intento: queda uno y ninguna avisa (5 veces)', async ({ browser }) => {
  test.setTimeout(420_000)
  const e = await escenario(browser)
  // Cuánto se atrasa la segunda respecto de la primera: distintas formas de cruzarse.
  for (const [vuelta, atraso] of [0, 0, 40, 150, 400].entries()) {
    const contexto = await contextoNuevo(browser)
    const id = await invitado(contexto, e, `eqc11 Doble ${vuelta} ${suf}`)
    await terminarSinRed(contexto)

    const retenidos: Route[] = []
    let soltar = () => {}
    const estanLosDos = new Promise<void>((r) => (soltar = r))
    await contexto.route(SAVE, async (ruta) => {
      retenidos.push(ruta)
      const turno = retenidos.length
      if (turno === 2) soltar()
      await Promise.race([estanLosDos, new Promise((r) => setTimeout(r, 45_000))])
      if (turno === 2) await new Promise((r) => setTimeout(r, atraso))
      await ruta.continue().catch(() => {})
    })
    const estados: number[] = []
    const una = await contexto.newPage()
    const otra = await contexto.newPage()
    for (const p of [una, otra]) p.on('response', (r) => { if (r.url().includes('/api/quiz/save-result')) estados.push(r.status()) })
    await Promise.all([una.goto('/aulas', { timeout: 90_000 }), otra.goto('/aulas', { timeout: 90_000 })])
    await expect.poll(() => estados.length, { timeout: 90_000 }).toBeGreaterThanOrEqual(2)
    await expect.poll(() => claves(una, 'maestria:pendiente:'), { timeout: 30_000 }).toHaveLength(0)
    await una.waitForTimeout(2500)

    const [{ n }] = (await sql`SELECT COUNT(*)::int AS n FROM quiz_attempts WHERE assignment_id = ${e.tareaId} AND user_id = ${id}`) as { n: number }[]
    console.log(`[eqc11 c] vuelta ${vuelta + 1} (atraso ${atraso} ms): respuestas ${estados.join(' y ')}, intentos ${n}`)
    expect.soft(retenidos.length, `vuelta ${vuelta + 1}: salió desde las dos pestañas`).toBeGreaterThanOrEqual(2)
    expect.soft(n, `vuelta ${vuelta + 1}: un solo intento`).toBe(1)
    for (const [nombre, p] of [['una', una], ['otra', otra]] as const) {
      await expect.soft(contenido(p).getByRole('heading', { level: 1 })).toBeVisible()
      await expect.soft(aviso(p), `vuelta ${vuelta + 1}: pestaña ${nombre} sin aviso`).toHaveCount(0, { timeout: 2000 })
    }
    expect.soft(await claves(una, 'maestria:rechazado:'), `vuelta ${vuelta + 1}: nada anotado`).toHaveLength(0)
    await contexto.close()
  }
})

test('d · volvió la red con la tarea todavía abierta: se guarda y no hay aviso', async ({ browser }) => {
  const e = await escenario(browser)
  const contexto = await contextoNuevo(browser)
  await invitado(contexto, e, `eqc11 A tiempo ${suf}`)
  await terminarSinRed(contexto)
  expect(await intentos(e.tareaId)).toBe(0)
  const { page, estado } = await volverAMisTareas(contexto)
  expect(estado).toBe(200)
  expect(await intentos(e.tareaId)).toBe(1)
  await page.waitForTimeout(2000)
  await expect(contenido(page).getByRole('heading', { level: 1 })).toBeVisible()
  await expect(aviso(page)).toHaveCount(0)
  expect(await claves(page, 'maestria:rechazado:')).toHaveLength(0)
})

test('e · otra persona en el mismo navegador no ve el aviso de la anterior', async ({ browser }) => {
  const e = await escenario(browser)
  const contexto = await contextoNuevo(browser)
  const primera = await invitado(contexto, e, `eqc11 Primera ${suf}`)
  await terminarSinRed(contexto)
  await vencer(e.tareaId)
  const { page } = await volverAMisTareas(contexto)
  await expect(aviso(page)).toContainText(e.titulo, { timeout: 30_000 })
  await page.close()

  // Otra persona: se va la sesión, el almacén del navegador queda.
  await contexto.clearCookies()
  const segunda = await invitado(contexto, e, `eqc11 Segunda ${suf}`)
  expect(segunda).not.toBe(primera)
  const otra = await contexto.newPage()
  await otra.goto('/aulas')
  await esperarHidratacion(otra)
  await otra.waitForLoadState('networkidle').catch(() => {})
  await otra.waitForTimeout(2500)
  await expect(contenido(otra).getByRole('heading', { level: 1 })).toBeVisible()
  expect(await claves(otra, 'maestria:rechazado:'), 'el de la primera sigue guardado').toEqual([`maestria:rechazado:${primera}`])
  await expect(aviso(otra)).toHaveCount(0)
  await expect(otra.locator('body')).not.toContainText('no se guardó')
})

for (const [caso, tema] of [
  ['tema corto', 'Fracciones'],
  ['tema de nombre largo', 'Resolución de sistemas de ecuaciones lineales con dos incógnitas por sustitución'],
] as const) test(`planilla de «Mis alumnos» a 390 (${caso}): nombre, nota y tema más flojo a la vista sin deslizar`, async ({ browser }) => {
  const e = await escenario(browser, { modalidad: 'particular', tema })
  const contexto = await contextoNuevo(browser)
  const nombre = `eqc11 Ana Paz ${suf}`
  const id = await invitado(contexto, e, nombre)
  const [a] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, ungraded_answers, score, passed, classroom_id, assignment_id, attempt_number, completed_at)
    VALUES (${id}, ${e.materia}, 'practico', ${[tema]}, 6, 1, 5, 0, 1.67, false, ${e.grupoId}, ${e.tareaId}, 1, NOW())
    RETURNING id
  `) as { id: number }[]
  for (let i = 0; i < 6; i++) {
    await sql`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, topic_name, question_text, is_correct, question_type)
      VALUES (${a.id}, ${i}, ${`eqc11-r${a.id}-${i}`}, ${tema}, 'Pregunta de prueba', ${i < 1}, 'multiple_choice')
    `
  }

  const page = e.docente
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/teacher?seccion=alumnos&vista=alumnos')
  await esperarHidratacion(page)
  await contenido(page).getByRole('button', { name: /^Planilla$/i }).click({ timeout: 90_000 })
  const tabla = contenido(page).getByRole('table', { name: MIS_ALUMNOS.planilla.titulo })
  await expect(tabla.getByRole('row').filter({ hasText: nombre })).toHaveCount(1, { timeout: 60_000 })
  await tabla.scrollIntoViewIfNeeded()
  await page.waitForTimeout(900)
  const medida = await tabla.evaluate((t) => {
    const encabezados = [...t.querySelectorAll('thead th')].map((th) => (th.textContent ?? '').trim())
    const fila = t.querySelector('tbody tr') as HTMLTableRowElement
    let marco = t.parentElement as HTMLElement
    while (marco && !/(auto|scroll)/.test(getComputedStyle(marco).overflowX)) marco = marco.parentElement as HTMLElement
    // La flecha de «hay más a la derecha» es una franja opaca encima de la tabla: lo que queda debajo no se ve.
    const franja = marco.parentElement?.querySelector('[data-hay-mas]')
    const limite = Math.min(marco.getBoundingClientRect().right, window.innerWidth, franja ? franja.getBoundingClientRect().left : Infinity)
    const celdas = [0, 1, 2].map((i) => {
      const c = fila.children[i] as HTMLElement
      const r = c.getBoundingClientRect()
      // Lo escrito, no la caja: cada renglón de texto de la celda.
      const rango = document.createRange()
      rango.selectNodeContents(c)
      const derecha = Math.max(...[...rango.getClientRects()].map((x) => x.right))
      const recortados = [...c.querySelectorAll('*')].filter((h) => (h as HTMLElement).clientWidth > 1 && !h.closest('.sr-only') && h.scrollWidth > (h as HTMLElement).clientWidth + 1).length
      return { columna: encabezados[i], texto: (c.innerText ?? '').trim(), derecha: Math.round(derecha), caja: Math.round(r.right), recortados }
    })
    return { encabezados: encabezados.slice(0, 3), limite: Math.round(limite), deslizado: marco.scrollLeft, pagina: document.documentElement.scrollWidth - window.innerWidth, celdas }
  })
  console.log(`[eqc11 planilla] ${JSON.stringify(medida)}`)
  expect(medida.encabezados).toEqual([MIS_ALUMNOS.planilla.alumno, MIS_ALUMNOS.planilla.notaDeTareas, MIS_ALUMNOS.planilla.flojo])
  expect(medida.deslizado).toBe(0)
  expect.soft(medida.pagina).toBeLessThanOrEqual(0)
  for (const c of medida.celdas) {
    expect.soft(c.derecha, `${c.columna}: lo escrito entra`).toBeLessThanOrEqual(medida.limite)
    expect.soft(c.recortados, `${c.columna}: nada recortado`).toBe(0)
  }
  expect.soft(medida.celdas[1].texto).toMatch(/\d/)
  expect.soft(medida.celdas[2].texto).toContain(tema.split(' ')[0])
  const carpeta = carpetaDeCapturas('eqc/verif-eqc11')
  mkdirSync(carpeta, { recursive: true })
  await page.screenshot({ path: `${carpeta}/planilla-390${caso === 'tema corto' ? '-tema-corto' : ''}.png` })
})
