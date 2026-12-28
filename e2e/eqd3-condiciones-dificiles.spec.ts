/**
 * EQD3 en el navegador: sin señal, envío lento, sesión vencida, fórmulas anchas, nombres sin espacios, celular acostado, leyenda del
 * gráfico, tareas cerradas plegadas y letra al 200 %. Datos `eqd3-` creados y borrados por el spec. Sin IA: las rutas de IA se cortan
 * y lo pendiente de corregir se siembra por SQL.
 *
 *   E2E_BASE=http://localhost:3400 npx playwright test e2e/eqd3-condiciones-dificiles.spec.ts --workers=1
 */
import { chromium, expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { CUESTIONARIO_A_PANTALLA, DIAGNOSTICO, FORMULA_ANCHA, MIS_TAREAS_ALUMNO, PANTALLA_DE_RESULTADOS as PR } from '../lib/textos'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

const SAVE = '**/api/quiz/save-result'
const SIN_NOTA = /\/\s?10\b|\b\d de \d+ correctas|aprobad|% de aciertos/i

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
  console.log(`[eqd3] ai_usage_log nuevas: ${JSON.stringify(filas)}`)
})

async function contextoNuevo(browser: Browser, ancho = 390, alto = ancho < 800 ? 844 : 800) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: alto }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(c)
  await sinPrimeraVez(c)
  for (const ia of ['**/api/explain-error', '**/api/generate-quiz', '**/api/quiz/grade-short-answer', '**/api/hint**']) await c.route(ia, (r) => r.abort())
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
const quieto = (page: Page) => page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))))

/** axe en claro y en oscuro; una violación se anota y el recorrido sigue. */
async function axe(page: Page, donde: string) {
  for (const tema of ['claro', 'oscuro']) {
    await page.evaluate((t) => { document.documentElement.dataset.theme = t }, tema)
    await page.waitForTimeout(400)
    await quieto(page).catch(() => {})
    let fallo = ''
    await sinViolacionesGraves(page, `${donde} (${tema})`).catch((e: Error) => { fallo = plano(e.message).slice(0, 900) })
    expect.soft(fallo, `axe ${donde} ${tema}`).toBe('')
  }
  await page.evaluate(() => { document.documentElement.dataset.theme = 'claro' })
}
const desborde = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

const temas = [{ id: 't1', name: 'Sumas' }]
const opcion = (n: number, extra: object = {}) => ({ id: `eqd3-q${n}-${suf}`, topic: 't1', topicName: 'Sumas', type: 'multiple_choice', question: `eqd3 ¿Cuánto es ${n} + ${n}?`, options: [`${n * 2}`, `${n * 2 + 1}`, `${n * 2 + 2}`, `${n * 2 + 3}`], correctAnswer: 0, explanation: 'Se suman.', ...extra })

