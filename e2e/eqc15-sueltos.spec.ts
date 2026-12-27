/**
 * EQC15.3 · Pendientes sueltos: la «×» de los diálogos largos queda a la vista al deslizar sin tapar títulos ni botones;
 * quien ya no está en el grupo y tiene materias propias lee el aviso antes de ir a su preparación; y «Practicar» en Mi
 * progreso va al grupo de donde salió el tema. Sin IA: todo sembrado, y el pedido de generación se corta.
 *
 *   E2E_BASE=http://localhost:3400 npx playwright test e2e/eqc15-sueltos.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { DIAGNOSTICO, IMPORTAR_ALUMNOS, MI_PROGRESO, REPARTO } from '../lib/textos'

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
  // Las materias propias de la alumna (preparación) van antes que ella.
  for (const id of alumnos) await sql`DELETE FROM teacher_programs WHERE user_id = ${id}`
  for (const id of docentes) await borrarTodo(sql, id, alumnos)
})

async function contextoNuevo(browser: Browser, ancho = 390) {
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

const temas = [{ id: 't1', name: 'Sumas' }, { id: 't2', name: 'Restas' }]
const opcion = (n: number, marca: string) => ({ id: `eqc15-${marca}-${n}-${suf}`, topic: 't1', topicName: 'Sumas', type: 'multiple_choice', question: `${marca}: ¿cuánto es ${n} + ${n}? Elegí la respuesta correcta entre las cuatro opciones.`, options: [`${n * 2}`, `${n * 2 + 1}`, `${n * 2 + 2}`, `${n * 2 + 3}`], correctAnswer: 0, explanation: 'Se suman.' })

async function docenteNuevo(browser: Browser, apodo: string, ancho = 390) {
  const docenteId = `eqc15-${apodo}-${suf}`
  await crearDocente(sql, { id: docenteId, nombre: `eqc15 Docente Prueba ${apodo}`, modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(docenteId)
  const page = await (await contextoNuevo(browser, ancho)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => { await b.click() })
  await entrarConId(page, docenteId)
  return { docenteId, page }
}

/** Un grupo del docente, con su materia. */
async function grupo(docente: Page, materia: string, nombre: string) {
  const { program } = await pedir<{ program: { id: number } }>(docente, '/api/teacher/programs', {
    subjectName: materia,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(docente, '/api/teacher/classrooms', { teacherProgramId: program.id, name: nombre })
  return { materia, programaId: program.id, grupoId: classroom.id, codigo: classroom.join_code }
}
type Grupo = Awaited<ReturnType<typeof grupo>>

async function cuestionario(docente: Page, g: Grupo, titulo: string, preguntas: object[]) {
  const { quiz } = await pedir<{ quiz: { id: number } }>(docente, '/api/teacher/quizzes', {
    teacherProgramId: g.programaId, title: titulo, subjectName: g.materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: preguntas.length, questions: preguntas,
  })
  return quiz.id
}
async function mandar(docente: Page, g: Grupo, quizId: number) {
  await pedir(docente, `/api/teacher/classrooms/${g.grupoId}/assignments`, { teacherQuizId: quizId, maxAttempts: null })
  const [fila] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${g.grupoId} AND teacher_quiz_id = ${quizId}`) as { id: number }[]
  return fila.id
}

async function alumnaConCuenta(browser: Browser, apodo: string, ancho = 390) {
  const contexto = await contextoNuevo(browser, ancho)
  const page = await contexto.newPage()
  const id = `eqc15-al-${apodo}-${suf}`
  const nombre = `eqc15 ${apodo} ${suf}`
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, nivel, grado, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, 'ALUMNO', true, 'Secundario', '3° año', NOW(), NOW())`
  alumnos.push(id)
  await entrarConId(page, id)
  return { id, contexto, page, nombre }
}
async function unir(contexto: BrowserContext, g: Grupo, nombre: string) {
  const r = await contexto.request.post('/api/classrooms/join', { data: { code: g.codigo, displayName: nombre }, timeout: 90_000 })
  expect(r.ok(), `unir: ${r.status()} ${await r.text()}`).toBe(true)
}

/** Un intento entregado con todo mal en «Sumas» (así el tema queda para practicar). */
async function intento(userId: string, g: Grupo, asignacionId: number, hace: number, cuantas = 3) {
  const [fila] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
    VALUES (${userId}, ${g.materia}, 'practico', ARRAY['Sumas'], ${cuantas}, 0, ${cuantas}, 0, false, NOW() - make_interval(hours => ${hace}), ${g.grupoId}, ${asignacionId})
    RETURNING id
  `) as { id: number }[]
  for (let i = 0; i < cuantas; i++) {
    await sql`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name, created_at)
      VALUES (${fila.id}, ${i}, ${`eqc15-r${i}`}, ${`¿Cuánto es ${i + 1} + ${i + 1}?`}, 'multiple_choice', ${[]}, NULL, NULL, ${JSON.stringify({ selectedIndex: 1 })}::jsonb, false, 'Se suman.', 'Sumas', NOW() - make_interval(hours => ${hace}))
    `
  }
}

async function ir(page: Page, ruta: string) {
  await page.goto(ruta, { timeout: 90_000 })
  await esperarHidratacion(page)
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
}
const captura = (page: Page, nombre: string) => page.screenshot({ path: `${carpetaDeCapturas('eqc/verif-eqc15')}/${nombre}.png` })

// ── La «×» de los diálogos largos ───────────────────────────────────────────────────────────────

/** La «×», y qué hay debajo de ella, con el diálogo deslizado a una fracción de su recorrido. */
async function medirLaEquis(dialogo: Locator, fraccion: number) {
  await dialogo.evaluate(async (d, f) => {
    d.scrollTop = Math.round((d.scrollHeight - d.clientHeight) * f)
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))))
  }, fraccion)
  await dialogo.page().waitForTimeout(300)
  return dialogo.evaluate((d) => {
    const x = d.querySelector('[data-slot="dialog-close"]')!
    const rx = x.getBoundingClientRect()
    const rd = d.getBoundingClientRect()
    const pisa = (r: DOMRect) => r.width > 1 && r.height > 1 && r.left < rx.right - 1 && r.right > rx.left + 1 && r.top < rx.bottom - 1 && r.bottom > rx.top + 1
    const fijo = (e: Element) => {
      for (let n: Element | null = e; n && n !== d; n = n.parentElement) if (['sticky', 'fixed'].includes(getComputedStyle(n).position)) return true
      return false
    }
    const tapados: { que: string; fijo: boolean }[] = []
    for (const e of d.querySelectorAll('button, a[href], input, select, textarea')) {
      if (e === x || x.contains(e) || e.closest('.sr-only') || !pisa(e.getBoundingClientRect())) continue
      tapados.push({ que: `${e.tagName.toLowerCase()} «${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 40)}»`, fijo: fijo(e) })
    }
    // Los títulos ocupan todo el ancho: se miran las letras, no la caja.
    for (const t of d.querySelectorAll('h1, h2, h3, h4, h5, h6, [data-slot="dialog-title"]')) {
      if (t.closest('.sr-only')) continue
      const rango = document.createRange()
      rango.selectNodeContents(t)
      if ([...rango.getClientRects()].some(pisa)) tapados.push({ que: `título «${(t.textContent ?? '').trim().slice(0, 40)}»`, fijo: fijo(t) })
    }
    const encima = document.elementFromPoint(rx.x + rx.width / 2, rx.y + rx.height / 2)
    return {
      x: [rx.x, rx.y, rx.width, rx.height].map(Math.round),
      adentro: rx.top >= rd.top - 1 && rx.bottom <= rd.bottom + 1 && rx.right <= rd.right + 1 && rx.top >= 0 && rx.bottom <= innerHeight && rx.right <= innerWidth,
      seToca: !!encima && x.contains(encima),
      recorrido: d.scrollHeight - d.clientHeight,
      tapados,
    }
  })
}

async function revisarLaEquis(page: Page, dialogo: Locator, nombre: string, ancho: number) {
  await expect(dialogo).toBeVisible({ timeout: 90_000 })
  await page.waitForTimeout(1500)
  const etiqueta = `${ancho} ${nombre}`
  let recorrido = 0
  for (const [fraccion, donde] of [[0, 'arriba'], [0.5, 'al medio'], [1, 'al final']] as const) {
    const m = await medirLaEquis(dialogo, fraccion)
    recorrido = m.recorrido
    console.log(`[eqc15 x] ${etiqueta} ${donde}: ${JSON.stringify(m)}`)
    expect.soft(m.adentro, `${etiqueta} ${donde}: la × está a la vista`).toBe(true)
    expect.soft(m.seToca, `${etiqueta} ${donde}: nada encima de la ×`).toBe(true)
    // En el medio, lo que pasa por debajo se corre deslizando; lo fijo y lo de las puntas no.
    // Aceptado (lead, 27/12): al final de «importar» la × tapa solo la esquina del cuadro de la lista, que se desliza por dentro; ningún nombre queda escondido.
    const aceptado = (t: { que: string }) => nombre === 'importar' && t.que.startsWith('textarea')
    const sinSalida = fraccion === 0.5 ? m.tapados.filter((t) => t.fijo) : m.tapados.filter((t) => !aceptado(t))
    expect.soft(sinSalida.map((t) => t.que), `${etiqueta} ${donde}: la × no tapa`).toEqual([])
    if (fraccion === 0.5) await captura(page, `equis-${nombre}-${ancho}`)
    if (fraccion === 1 && nombre === 'importar') await captura(page, `equis-importar-final-${ancho}`)
  }
  if (ancho < 800 && !['importar', 'ficha'].includes(nombre)) expect.soft(recorrido, `${etiqueta}: el diálogo desliza (si no, esta prueba no dice nada)`).toBeGreaterThan(50)
  await sinViolacionesGraves(page, `diálogo ${nombre}`)
  // Deslizado, cierra tocándola.
  const { x } = await medirLaEquis(dialogo, 1)
  await page.mouse.click(x[0] + x[2] / 2, x[1] + x[3] / 2)
  await expect(dialogo, `${etiqueta}: la × cierra`).toBeHidden({ timeout: 30_000 })
}

for (const ancho of [390, 1280]) {
  test(`x · a ${ancho}: la «×» de los diálogos largos queda a la vista, no tapa nada y cierra`, async ({ browser }) => {
    const { docenteId, page } = await docenteNuevo(browser, 'doc', ancho)
    const g = await grupo(page, `eqc15 Matemática ${suf}`, `eqc15 Curso ${suf}`)
    const doce = (marca: string) => Array.from({ length: 12 }, (_, i) => opcion(i + 1, marca))
    const diagnostico = async (quizId: number, pendiente: boolean) => {
      const [d] = (await sql`INSERT INTO diagnosticos (teacher_id, classroom_id, teacher_program_id, modo) VALUES (${docenteId}, ${g.grupoId}, ${g.programaId}, 'integral') RETURNING id`) as { id: number }[]
      await sql`UPDATE teacher_quizzes SET tipo = 'diagnostico', diagnostico_id = ${d.id}, status = ${pendiente ? 'pending_share' : 'saved'} WHERE id = ${quizId}`
      return d.id
    }
    const ana = await alumnaConCuenta(browser, 'Ana')
    await unir(ana.contexto, g, ana.nombre)
    // Un diagnóstico rendido con su práctica repartida sin aprobar, y otro por aprobar.
    const rendido = await cuestionario(page, g, `eqc15 Rendido ${suf}`, doce('rendido'))
    const tareaDelRendido = await mandar(page, g, rendido)
    const rendidoId = await diagnostico(rendido, false)
    for (let n = 1; n <= 8; n++) await intento(ana.id, g, tareaDelRendido, n * 3, 6)
    const practica = await cuestionario(page, g, `eqc15 Práctica ${suf}`, doce('practica'))
    await sql`UPDATE teacher_quizzes SET status = 'pending_share' WHERE id = ${practica}`
    const [reparto] = (await sql`INSERT INTO repartos_de_practica (teacher_id, classroom_id, diagnostico_id) VALUES (${docenteId}, ${g.grupoId}, ${rendidoId}) RETURNING id`) as { id: number }[]
    const unidad = `eqc15 Unidad 1 ${suf}`
    await sql`INSERT INTO reparto_practicas (reparto_id, titulo, plan, user_ids, teacher_quiz_id) VALUES (${reparto.id}, ${unidad}, '{}'::jsonb, ${[ana.id]}, ${practica})`
    const porAprobar = `eqc15 Por aprobar ${suf}`
    await diagnostico(await cuestionario(page, g, porAprobar, doce('aprobar')), true)
    for (let n = 1; n <= 2; n++) await cuestionario(page, g, `eqc15 Banco ${n} ${suf}`, doce(`banco${n}`))

    const diagnosticos = `/teacher/grupos/${g.grupoId}?pestana=diagnosticos`
    await test.step('aprobar diagnóstico', async () => {
      await ir(page, diagnosticos)
      await contenido(page).getByRole('button', { name: DIAGNOSTICO.aprobar.botonAria(porAprobar), exact: true }).click({ timeout: 90_000 })
      await revisarLaEquis(page, page.getByRole('dialog'), 'aprobar-diagnostico', ancho)
    })
    await test.step('aprobar práctica', async () => {
      await ir(page, diagnosticos)
      await contenido(page).getByRole('button', { name: REPARTO.revisar.aprobarAria(unidad), exact: true }).click({ timeout: 90_000 })
      await revisarLaEquis(page, page.getByRole('dialog'), 'aprobar-practica', ancho)
    })
    await test.step('banco, solo mirar', async () => {
      await ir(page, `/teacher?seccion=tareas&armar=1&banco=1&materia=${g.programaId}&temas=Sumas`)
      await contenido(page).getByRole('button', { name: /^(Sumar del banco|Del banco)/ }).first().click({ timeout: 90_000 })
      const dialogo = page.getByRole('dialog', { name: 'Elegí preguntas del banco' })
      await expect(dialogo.getByRole('checkbox').nth(10)).toBeAttached({ timeout: 60_000 })
      await revisarLaEquis(page, dialogo, 'banco', ancho)
    })
    await test.step('importar alumnos', async () => {
      await ir(page, `/teacher/grupos/${g.grupoId}?pestana=alumnos`)
      await contenido(page).getByRole('button', { name: IMPORTAR_ALUMNOS.boton, exact: true }).click({ timeout: 90_000 })
      const dialogo = page.getByRole('dialog', { name: /^Importar alumnos/ })
      // La vista previa lo hace largo; no se importa.
      await dialogo.getByRole('textbox', { name: IMPORTAR_ALUMNOS.pegar.etiqueta, exact: true }).fill(Array.from({ length: 40 }, (_, i) => `eqc15 Inventado ${i + 1}`).join('\n'))
      await revisarLaEquis(page, dialogo, 'importar', ancho)
    })
    await test.step('ficha del alumno', async () => {
      await ir(page, `/teacher/grupos/${g.grupoId}?pestana=alumnos`)
      await contenido(page).getByRole('button', { name: new RegExp(`^${ana.nombre}`) }).first().click({ timeout: 90_000 })
      const dialogo = page.getByRole('dialog').filter({ hasText: ana.nombre })
      await revisarLaEquis(page, dialogo, 'ficha', ancho)
    })
  })
}

// ── «Ya no estás en el grupo», con materias propias ─────────────────────────────────────────────

test('s · salió del grupo y tiene materias propias: lee el aviso, y al recargar va a su preparación', async ({ browser }) => {
  const docente = await docenteNuevo(browser, 'doc')
  const g = await grupo(docente.page, `eqc15 Matemática ${suf}`, `eqc15 Curso ${suf}`)
  const tarea = await mandar(docente.page, g, await cuestionario(docente.page, g, `eqc15 Guía ${suf}`, [1, 2, 3].map((n) => opcion(n, 'guia'))))
  const a = await alumnaConCuenta(browser, 'Salio')
  const dia = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10)
  await pedir(a.page, '/api/autodidacta/materias', { nombre: `eqc15 Economía ${suf}`, fechaExamen: dia, unidades: [{ name: 'Unidad 1', topics: [{ name: 'Inflación' }] }] })
  await unir(a.contexto, g, a.nombre)
  await intento(a.id, g, tarea, 2)
  const sacar = () => sql`UPDATE classroom_members SET status = 'removed' WHERE classroom_id = ${g.grupoId} AND user_id = ${a.id}`
  const aviso = contenido(a.page).getByText('Ya no estás en el grupo de tu profe', { exact: true })
  const recargar = async () => {
    await a.page.reload({ timeout: 90_000 })
    await esperarHidratacion(a.page)
    await a.page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
  }
  const seQueda = async (cuando: string) => {
    await ir(a.page, '/aulas')
    await expect(aviso, cuando).toBeVisible({ timeout: 60_000 })
    await a.page.waitForTimeout(2000)
    await expect(a.page, `${cuando}: no lo sacan antes de leer`).toHaveURL(/\/aulas/)
    await expect(contenido(a.page).locator('[data-aviso-materias]').getByRole('link')).toHaveAttribute('href', '/autodidacta')
  }

  await ir(a.page, '/aulas')
  await expect(a.page).toHaveURL(/\/aulas/)
  await sacar()
  await seQueda('primera vez')
  await captura(a.page, 'salio-aviso-390')
  await sinViolacionesGraves(a.page, 'aviso de salida')
  await recargar()
  await expect(a.page, 'al recargar va a su preparación').toHaveURL(/\/autodidacta/, { timeout: 60_000 })
  await ir(a.page, '/aulas')
  await expect(a.page).toHaveURL(/\/autodidacta/, { timeout: 60_000 })

  // Vuelve a un grupo y la sacan otra vez: se vuelve a avisar.
  await sql`UPDATE classroom_members SET status = 'active' WHERE classroom_id = ${g.grupoId} AND user_id = ${a.id}`
  await ir(a.page, '/aulas')
  await expect(a.page).toHaveURL(/\/aulas/)
  await expect(aviso).toHaveCount(0)
  await a.page.waitForTimeout(2000)
  await sacar()
  await seQueda('segunda salida')
})

// ── «Practicar» en Mi progreso, con dos docentes y la misma materia ─────────────────────────────

test('p · dos docentes con una materia del mismo nombre: «Practicar» va al grupo de donde salió el tema', async ({ browser }) => {
  const materia = `eqc15 Matemática ${suf}`
  const grupos: (Grupo & { tarea: number })[] = []
  for (const apodo of ['uno', 'dos']) {
    const d = await docenteNuevo(browser, apodo)
    const g = await grupo(d.page, materia, `eqc15 Curso ${apodo} ${suf}`)
    grupos.push({ ...g, tarea: await mandar(d.page, g, await cuestionario(d.page, g, `eqc15 Guía ${apodo} ${suf}`, [1, 2, 3].map((n) => opcion(n, apodo)))) })
  }
  const [uno, dos] = grupos
  const a = await alumnaConCuenta(browser, 'Practica')
  for (const g of grupos) await unir(a.contexto, g, a.nombre)
  const pedidos: { teacherProgramId?: number; topics?: { name: string }[]; origen?: string }[] = []
  await a.contexto.route('**/api/generate-quiz', async (ruta) => {
    pedidos.push(ruta.request().postDataJSON())
    await ruta.fulfill({ status: 503, json: { error: 'eqc15: sin IA en la prueba' } })
  })

  const practicar = async () => {
    await ir(a.page, '/history')
    await contenido(a.page).getByRole('tab', { name: MI_PROGRESO.pestanas.temas, exact: true }).click({ timeout: 90_000 })
    const fila = contenido(a.page).getByRole('listitem').filter({ hasText: materia }).filter({ hasText: 'Sumas' })
    await expect(fila, 'un tema por materia y nombre').toHaveCount(1, { timeout: 60_000 })
    const antes = pedidos.length
    await fila.getByRole('button', { name: /practicar/i }).click()
    await expect.poll(() => pedidos.length, { timeout: 30_000 }).toBe(antes + 1)
    return pedidos[pedidos.length - 1]
  }

  // Lo último que hizo de «Sumas» fue en el segundo grupo.
  await intento(a.id, uno, uno.tarea, 48)
  await intento(a.id, dos, dos.tarea, 24)
  let pedido = await practicar()
  console.log(`[eqc15 p] último en el segundo: ${JSON.stringify({ programa: pedido.teacherProgramId, origen: pedido.origen, temas: pedido.topics })} (uno ${uno.programaId}, dos ${dos.programaId})`)
  expect(pedido.teacherProgramId).toBe(dos.programaId)
  expect(pedido.origen).toBe('practica-grupo')

  // Y ahora en el primero.
  await intento(a.id, uno, uno.tarea, 1)
  pedido = await practicar()
  console.log(`[eqc15 p] último en el primero: programa ${pedido.teacherProgramId}`)
  expect(pedido.teacherProgramId).toBe(uno.programaId)

  // EQC15.3: lo último fue en el segundo y ya no está ahí: practica en el que tiene ahora (por materia).
  await intento(a.id, dos, dos.tarea, 0)
  await sql`UPDATE classroom_members SET status = 'removed' WHERE classroom_id = ${dos.grupoId} AND user_id = ${a.id}`
  pedido = await practicar()
  console.log(`[eqc15 p] ya no está en el segundo: ${JSON.stringify({ programa: pedido.teacherProgramId, origen: pedido.origen })}`)
  expect(pedido.teacherProgramId).toBe(uno.programaId)
  expect(pedido.origen).toBe('practica-grupo')

  // Sigue en el segundo y está cerrado: practica por su cuenta, no en el otro grupo.
  await sql`UPDATE classroom_members SET status = 'active' WHERE classroom_id = ${dos.grupoId} AND user_id = ${a.id}`
  await sql`UPDATE classrooms SET status = 'closed' WHERE id = ${dos.grupoId}`
  pedido = await practicar()
  console.log(`[eqc15 p] sigue y está cerrado: ${JSON.stringify({ programa: pedido.teacherProgramId ?? null, origen: pedido.origen ?? null })}`)
  expect(pedido.teacherProgramId, 'no se practica en el otro grupo').toBeUndefined()
  expect(pedido.origen).not.toBe('practica-grupo')
})