async function escenario(browser: Browser) {
  const docenteId = `eqd3-doc-${suf}`
  await crearDocente(sql, { id: docenteId, nombre: 'eqd3 Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(docenteId)
  const page = await (await contextoNuevo(browser, 1280)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => { await b.click() })
  await entrarConId(page, docenteId)
  const materia = `eqd3 Mate ${suf}`
  const { program } = await pedir<{ program: { id: number } }>(page, '/api/teacher/programs', {
    subjectName: materia,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: program.id, name: `eqd3 Curso ${suf}` })
  return { docente: page, docenteId, materia, programaId: program.id, grupoId: classroom.id, codigo: classroom.join_code }
}
type Escenario = Awaited<ReturnType<typeof escenario>>

async function tarea(e: Escenario, titulo: string, preguntas: { id: string }[], maxAttempts = 2) {
  const { quiz } = await pedir<{ quiz: { id: number } }>(e.docente, '/api/teacher/quizzes', {
    teacherProgramId: e.programaId, title: titulo, subjectName: e.materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: preguntas.length, questions: preguntas,
  })
  await pedir(e.docente, `/api/teacher/classrooms/${e.grupoId}/assignments`, { teacherQuizId: quiz.id, maxAttempts })
  const [fila] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${e.grupoId} AND teacher_quiz_id = ${quiz.id}`) as { id: number }[]
  return { quizId: quiz.id, asignacionId: fila.id, titulo }
}
type Tarea = Awaited<ReturnType<typeof tarea>>

async function comoDiagnostico(e: Escenario, t: Tarea) {
  const [d] = (await sql`INSERT INTO diagnosticos (teacher_id, classroom_id, teacher_program_id, modo) VALUES (${e.docenteId}, ${e.grupoId}, ${e.programaId}, 'integral') RETURNING id`) as { id: number }[]
  await sql`UPDATE teacher_quizzes SET tipo = 'diagnostico', diagnostico_id = ${d.id} WHERE id = ${t.quizId}`
}

type Quien = 'cuenta' | 'invitado'
async function alumno(browser: Browser, e: Escenario, quien: Quien, apodo: string, ancho = 390, alto?: number) {
  const nombre = `eqd3 ${apodo} ${suf}`
  const contexto = await contextoNuevo(browser, ancho, alto)
  const page = await contexto.newPage()
  let id = `eqd3-al-${apodo.replace(/\W/g, '').toLowerCase()}-${suf}`
  if (quien === 'cuenta') {
    await sql`INSERT INTO users (id, email, name, role, is_onboarded, nivel, grado, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, 'ALUMNO', true, 'Secundario', '1er Año', NOW(), NOW())`
    alumnos.push(id)
    await entrarConId(page, id)
  }
  const r = await contexto.request.post('/api/classrooms/join', { data: { code: e.codigo, displayName: nombre }, timeout: 90_000 })
  expect(r.ok(), `unir: ${r.status()} ${await r.text()}`).toBe(true)
  if (quien === 'invitado') {
    id = ((await (await contexto.request.get('/api/student/viewer', { timeout: 90_000 })).json()) as { id: string }).id
    alumnos.push(id)
  }
  return { id, nombre, quien, contexto, page }
}

const capa = (page: Page) => page.getByRole('dialog', { name: CUESTIONARIO_A_PANTALLA.etiqueta })
const barra = (page: Page) => capa(page).locator('[data-quiz-action-bar]')

async function empezar(page: Page, t: Tarea) {
  await ir(page, '/aulas')
  await contenido(page).getByRole('listitem').filter({ hasText: t.titulo }).first().getByRole('button', { name: /^Empezar/ }).click()
  await abierta(page)
}
/** Un diagnóstico abre con su pantalla de «Empezar». */
async function abierta(page: Page) {
  const radio = capa(page).getByRole('radio').first()
  const boton = page.getByRole('button', { name: DIAGNOSTICO.alumno.empezar, exact: true })
  await expect(radio.or(boton).first()).toBeVisible({ timeout: 90_000 })
  if (await boton.isVisible()) await boton.click()
  await expect(radio).toBeVisible({ timeout: 60_000 })
}

/** Responde la pregunta n de total (primera opción). Con `ultimo: false` deja sin tocar el botón que termina. */
async function responder(page: Page, n: number, total: number, diagnostico = false, ultimo = true) {
  await expect(capa(page).getByText(`¿Cuánto es ${n} + ${n}?`)).toBeVisible({ timeout: 60_000 })
  await capa(page).getByRole('radio').first().click()
  if (diagnostico) {
    if (n < total || ultimo) await barra(page).getByRole('button', { name: n < total ? DIAGNOSTICO.alumno.siguiente : DIAGNOSTICO.alumno.terminar, exact: true }).click()
    return
  }
  await barra(page).getByRole('button', { name: /^Verificar/ }).click()
  const sigue = barra(page).getByRole('button', { name: n < total ? /^Siguiente/ : /^Ver resultados/ })
  await expect(sigue).toBeVisible({ timeout: 60_000 })
  if (n < total || ultimo) await sigue.click()
}

const filas = async (userId: string) => ((await sql`SELECT COUNT(*)::int AS n FROM quiz_attempts WHERE user_id = ${userId}`) as { n: number }[])[0].n
const texto = async (l: Locator) => plano(await l.innerText())

// ── 1 · Sin señal ───────────────────────────────────────────────────────────────────────────────

for (const quien of ['cuenta', 'invitado'] as const) {
  for (const clase of ['tarea', 'diagnóstico'] as const) {
    test(`1 · sin señal: ${clase}, ${quien}: «Falta mandar», y al volver la red queda una sola fila`, async ({ browser }) => {
      const diag = clase === 'diagnóstico'
      const e = await escenario(browser)
      const t = await tarea(e, `eqd3 Sin señal ${suf}`, [opcion(1), opcion(2)])
      if (diag) await comoDiagnostico(e, t)
      const a = await alumno(browser, e, quien, 'Ana')
      const { page, contexto } = a
      await empezar(page, t)
      await contexto.setOffline(true)
      await responder(page, 1, 2, diag)
      await responder(page, 2, 2, diag)
      await expect(capa(page).getByRole('heading', { name: PR.sinMandar.tarea.titulo })).toBeVisible({ timeout: 90_000 })
      const sinRed = await texto(capa(page))
      console.log(`[eqd3 1] ${clase} ${quien} sin red: ${sinRed}`)
      expect.soft(sinRed).not.toMatch(/Tarea entregada|Espera que|Falta que la corrija|Diagnóstico terminado/)
      if (diag) expect.soft(sinRed, 'un diagnóstico no muestra nota').not.toMatch(SIN_NOTA)
      expect(await filas(a.id)).toBe(0)
      expect.soft(await desborde(page)).toBeLessThanOrEqual(0)
      await axe(page, `falta mandar ${clase} ${quien}`)
      if (!diag && quien === 'cuenta') await page.screenshot({ path: archivo('d4-falta-mandar-390') })

      await contexto.setOffline(false)
      await expect(capa(page).getByRole('heading', { name: PR.sinMandar.tarea.titulo })).toHaveCount(0, { timeout: 90_000 })
      await expect.poll(() => filas(a.id), { timeout: 30_000 }).toBe(1)
      await page.waitForTimeout(4000)
      expect(await filas(a.id), 'una sola fila').toBe(1)
      const conRed = await texto(capa(page))
      console.log(`[eqd3 1] ${clase} ${quien} con red: ${conRed}`)
      expect.soft(conRed).not.toMatch(/Falta mandar|No se pudo guardar|Sin conexión/)
      if (diag) expect.soft(conRed, 'un diagnóstico no muestra nota').not.toMatch(SIN_NOTA)
      else expect.soft(conRed, 'la pantalla de siempre, con la nota').toMatch(/2 de 2|10/)
    })
  }

  test(`1 · sin señal y vencida, ${quien}: «Tu tarea no se entregó» con el motivo`, async ({ browser }) => {
    const e = await escenario(browser)
    const t = await tarea(e, `eqd3 Vencida ${suf}`, [opcion(1), opcion(2)])
    const a = await alumno(browser, e, quien, 'Ana')
    await empezar(a.page, t)
    await a.contexto.setOffline(true)
    await responder(a.page, 1, 2)
    await responder(a.page, 2, 2)
    await expect(capa(a.page).getByRole('heading', { name: PR.sinMandar.tarea.titulo })).toBeVisible({ timeout: 90_000 })
    await sql`UPDATE classroom_assignments SET opens_at = NOW() - INTERVAL '3 days', due_at = NOW() - INTERVAL '1 hour' WHERE id = ${t.asignacionId}`
    await a.contexto.setOffline(false)
    await expect(capa(a.page).getByRole('heading', { name: PR.noEntregada.titulo })).toBeVisible({ timeout: 90_000 })
    const pantalla = await texto(capa(a.page))
    console.log(`[eqd3 1] vencida ${quien}: ${pantalla}`)
    expect.soft(pantalla).toMatch(/venci|cerr/i)
    expect.soft(pantalla).not.toMatch(/Tarea entregada|¡|Falta mandar/)
    expect(await filas(a.id)).toBe(0)
    await axe(a.page, `no entregada ${quien}`)
  })

  test(`1 · sesión vencida, ${quien}: no habla de internet${quien === 'cuenta' ? ' y al volver a entrar se manda' : ''}`, async ({ browser }) => {
    const e = await escenario(browser)
    const t = await tarea(e, `eqd3 Sesión ${suf}`, [opcion(1), opcion(2)])
    const a = await alumno(browser, e, quien, 'Ana')
    await empezar(a.page, t)
    await responder(a.page, 1, 2)
    await responder(a.page, 2, 2, false, false)
    // Solo la cookie de la sesión, como cuando vence: el resto del navegador queda igual.
    const antes = (await a.contexto.cookies()).map((c) => c.name)
    if (quien === 'cuenta') await a.contexto.clearCookies({ name: /session-token/ })
    else await a.contexto.clearCookies()
    console.log(`[eqd3 1] sesión ${quien}: cookies ${antes.join()} -> ${(await a.contexto.cookies()).map((c) => c.name).join()}`)
    const respuestas: string[] = []
    a.page.on('response', async (r) => { if (r.url().includes('/api/quiz/save-result')) respuestas.push(`${r.status()} ${(await r.text().catch(() => '')).slice(0, 120)}`) })
    await barra(a.page).getByRole('button', { name: /^Ver resultados/ }).click()
    await expect.poll(() => respuestas.length, { timeout: 90_000 }).toBeGreaterThan(0)
    await a.page.waitForTimeout(5000)
    const pantalla = await texto(capa(a.page))
    const guardado = await a.page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('maestria:pendiente:') || k.startsWith('maestria:rechazado:')).map((k) => k.split(':')[1]))
    console.log(`[eqd3 1] sesión ${quien}: ${JSON.stringify(respuestas)} · en el equipo ${JSON.stringify(guardado)} · ${pantalla}`)
    const titulo = quien === 'cuenta' ? PR.sinMandar.tarea.titulo : PR.sinMandar.invitado.titulo(true)
    await expect.soft(capa(a.page).getByRole('heading', { name: titulo })).toBeVisible()
    expect.soft(pantalla).toContain(quien === 'cuenta' ? PR.sinMandar.tarea.detalleSinSesion : PR.sinMandar.invitado.detalle(true))
    expect.soft(pantalla, 'no habla de internet').not.toMatch(/internet|conexión|señal/i)
    expect(await filas(a.id)).toBe(0)
    await axe(a.page, `sesión vencida ${quien}`)
    if (quien !== 'cuenta') return
    const otra = await a.contexto.newPage()
    await entrarConId(otra, a.id)
    await ir(otra, '/aulas')
    await otra.waitForTimeout(30_000)
    console.log(`[eqd3 1] tras volver a entrar: filas ${await filas(a.id)} · ${(await texto(contenido(otra))).slice(0, 400)}`)
    expect.soft(await filas(a.id), 'al volver a entrar se manda').toBe(1)
  })
}

// ── 2 · Pedido lento ────────────────────────────────────────────────────────────────────────────

for (const clase of ['tarea', 'diagnóstico'] as const) {
  test(`2 · save-result tarda más de 20 s (${clase}): «Mandando tu tarea…», reintento y una sola fila`, async ({ browser }) => {
    const diag = clase === 'diagnóstico'
    const e = await escenario(browser)
    const t = await tarea(e, `eqd3 Lento ${suf}`, [opcion(1), opcion(2)])
    if (diag) await comoDiagnostico(e, t)
    const a = await alumno(browser, e, 'cuenta', 'Lu')
    const { page, contexto } = a

    // Abrir la tarea con poca señal: a los 6 segundos se avisa.
    await ir(page, '/aulas')
    await page.route('**/api/student/assignments/*', async (r) => { await new Promise((ok) => setTimeout(ok, 10_000)); await r.continue().catch(() => {}) })
    await contenido(page).getByRole('listitem').filter({ hasText: t.titulo }).getByRole('button', { name: /^Empezar/ }).click()
    await expect.soft(contenido(page).locator('[data-abriendo-lento]'), 'aviso de apertura lenta').toHaveText(MIS_TAREAS_ALUMNO.abriendoLento, { timeout: 9_000 })
    await abierta(page)
    await page.unroute('**/api/student/assignments/*')

    // La tarea se responde sin red (sin corrección todavía) y se termina con la red lenta.
    if (!diag) await contexto.setOffline(true)
    await responder(page, 1, 2, diag)
    await responder(page, 2, 2, diag, false)
    let pedidos = 0
    const estados: string[] = []
    await page.route(SAVE, async (r) => {
      pedidos += 1
      if (pedidos > 1) return r.continue()
      // El primero llega al servidor y la respuesta se demora: el equipo lo corta a los 20 s y reintenta.
      const resp = await r.fetch({ timeout: 90_000 })
      estados.push(`primero ${resp.status()}`)
      await new Promise((ok) => setTimeout(ok, 24_000))
      await r.fulfill({ response: resp }).catch(() => {})
    })
    await contexto.setOffline(false)
    const inicio = Date.now()
    await barra(page).getByRole('button', { name: diag ? DIAGNOSTICO.alumno.terminar : /^Ver resultados/ }).click()
    await expect.soft(capa(page).getByRole('heading', { name: PR.mandando.titulo })).toBeVisible({ timeout: 15_000 })
    console.log(`[eqd3 2] ${clase} en viaje: ${await texto(capa(page))}`)
    if (diag) expect.soft(await texto(capa(page))).not.toMatch(SIN_NOTA)
    await expect.poll(() => pedidos, { timeout: 60_000 }).toBeGreaterThanOrEqual(2)
    console.log(`[eqd3 2] ${clase}: reintento a los ${Math.round((Date.now() - inicio) / 1000)} s · ${estados.join()}`)
    await expect(capa(page).getByRole('heading', { name: new RegExp(`${PR.mandando.titulo}|${PR.sinMandar.tarea.titulo}`) })).toHaveCount(0, { timeout: 60_000 })
    await page.waitForTimeout(6000)
    console.log(`[eqd3 2] ${clase} al final: ${await texto(capa(page))}`)
    expect(await filas(a.id), 'una sola fila').toBe(1)
  })
}

// ── 3 · Mis tareas y Mi progreso sin red ────────────────────────────────────────────────────────

test('3 · Mis tareas con una entrega guardada y sin lista; Mi progreso sin red no dice «Iniciá sesión»', async ({ browser }) => {
  const e = await escenario(browser)
  const t = await tarea(e, `eqd3 Guardada ${suf}`, [opcion(1), opcion(2)])
  const a = await alumno(browser, e, 'cuenta', 'Mo')
  const { page, contexto } = a
  await empezar(page, t)
  await contexto.setOffline(true)
  await responder(page, 1, 2)
  await responder(page, 2, 2)
  await expect(capa(page).getByRole('heading', { name: PR.sinMandar.tarea.titulo })).toBeVisible({ timeout: 90_000 })

  // Sin red de verdad, «Continuar» vuelve a Mis tareas.
  await capa(page).getByRole('button', { name: /^Continuar/ }).click()
  await expect.soft(contenido(page).locator('[data-entrega-guardada]')).toHaveText(MIS_TAREAS_ALUMNO.entregaGuardada(1), { timeout: 30_000 })
  console.log(`[eqd3 3] Mis tareas sin red: ${await texto(contenido(page))}`)
  await axe(page, 'mis tareas sin red')
  await contexto.setOffline(false)
  await expect.soft(contenido(page).getByRole('listitem').filter({ hasText: t.titulo }).first(), 'la lista se carga sola').toBeVisible({ timeout: 60_000 })
  await expect.poll(() => filas(a.id), { timeout: 60_000 }).toBe(1)
  await expect.soft(contenido(page).locator('[data-entrega-guardada]')).toHaveCount(0)

  // Mi progreso ya abierto y se corta la red: al volver a la pestaña next-auth no puede preguntar por la sesión.
  await ir(page, '/history')
  await contexto.setOffline(true)
  await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')) })
  await page.waitForTimeout(8000)
  const abierto = await texto(contenido(page))
  console.log(`[eqd3 3] Mi progreso abierto, sin red: ${abierto.slice(0, 500)}`)
  expect.soft(abierto).not.toContain('Iniciá sesión')
  await contexto.setOffline(false)
  await expect.soft(contenido(page).getByRole('tab', { name: /^Lo que hice/ })).toBeVisible({ timeout: 60_000 })

  const cortar = async (r: import('@playwright/test').Route) => r.abort('internetdisconnected')
  // Mi progreso sin red: ni la sesión ni la lista se pueden pedir.
  await contexto.route('**/api/auth/session', cortar)
  await contexto.route('**/api/quiz/history**', cortar)
  await ir(page, '/history')
  await page.waitForTimeout(5000)
  const progreso = await texto(contenido(page))
  console.log(`[eqd3 3] Mi progreso sin red: ${progreso}`)
  expect.soft(progreso).toContain('No pudimos conectarnos')
  expect.soft(progreso).not.toContain('Iniciá sesión')
  await axe(page, 'mi progreso sin red')
  await contexto.unroute('**/api/auth/session', cortar)
  await contexto.unroute('**/api/quiz/history**', cortar)
  await contexto.setOffline(true)
  await contexto.setOffline(false)
  await expect.soft(contenido(page).getByRole('tab', { name: /^Lo que hice/ }), 'vuelve sola').toBeVisible({ timeout: 60_000 })
})

// ── 4 · Fórmulas y nombres ──────────────────────────────────────────────────────────────────────

const POLINOMIO = '$$P(x)=3x^7-5x^6+2x^5-8x^4+x^3-4x^2+9x-11+12x^8-13x^9+14x^{10}$$'
const LARGUISIMO = `$$${Array.from({ length: 30 }, (_, i) => `${i + 2}x^{${i + 1}}`).join('+')}$$`

test('4 · a 390: la fórmula ancha avisa, difumina, toma foco y las flechas no cambian de pregunta; la que entra, nada', async ({ browser }) => {
  const e = await escenario(browser)
  const t = await tarea(e, `eqd3 Fórmulas ${suf}`, [opcion(1, { question: `eqd3 ¿Cuánto es 1 + 1? ${POLINOMIO}` }), opcion(2, { question: 'eqd3 ¿Cuánto es 2 + 2? $x^2+1$' })])
  const a = await alumno(browser, e, 'cuenta', 'Fo')
  const { page } = a
  await empezar(page, t)
  const formula = capa(page).locator('[data-formula-deslizable]')
  await expect(formula).toHaveCount(1, { timeout: 30_000 })
  await expect(capa(page).getByText(FORMULA_ANCHA.desliza)).toBeVisible()
  const estilo = () => formula.evaluate((el) => { const s = getComputedStyle(el); return { mascara: s.maskImage, contorno: `${s.outlineStyle} ${s.outlineWidth}`, sobra: el.scrollWidth - el.clientWidth, corrida: el.scrollLeft, conFoco: el === document.activeElement } })
  const antes = await estilo()
  expect.soft(antes.mascara, 'difuminado').toContain('gradient')
  expect.soft(await desborde(page)).toBeLessThanOrEqual(0)
  await page.screenshot({ path: archivo('d5-formula-ancha-390') })
  await axe(page, 'fórmula ancha')
  let llego = false
  for (let i = 0; i < 15 && !llego; i++) {
    await page.keyboard.press('Tab')
    llego = (await estilo()).conFoco
  }
  expect(llego, 'Tab llega a la fórmula').toBe(true)
  const conFoco = await estilo()
  expect.soft(conFoco.contorno, 'contorno visible').toMatch(/^solid [1-9]/)
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(600)
  const corrida = await estilo()
  console.log(`[eqd3 4] antes ${JSON.stringify(antes)} · foco ${JSON.stringify(conFoco)} · tras flechas ${JSON.stringify(corrida)}`)
  expect.soft(corrida.corrida).toBeGreaterThan(0)
  await expect.soft(capa(page).getByText('1/2', { exact: true })).toBeVisible()
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowLeft')
  await expect.soft(capa(page).getByText('1/2', { exact: true })).toBeVisible()
  await responder(page, 1, 2)
  await expect(capa(page).getByText('¿Cuánto es 2 + 2?')).toBeVisible()
  await expect(capa(page).locator('.katex').first()).toBeVisible()
  await expect.soft(formula, 'la que entra no avisa').toHaveCount(0)
  await expect.soft(capa(page).getByText(FORMULA_ANCHA.desliza)).toHaveCount(0)
})

test('4 · a 1280 con mouse: arrastrar la barra de una fórmula dentro de una opción no la elige', async () => {
  // Con barras de desplazamiento de verdad: el navegador sin cabeza las esconde.
  const navegador = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] })
  try {
    const e = await escenario(navegador)
    const t = await tarea(e, `eqd3 Opción ancha ${suf}`, [opcion(1, { options: [LARGUISIMO, '3', '4', '5'] })])
    const a = await alumno(navegador, e, 'cuenta', 'Ra', 1280)
    const { page } = a
    await empezar(page, t)
    const formula = capa(page).locator('[data-formula-deslizable]')
    await expect(formula).toHaveCount(1, { timeout: 30_000 })
    const m = await formula.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, ancho: r.width, alto: r.height, barra: (el as HTMLElement).offsetHeight - el.clientHeight, sobra: el.scrollWidth - el.clientWidth } })
    console.log(`[eqd3 4] opción a 1280: ${JSON.stringify(m)}`)
    expect.soft(m.barra, 'con mouse se ve la barra').toBeGreaterThan(0)
    await page.screenshot({ path: archivo('d5-formula-en-opcion-1280') })
    const yBarra = m.y + m.alto - Math.max(m.barra, 4) / 2
    await page.mouse.move(m.x + 30, yBarra)
    await page.mouse.down()
    await page.mouse.move(m.x + m.ancho / 2, yBarra, { steps: 10 })
    await page.mouse.up()
    await page.waitForTimeout(600)
    const corrida = await formula.evaluate((el) => el.scrollLeft)
    const elegida = await capa(page).getByRole('radio', { checked: true }).count()
    console.log(`[eqd3 4] tras arrastrar: corrida ${corrida}, opciones elegidas ${elegida}`)
    expect.soft(corrida).toBeGreaterThan(0)
    expect.soft(elegida, 'arrastrar la barra no elige').toBe(0)
  } finally {
    for (const c of contextos) await c.close().catch(() => {})
    await navegador.close()
  }
})

test('4 · nombres de 80 letras sin espacios no ensanchan: Mis tareas, link del grupo, resultados y Mi progreso', async ({ browser }) => {
  const e = await escenario(browser)
  const largo = (l: string) => `eqd3${l.repeat(76)}`
  const t = await tarea(e, `eqd3 Largos ${suf}`, [opcion(1)])
  const a = await alumno(browser, e, 'cuenta', 'Nom')
  await sql`UPDATE users SET name = ${largo('D')} WHERE id = ${e.docenteId}`
  await sql`UPDATE users SET name = ${largo('N')} WHERE id = ${a.id}`
  await sql`UPDATE classroom_members SET display_name = ${largo('N')} WHERE user_id = ${a.id}`
  await sql`UPDATE classrooms SET name = ${largo('G')} WHERE id = ${e.grupoId}`
  await sql`UPDATE teacher_programs SET subject_name = ${largo('M')}, units = ${JSON.stringify([{ id: 'u1', name: largo('U'), topics: [{ id: 't1', name: largo('T') }] }])}::jsonb WHERE id = ${e.programaId}`
  await sql`UPDATE teacher_quizzes SET title = ${largo('Q')}, subject_name = ${largo('M')}, questions = jsonb_set(questions, '{0,topicName}', ${JSON.stringify(largo('T'))}::jsonb) WHERE id = ${t.quizId}`
  const { page } = a
  const medir = async (donde: string, p: Page = page) => {
    await p.waitForTimeout(1000)
    const sobra = await desborde(p)
    // Lo que se sale de la pantalla sin un contenedor que lo recorte.
    const fuera = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('h1,h2,h3,h4,p,span,button,a,li')].filter((el) => el.getClientRects().length && el.getBoundingClientRect().right > innerWidth + 1 && !el.closest('.sr-only, .truncate, [class*="overflow"]')).slice(0, 3).map((el) => `${el.tagName} ${(el.textContent ?? '').slice(0, 25)}`))
    console.log(`[eqd3 4] ${donde}: sobra ${sobra} · fuera ${JSON.stringify(fuera)}`)
    if (sobra > 0) console.log(`[eqd3 4] ${donde}, quién: ${await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('body *')].filter((el) => el.getBoundingClientRect().right > innerWidth + 1 && el.parentElement!.getBoundingClientRect().right <= innerWidth + 1 && el.getClientRects().length).slice(0, 4).map((el) => `${el.outerHTML.slice(0, 160)} EN ${el.closest('section,[role=region],[role=dialog],nav,header')?.outerHTML.slice(0, 120)} texto ${(el.textContent ?? '').slice(0, 30)} ancho ${Math.round(el.getBoundingClientRect().width)}`).join(' || '))}`)
    expect.soft(sobra, `${donde}: scrollWidth == clientWidth`).toBe(0)
    expect.soft(fuera, `${donde}: nada cortado a la derecha`).toEqual([])
  }
  await ir(page, '/aulas')
  await expect(contenido(page).getByRole('button', { name: /^Empezar/ })).toBeVisible({ timeout: 60_000 })
  await medir('Mis tareas')
  await axe(page, 'mis tareas con nombres largos')
  const fuera = await (await contextoNuevo(browser)).newPage()
  await ir(fuera, `/aula/${e.codigo}`)
  await medir('link del grupo', fuera)
  await contenido(page).getByRole('button', { name: /^Empezar/ }).click()
  await expect(capa(page).getByRole('radio').first()).toBeVisible({ timeout: 90_000 })
  await medir('cuestionario')
  await responder(page, 1, 1)
  await expect(capa(page).getByText(/1 de 1/)).toBeVisible({ timeout: 60_000 })
  await medir('resultados')
  await capa(page).getByRole('button', { name: /Correctas/ }).first().click()
  await medir('resultados con el detalle')
  await ir(page, '/history')
  await expect(contenido(page).locator('[data-intento]').first()).toBeVisible({ timeout: 60_000 })
  await medir('Mi progreso')
  await contenido(page).locator('[data-intento]').first().click()
  await medir('Mi progreso, intento abierto')
  await contenido(page).getByRole('tab', { name: /^Por tema/ }).click()
  await expect(contenido(page).getByRole('tabpanel')).toContainText('eqd3MMM', { timeout: 60_000 })
  await medir('Mi progreso, por tema')
})

// ── 5 y 6 · Acostado y gráfico ──────────────────────────────────────────────────────────────────

test('5 y 6 · a 844×390 el cuestionario deja lugar y los botones miden 44; la leyenda del gráfico sin «^»', async ({ browser }) => {
  const e = await escenario(browser)
  const grafico = { expresiones: ['x^2-2', '0,5x^2'], dominio: [-3, 3] }
  const t = await tarea(e, `eqd3 Gráfico ${suf}`, [opcion(1, { grafico }), opcion(2)])
  const a = await alumno(browser, e, 'cuenta', 'Gi', 844, 390)
  const { page } = a
  await empezar(page, t)
  const medir = () =>
    page.evaluate(() => {
      const capaEl = document.querySelector('[role=dialog]') as HTMLElement
      const h = capaEl.querySelector('[data-quiz-header]')!.getBoundingClientRect()
      const b = capaEl.querySelector('[data-quiz-action-bar]')!.getBoundingClientRect()
      const chicos = [...capaEl.querySelectorAll<HTMLElement>('button, [role=radio]')].filter((x) => x.getClientRects().length && !x.closest('.sr-only')).map((x) => ({ n: (x.getAttribute('aria-label') ?? x.textContent ?? '').trim().slice(0, 30), an: Math.round(x.getBoundingClientRect().width), al: Math.round(x.getBoundingClientRect().height) })).filter((x) => x.al < 44 || x.an < 44)
      return { encabezado: Math.round(h.height), barra: Math.round(b.height), util: Math.round(b.top - h.bottom), chicos }
    })
  await quieto(page).catch(() => {})
  const antes = await medir()
  console.log(`[eqd3 5] sin responder: ${JSON.stringify(antes)}`)
  expect.soft(antes.util, 'alto útil (antes 194)').toBeGreaterThan(194)
  expect.soft(antes.chicos, 'botones de 44 px').toEqual([])
  await page.screenshot({ path: archivo('d6-acostado-844x390') })
  await axe(page, 'cuestionario acostado')

  const leyenda = capa(page).locator('figcaption')
  await leyenda.scrollIntoViewIfNeeded()
  await expect(leyenda.locator('.katex')).toHaveCount(2, { timeout: 30_000 })
  const visible = plano(await leyenda.evaluate((el) => { const c = el.cloneNode(true) as HTMLElement; c.querySelectorAll('.katex-mathml').forEach((x) => x.remove()); return c.textContent ?? '' }))
  console.log(`[eqd3 6] leyenda: ${visible}`)
  expect.soft(visible).not.toContain('^')
  await capa(page).getByRole('radio').first().click()
  await barra(page).getByRole('button', { name: /^Verificar/ }).click()
  await expect(barra(page).getByRole('button', { name: /^Siguiente/ })).toBeVisible({ timeout: 60_000 })
  const despues = await medir()
  console.log(`[eqd3 5] verificada: ${JSON.stringify(despues)}`)
  expect.soft(despues.chicos).toEqual([])
})

// ── 7 · Tareas cerradas ─────────────────────────────────────────────────────────────────────────

test('7 · 40 tareas con 16 cerradas: plegadas; un enlace a una cerrada la abre y la enfoca; una corrección nueva se nota', async ({ browser }) => {
  const e = await escenario(browser)
  const base = await tarea(e, `eqd3 T01 ${suf}`, [opcion(1), { id: `eqd3-corta-${suf}`, topic: 't1', topicName: 'Sumas', type: 'short_answer', question: 'eqd3 ¿Cómo se llama esa propiedad?', acceptedAnswers: ['conmutativa'], explanation: 'Orden.' } as never])
  const ids = [base.asignacionId]
  for (let i = 2; i <= 40; i++) {
    const titulo = `eqd3 T${String(i).padStart(2, '0')} ${suf}`
    const [q] = (await sql`
      INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, pedagogy_context, created_at, updated_at)
      SELECT user_id, teacher_program_id, ${titulo}, subject_name, mode, status, selected_topics, question_count, questions, pedagogy_context, NOW(), NOW() FROM teacher_quizzes WHERE id = ${base.quizId}
      RETURNING id
    `) as { id: number }[]
    const [asg] = (await sql`INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id, max_attempts) VALUES (${e.grupoId}, ${q.id}, 2) RETURNING id`) as { id: number }[]
    ids.push(asg.id)
  }
  const cerradas = ids.slice(0, 16)
  await sql`UPDATE classroom_assignments SET opens_at = NOW() - INTERVAL '5 days', due_at = NOW() - INTERVAL '1 day' WHERE id = ANY(${cerradas})`
  const a = await alumno(browser, e, 'cuenta', 'Za')
  const { page } = a
  const [intento] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id, ungraded_answers)
    VALUES (${a.id}, ${e.materia}, 'practico', ARRAY['Sumas'], 2, 1, 0, 10, true, NOW() - INTERVAL '2 days', ${e.grupoId}, ${ids[4]}, 1) RETURNING id
  `) as { id: number }[]
  const [resp] = (await sql`
    INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, answer_payload, is_correct, explanation, topic_name)
    VALUES (${intento.id}, 1, ${`eqd3-corta-${suf}`}, 'eqd3 ¿Cómo se llama esa propiedad?', 'short_answer', '[]'::jsonb, ${JSON.stringify({ selectedText: 'la del orden', acceptedAnswers: ['conmutativa'] })}::jsonb, NULL, 'Orden.', 'Sumas') RETURNING id
  `) as { id: number }[]
  const rev = await e.docente.request.post('/api/teacher/correcciones/cortas', { data: { respuestaId: resp.id, valoracion: 'bien' }, timeout: 90_000 })
  expect(rev.ok(), await rev.text()).toBe(true)

  await ir(page, '/aulas')
  const plegado = contenido(page).locator('[data-cerradas]')
  await expect(plegado).toBeVisible({ timeout: 90_000 })
  await expect.soft(plegado.locator('summary')).toContainText(MIS_TAREAS_ALUMNO.verCerradas(16))
  await expect.soft(plegado.locator('summary'), 'la corrección se nota desde afuera').toContainText(MIS_TAREAS_ALUMNO.cerradasConCorreccion(1), { timeout: 30_000 })
  await expect.soft(plegado).not.toHaveAttribute('open', '')
  const alto = await plegado.locator('summary').evaluate((s) => s.getBoundingClientRect().height)
  expect.soft(alto).toBeGreaterThanOrEqual(44)
  console.log(`[eqd3 7] ${plano(await plegado.locator('summary').innerText())} · práctica a ${await contenido(page).getByRole('heading', { name: 'Practicar sin nota' }).evaluate((h) => Math.round(h.getBoundingClientRect().top + scrollY))} px`)
  await axe(page, 'mis tareas con plegado')
  await plegado.locator('summary').scrollIntoViewIfNeeded()
  await page.screenshot({ path: archivo('d7-cerradas-390') })
  await plegado.locator('summary').focus()
  await page.keyboard.press('Enter')
  await expect.soft(plegado).toHaveAttribute('open', '')
  await expect.soft(plegado.getByRole('listitem').first()).toBeVisible()
  await axe(page, 'plegado abierto')

  for (const [cual, asignacion] of [['la primera cerrada', cerradas[0]], ['la corregida', ids[4]]] as const) {
    const titulo = `eqd3 T${String(ids.indexOf(asignacion) + 1).padStart(2, '0')} ${suf}`
    await ir(page, `/aulas?tarea=${asignacion}`)
    await expect(plegado, `${cual}: se abre`).toHaveAttribute('open', '', { timeout: 60_000 })
    const tarjeta = plegado.locator('[data-destacada]')
    await expect.soft(tarjeta, cual).toContainText(titulo)
    await expect.soft(tarjeta, `${cual}: con el foco`).toBeFocused()
    await expect.soft(tarjeta, `${cual}: a la vista`).toBeInViewport()
  }
})

// ── 8 · Letra al 200 % ──────────────────────────────────────────────────────────────────────────

async function letraAl200(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Page.enable')
  await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } })
}

test('8 · letra al 200 % a 390: Hoy de la docente y la barra con los dos roles; resultados sin nada sobre la nota', async ({ browser }) => {
  const e = await escenario(browser)
  const t = await tarea(e, `eqd3 Grande ${suf}`, [opcion(1), opcion(2)])
  const a = await alumno(browser, e, 'cuenta', 'Le')
  await ir(a.page, '/aulas')

  // Resultados primero: deja actividad para «Hoy».
  await letraAl200(a.page)
  await empezar(a.page, t)
  expect(await a.page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('32px')
  await responder(a.page, 1, 2)
  await responder(a.page, 2, 2)
  const nota = capa(a.page).getByText('2 de 2 correctas')
  await expect(nota).toBeVisible({ timeout: 60_000 })
  await a.page.waitForTimeout(4000)
  const tapados = async () =>
    capa(a.page).evaluate((c) => {
      const marca = [...c.querySelectorAll<HTMLElement>('p, span, div')].find((x) => x.textContent?.trim() === '2 de 2 correctas')!
      const tarjeta = marca.closest('[data-slot=card]') as HTMLElement
      tarjeta.scrollIntoView({ block: 'center' })
      const r = tarjeta.getBoundingClientRect()
      const encima = new Set<string>()
      for (let x = r.left + 8; x < r.right - 8; x += 20)
        for (let y = Math.max(r.top + 8, 0); y < Math.min(r.bottom - 8, innerHeight); y += 20) {
          const el = document.elementFromPoint(x, y)
          if (el && !tarjeta.contains(el)) encima.add(`${el.tagName} ${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}`)
        }
      return [...encima]
    })
  const sobre = await tapados()
  console.log(`[eqd3 8] encima de la nota: ${JSON.stringify(sobre)} · desborde ${await desborde(a.page)}`)
  console.log(`[eqd3 8] salen de su tarjeta: ${await capa(a.page).evaluate((c) => [...c.querySelectorAll<HTMLElement>('[data-slot=card]')].flatMap((card) => { const r = card.getBoundingClientRect(); return [...card.querySelectorAll<HTMLElement>('*')].filter((x) => x.getClientRects().length && x.getBoundingClientRect().right > r.right + 1 && x.parentElement!.getBoundingClientRect().right <= r.right + 1 && !x.closest('svg')).map((x) => `${x.outerHTML.slice(0, 200)} · de más ${Math.round(x.getBoundingClientRect().right - r.right)}`) }).slice(0, 4).join(' || '))}`)
  // La barra fija de abajo tapa por definición lo que pasa por detrás: se mira con la tarjeta centrada.
  expect.soft(sobre.filter((x) => !/Historial|Continuar|Qué hacer ahora/.test(x)), 'nada encima de la nota').toEqual([])
  expect.soft(await desborde(a.page)).toBeLessThanOrEqual(0)
  await a.page.screenshot({ path: archivo('d8-resultados-200') })
  await axe(a.page, 'resultados al 200')

  const contexto = await contextoNuevo(browser)
  await contexto.addCookies([{ name: 'maestria_inicio', value: 'ambos', url: BASE }])
  const page = await contexto.newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => { await b.click() })
  await entrarConId(page, e.docenteId)
  await letraAl200(page)
  await ir(page, '/teacher')
  await page.waitForTimeout(5000)
  const nav = page.getByRole('navigation', { name: 'Principal, barra de abajo' })
  const barraDeAbajo = await nav.getByRole('link').evaluateAll((as) => as.map((x) => { const r = x.getBoundingClientRect(); return { t: x.textContent?.trim(), izq: Math.round(r.left), der: Math.round(r.right), al: Math.round(r.height), letra: getComputedStyle(x).fontSize, cortado: x.scrollWidth - x.clientWidth } }))
  console.log(`[eqd3 8] barra: ${JSON.stringify(barraDeAbajo)}`)
  expect.soft(barraDeAbajo, 'los dos roles: cinco destinos').toHaveProperty('length', 5)
  for (const x of barraDeAbajo) {
    expect.soft(x.cortado, `«${x.t}» entra en su lugar`).toBeLessThanOrEqual(0)
    expect.soft(x.der, `«${x.t}» dentro de la pantalla`).toBeLessThanOrEqual(390)
  }
  const cortados = await contenido(page).evaluate((m) => [...m.querySelectorAll<HTMLElement>('button, a, h1, h2, h3, p, span')].filter((x) => x.getClientRects().length && !x.closest('.sr-only, .truncate') && (x.getBoundingClientRect().right > innerWidth + 1 || (getComputedStyle(x).overflowX === 'hidden' && x.scrollWidth > x.clientWidth + 1))).slice(0, 8).map((x) => (x.textContent ?? '').trim().slice(0, 40)))
  console.log(`[eqd3 8] Hoy: desborde ${await desborde(page)} · cortados ${JSON.stringify(cortados)}`)
  expect.soft(await desborde(page)).toBeLessThanOrEqual(0)
  expect.soft(cortados).toEqual([])
  await page.screenshot({ path: archivo('d8-hoy-200') })
  await axe(page, 'Hoy al 200')
})
