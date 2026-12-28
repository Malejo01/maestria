/**
 * EQD6.2 en el navegador: el alumno que vuelve después de faltar. Sesión vencida al verificar una respuesta corta, Mis tareas con
 * cerradas, la campanita y «Deshacer» un reparto. Datos `eqd6-` creados y borrados por el spec. Sin IA: la corta se responde con la
 * respuesta aceptada (se corrige sin IA) y las rutas de IA se cortan o se simulan. Los links personales no se imprimen.
 *
 *   E2E_BASE=http://localhost:3410 npx playwright test e2e/eqd6-volver-despues-de-faltar.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { AVISOS, CUESTIONARIO_A_PANTALLA, CUESTIONARIO_EMPEZADO, MIS_TAREAS_ALUMNO, REPARTO, SESION_VENCIDA } from '../lib/textos'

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
  for (const id of alumnos) await sql`DELETE FROM quiz_attempts WHERE user_id = ${id}`
  for (const id of docentes) await borrarTodo(sql, id, alumnos)
  for (const id of alumnos) await sql`DELETE FROM users WHERE id = ${id}`
})

async function contextoNuevo(browser: Browser, ancho = 390, alto = 844) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: alto }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(c)
  await sinPrimeraVez(c)
  for (const ia of ['**/api/explain-error', '**/api/generate-quiz', '**/api/quiz/grade-short-answer', '**/api/quiz/pista']) await c.route(ia, (r) => r.abort())
  return c
}
async function pedir<R>(page: Page, ruta: string, data: object): Promise<R> {
  const r = await page.request.post(ruta, { data, timeout: 90_000 })
  expect(r.ok(), `${ruta}: ${r.status()} ${await r.text()}`).toBe(true)
  return (await r.json()) as R
}
async function ir(page: Page, ruta: string) {
  await page.goto(ruta, { timeout: 90_000 })
  await esperarHidratacion(page)
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
}
const quieta = async (page: Page) => {
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
  await page.waitForTimeout(3000)
}
const archivo = (n: string) => `${carpetaDeCapturas('eqd')}/${n}.png`
const plano = (s: string) => s.replace(/\s+/g, ' ').trim()
const texto = async (l: Locator) => plano(await l.innerText())
const desborde = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
async function axe(page: Page, donde: string) {
  for (const tema of ['claro', 'oscuro']) {
    await page.evaluate((t) => { document.documentElement.dataset.theme = t }, tema)
    await page.waitForTimeout(700)
    let fallo = ''
    await sinViolacionesGraves(page, `${donde} (${tema})`).catch((e: Error) => { fallo = plano(e.message).slice(0, 900) })
    expect.soft(fallo, `axe ${donde} ${tema}`).toBe('')
  }
  await page.evaluate(() => { document.documentElement.dataset.theme = 'claro' })
  await page.waitForTimeout(700)
}

const temas = [{ id: 't1', name: 'Sumas' }]
const opcion = (n: number) => ({ id: `eqd6-o${n}-${suf}`, topic: 't1', topicName: 'Sumas', type: 'multiple_choice', question: `eqd6 ¿Cuánto es ${n} + ${n}?`, options: [`${n * 2}`, `${n * 2 + 1}`, `${n * 2 + 2}`, `${n * 2 + 3}`], correctAnswer: 0, explanation: 'Se suman.' })
const CORTA = 'eqd6 ¿Qué animal dice miau?'
const corta = () => ({ id: `eqd6-c-${suf}`, topic: 't1', topicName: 'Sumas', type: 'short_answer', question: CORTA, acceptedAnswers: ['gato'], explanation: 'El gato maúlla.' })

async function escenario(browser: Browser) {
  const docenteId = `eqd6-doc-${suf}`
  await crearDocente(sql, { id: docenteId, nombre: 'eqd6 Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(docenteId)
  const page = await (await contextoNuevo(browser, 1280, 800)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => { await b.click() })
  await entrarConId(page, docenteId)
  const materia = `eqd6 Mate ${suf}`
  const { program } = await pedir<{ program: { id: number } }>(page, '/api/teacher/programs', {
    subjectName: materia,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: program.id, name: `eqd6 Curso ${suf}` })
  return { docente: page, docenteId, materia, programaId: program.id, grupoId: classroom.id, codigo: classroom.join_code }
}
type Escenario = Awaited<ReturnType<typeof escenario>>

async function tarea(e: Escenario, titulo: string, preguntas: object[]) {
  const { quiz } = await pedir<{ quiz: { id: number } }>(e.docente, '/api/teacher/quizzes', {
    teacherProgramId: e.programaId, title: titulo, subjectName: e.materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: preguntas.length, questions: preguntas,
  })
  await pedir(e.docente, `/api/teacher/classrooms/${e.grupoId}/assignments`, { teacherQuizId: quiz.id, maxAttempts: 2 })
  const [fila] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${e.grupoId} AND teacher_quiz_id = ${quiz.id}`) as { id: number }[]
  return { quizId: quiz.id, asignacionId: fila.id, titulo }
}
type Tarea = Awaited<ReturnType<typeof tarea>>

type Quien = 'cuenta' | 'invitado'
async function alumno(browser: Browser, e: Escenario, quien: Quien, apodo: string) {
  const nombre = `eqd6 ${apodo} ${suf}`
  const contexto = await contextoNuevo(browser)
  const page = await contexto.newPage()
  let id = `eqd6-al-${apodo.toLowerCase()}-${suf}`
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
  return { id, contexto, page }
}

const capa = (page: Page) => page.getByRole('dialog', { name: CUESTIONARIO_A_PANTALLA.etiqueta })
const barra = (page: Page) => capa(page).locator('[data-quiz-action-bar]')
const tarjeta = (page: Page, titulo: string) => contenido(page).getByRole('listitem').filter({ hasText: titulo }).first()

async function abrir(page: Page, titulo: string) {
  await ir(page, '/aulas')
  await tarjeta(page, titulo).getByRole('button', { name: /^(Empezar|Seguir|Continuar)/ }).click()
  await expect(capa(page)).toBeVisible({ timeout: 90_000 })
}
async function responderOpcion(page: Page, n: number, ultimo: boolean) {
  await expect(capa(page).getByText(`¿Cuánto es ${n} + ${n}?`)).toBeVisible({ timeout: 60_000 })
  await capa(page).getByRole('radio').first().click()
  await barra(page).getByRole('button', { name: /^Verificar/ }).click()
  await barra(page).getByRole('button', { name: ultimo ? /^Ver resultados/ : /^Siguiente/ }).click({ timeout: 60_000 })
}
async function escribirCorta(page: Page) {
  await expect(capa(page).getByText(CORTA)).toBeVisible({ timeout: 60_000 })
  await capa(page).getByRole('textbox').first().fill('gato')
}
const filas = async (userId: string) => ((await sql`SELECT COUNT(*)::int AS n FROM quiz_attempts WHERE user_id = ${userId}`) as { n: number }[])[0].n

/** Deja la pantalla en «se venció la sesión al verificar la corta». `posicion`: la corta es la primera o la última. */
async function vencerAlVerificar(browser: Browser, quien: Quien, posicion: 'primera' | 'última') {
  const e = await escenario(browser)
  const t = await tarea(e, `eqd6 Sesión ${suf}`, posicion === 'primera' ? [corta(), opcion(1)] : [opcion(1), corta()])
  const a = await alumno(browser, e, quien, 'Ana')
  await abrir(a.page, t.titulo)
  if (posicion === 'última') await responderOpcion(a.page, 1, false)
  await escribirCorta(a.page)
  await quieta(a.page)
  if (quien === 'cuenta') await a.contexto.clearCookies({ name: /session-token/ })
  else await a.contexto.clearCookies()
  await barra(a.page).getByRole('button', { name: /^Verificar/ }).click()
  await expect(capa(a.page).getByText(/Tu sesión venció/).first()).toBeVisible({ timeout: 60_000 })
  await a.page.waitForTimeout(1500)
  console.log(`[eqd6 1] ${quien} ${posicion}, vencida: ${(await texto(capa(a.page))).slice(0, 600)}`)
  return { e, t, a }
}

/** Ya de vuelta en /aulas: llega a la pregunta (anota qué hubo que tocar), la termina y comprueba la entrega. */
async function retomarYTerminar(page: Page, t: Tarea, userId: string, posicion: 'primera' | 'última', como: string) {
  await page.waitForTimeout(4000)
  const pasos: string[] = []
  if (!(await capa(page).isVisible())) {
    const boton = tarjeta(page, t.titulo).getByRole('button', { name: /^(Empezar|Seguir|Continuar)/ })
    pasos.push(`tocar «${plano(await boton.innerText())}»`)
    await boton.click()
    await expect(capa(page)).toBeVisible({ timeout: 90_000 })
  }
  const seguir = page.getByRole('button', { name: CUESTIONARIO_EMPEZADO.seguir, exact: true })
  const campo = capa(page).getByRole('textbox').first()
  await expect(seguir.or(campo).first()).toBeVisible({ timeout: 60_000 })
  if (await seguir.isVisible()) {
    pasos.push(`«${CUESTIONARIO_EMPEZADO.seguir}»`)
    await seguir.click()
  }
  await expect(capa(page).getByText(CORTA), 'vuelve a ESA pregunta').toBeVisible({ timeout: 60_000 })
  const escrito = await campo.inputValue()
  console.log(`[eqd6 1] ${como} ${posicion}: pasos [${pasos.join(' · ')}] · escrito «${escrito}» · ${(await texto(capa(page))).slice(0, 160)}`)
  expect.soft(escrito, 'con lo escrito').toBe('gato')
  if (!escrito) await campo.fill('gato')
  await barra(page).getByRole('button', { name: /^Verificar/ }).click()
  const ultimo = posicion === 'última'
  await barra(page).getByRole('button', { name: ultimo ? /^Ver resultados/ : /^Siguiente/ }).click({ timeout: 60_000 })
  if (!ultimo) await responderOpcion(page, 1, true)
  await expect.poll(() => filas(userId), { timeout: 60_000, message: 'se entrega' }).toBe(1)
  const respuestas = (await sql`SELECT a.question_type, a.is_correct FROM quiz_answers a JOIN quiz_attempts q ON q.id = a.quiz_attempt_id WHERE q.user_id = ${userId} ORDER BY a.question_index`) as { question_type: string; is_correct: boolean | null }[]
  console.log(`[eqd6 1] ${como} ${posicion}: entregada ${JSON.stringify(respuestas)}`)
  expect.soft(respuestas).toHaveLength(2)
  expect.soft(respuestas.every((r) => r.is_correct === true), 'las dos bien').toBe(true)
}

// ── 1 y 2 · Sesión vencida ──────────────────────────────────────────────────────────────────────

for (const posicion of ['primera', 'última'] as const) {
  for (const como of ['botón', 'recarga'] as const) {
    test(`1 · cuenta, corta ${posicion}, ${como}: vuelve a esa pregunta con lo escrito y entrega`, async ({ browser }) => {
      const { t, a } = await vencerAlVerificar(browser, 'cuenta', posicion)
      const { page } = a
      const volver = capa(page).getByRole('button', { name: SESION_VENCIDA.accion, exact: true })
      await expect.soft(capa(page).getByText(SESION_VENCIDA.volvesAEstaPregunta)).toBeVisible()
      await expect.soft(volver).toBeVisible()
      await expect.soft(capa(page).getByRole('button', { name: /Reintentar/ })).toHaveCount(0)

      if (como === 'botón' && posicion === 'primera') {
        const sigue = barra(page).getByRole('button', { name: /^(Siguiente|Ver resultados)/ })
        const estilo = (l: Locator) => l.evaluate((el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return { fondo: s.backgroundColor, borde: s.borderTopWidth, x: Math.round(r.left), der: Math.round(r.right), y: Math.round(r.top), abajo: Math.round(r.bottom), alto: Math.round(r.height) } })
        for (const [ancho, altoV] of [[390, 844], [768, 1024], [1024, 768]]) {
          await page.setViewportSize({ width: ancho, height: altoV })
          await page.waitForTimeout(800)
          await volver.scrollIntoViewIfNeeded()
          const [v, s] = [await estilo(volver), await estilo(sigue)]
          const aviso = await estilo(capa(page).getByText(SESION_VENCIDA.volvesAEstaPregunta))
          console.log(`[eqd6 2] ${ancho}: volver ${JSON.stringify(v)} · siguiente ${JSON.stringify(s)} · aviso ${JSON.stringify(aviso)} · desborde ${await desborde(page)}`)
          for (const [n, b] of [['volver', v], ['siguiente', s]] as const) {
            expect.soft(b.x >= 0 && b.der <= ancho && b.y >= 0 && b.abajo <= altoV, `${n} entra a ${ancho}`).toBe(true)
            expect.soft(b.alto, `${n} 44 px`).toBeGreaterThanOrEqual(44)
          }
          expect.soft(aviso.der).toBeLessThanOrEqual(ancho)
          expect.soft(await desborde(page)).toBeLessThanOrEqual(0)
          expect.soft(v.fondo, 'principal: con fondo lleno').not.toBe(s.fondo)
          expect.soft(parseFloat(s.borde), 'el otro va con borde').toBeGreaterThan(0)
          if (ancho === 390) await page.screenshot({ path: archivo('e6-sesion-vencida-390') })
        }
        await page.setViewportSize({ width: 390, height: 844 })
        await axe(page, 'sesión vencida al verificar')
      }

      if (como === 'botón') {
        await volver.click()
        await page.waitForURL(/sign-in/, { timeout: 60_000 })
        const vuelta = new URL(page.url()).searchParams.get('callbackUrl') ?? '(sin)'
        console.log(`[eqd6 1] callbackUrl ${vuelta}`)
        await entrarConId(page, a.id)
        await ir(page, vuelta.startsWith('/') ? vuelta : '/aulas')
      } else {
        await page.reload({ timeout: 90_000 })
        await esperarHidratacion(page)
        console.log(`[eqd6 1] recargar sin sesión: ${new URL(page.url()).pathname}`)
        await entrarConId(page, a.id)
        await ir(page, '/aulas')
      }
      await retomarYTerminar(page, t, a.id, posicion, como)
    })
  }

  test(`1 · invitado, corta ${posicion}: dice que la responde de nuevo y no promete más`, async ({ browser }) => {
    const { e, t, a } = await vencerAlVerificar(browser, 'invitado', posicion)
    const { page } = a
    await expect.soft(capa(page).getByText(SESION_VENCIDA.vasAResponderDeNuevo)).toBeVisible()
    await expect.soft(capa(page).getByText(SESION_VENCIDA.detalleInvitadoEnLaPregunta)).toBeVisible()
    await expect.soft(capa(page).getByRole('button', { name: SESION_VENCIDA.accion, exact: true })).toHaveCount(0)
    await expect.soft(capa(page).getByRole('button', { name: /Reintentar/ })).toHaveCount(0)
    expect.soft(await texto(capa(page))).not.toContain(SESION_VENCIDA.volvesAEstaPregunta)
    expect.soft(await desborde(page)).toBeLessThanOrEqual(0)
    await page.close()
    const { token } = await pedir<{ token: string }>(e.docente, '/api/teacher/links-personales', { classroomId: e.grupoId, userId: a.id })
    const otra = await a.contexto.newPage()
    await otra.goto(`/aula/p/${token}`, { timeout: 90_000 }).catch(() => { throw new Error('no abrió el link personal') })
    await esperarHidratacion(otra)
    await retomarYTerminar(otra, t, a.id, posicion, 'invitado con link')
  })
}

// ── 3 y 4 · Mis tareas y campanita ──────────────────────────────────────────────────────────────

test('3 · Mis tareas: «Cerradas», «No la entregaste» solo a quien corresponde, practicar y pedidos al abrir', async ({ browser }) => {
  const e = await escenario(browser)
  const faltada = await tarea(e, `eqd6 Faltada ${suf}`, [opcion(1), opcion(2)])
  const hecha = await tarea(e, `eqd6 Hecha ${suf}`, [opcion(1)])
  await tarea(e, `eqd6 Abierta ${suf}`, [opcion(1)])
  const a = await alumno(browser, e, 'cuenta', 'Ana')
  await sql`UPDATE classroom_members SET joined_at = NOW() - INTERVAL '30 days' WHERE user_id = ${a.id}`
  const cerrar = (id: number) => sql`UPDATE classroom_assignments SET created_at = NOW() - INTERVAL '20 days', opens_at = NOW() - INTERVAL '20 days', due_at = NOW() - INTERVAL '10 days' WHERE id = ${id}`
  await abrir(a.page, hecha.titulo)
  await responderOpcion(a.page, 1, true)
  await expect.poll(() => filas(a.id), { timeout: 60_000 }).toBe(1)
  await sql`UPDATE quiz_attempts SET completed_at = NOW() - INTERVAL '11 days' WHERE user_id = ${a.id}`
  await cerrar(faltada.asignacionId)
  await cerrar(hecha.asignacionId)
  const tarde = await alumno(browser, e, 'cuenta', 'Beto')

  const { page } = a
  const pedidos: string[] = []
  page.on('request', (r) => { if (r.url().includes('/api/student/practica-extra')) pedidos.push(r.method()) })
  const titulo = contenido(page).getByRole('heading', { name: MIS_TAREAS_ALUMNO.cerradas, exact: true })
  for (const [ancho, alto] of [[390, 844], [768, 1024], [1024, 768]]) {
    await page.setViewportSize({ width: ancho, height: alto })
    await ir(page, '/aulas')
    await expect(titulo).toBeVisible({ timeout: 60_000 })
    await expect.soft(tarjeta(page, faltada.titulo)).toContainText(MIS_TAREAS_ALUMNO.noLaEntregaste)
    await expect.soft(tarjeta(page, hecha.titulo), 'la entregó').not.toContainText(MIS_TAREAS_ALUMNO.noLaEntregaste)
    await expect.soft(contenido(page).getByText(MIS_TAREAS_ALUMNO.noLaEntregaste)).toHaveCount(1)
    const orden = await texto(contenido(page))
    const [iA, iC, iF, iH] = [orden.indexOf(`eqd6 Abierta`), orden.indexOf(MIS_TAREAS_ALUMNO.cerradas), orden.indexOf(faltada.titulo), orden.indexOf(hecha.titulo)]
    expect.soft(iA < iC && iC < iF && iC < iH, `abierta arriba del título y cerradas abajo (${[iA, iC, iF, iH]})`).toBe(true)
    expect.soft(await desborde(page)).toBeLessThanOrEqual(0)
    if (ancho === 768) await page.screenshot({ path: archivo('e6-cerradas-768') })
    await axe(page, `mis tareas cerradas ${ancho}`)
  }
  await page.setViewportSize({ width: 390, height: 844 })

  await ir(tarde.page, '/aulas')
  await expect(contenido(tarde.page).getByRole('heading', { name: MIS_TAREAS_ALUMNO.cerradas, exact: true })).toBeVisible({ timeout: 60_000 })
  await expect.soft(contenido(tarde.page).getByText(MIS_TAREAS_ALUMNO.noLaEntregaste), 'se sumó tarde').toHaveCount(0)
  console.log(`[eqd6 3] sumado tarde: ${(await texto(contenido(tarde.page))).slice(0, 500)}`)

  // «Practicar los mismos temas»: la generación va simulada.
  await a.contexto.unroute('**/api/generate-quiz')
  await a.contexto.route('**/api/generate-quiz', (r) => r.fulfill({ json: { questions: [{ ...opcion(3), id: `eqd6-p-${suf}` }] } }))
  await ir(page, '/aulas')
  const practicar = contenido(page).getByRole('button', { name: new RegExp(MIS_TAREAS_ALUMNO.practicarLosMismos) })
  await practicar.first().scrollIntoViewIfNeeded()
  await expect(practicar.first(), 'ofrece practicar').toBeVisible({ timeout: 30_000 })
  const cuantos = await practicar.count()
  console.log(`[eqd6 3] botones de practicar: ${cuantos}`)
  expect.soft(cuantos).toBe(1)
  await practicar.first().click()
  await expect(capa(page).getByText('¿Cuánto es 3 + 3?'), 'abre la práctica').toBeVisible({ timeout: 60_000 })

  // Más de 5 cerradas: plegadas, y no se pide nada hasta abrir.
  for (let i = 1; i <= 6; i++) await cerrar((await tarea(e, `eqd6 Vieja ${i} ${suf}`, [opcion(1)])).asignacionId)
  const limpia = await a.contexto.newPage()
  const nuevos: string[] = []
  limpia.on('request', (r) => { if (r.url().includes('/api/student/practica-extra')) nuevos.push(r.method()) })
  await ir(limpia, '/aulas')
  const plegado = contenido(limpia).locator('details[data-cerradas]')
  await expect(plegado).toBeVisible({ timeout: 60_000 })
  await limpia.mouse.wheel(0, 4000)
  await limpia.waitForTimeout(6000)
  console.log(`[eqd6 3] plegado «${plano(await plegado.locator('summary').innerText())}» · practica-extra antes de abrir: ${nuevos.length}`)
  expect.soft(nuevos, 'sin pedidos con el plegado cerrado').toEqual([])
  await plegado.locator('summary').click()
  await limpia.waitForTimeout(1000)
  const alAbrir = nuevos.length
  for (let i = 0; i < 12; i++) await limpia.mouse.wheel(0, 500).then(() => limpia.waitForTimeout(400))
  await limpia.waitForTimeout(3000)
  console.log(`[eqd6 3] practica-extra al abrir: ${alAbrir}, tras recorrer: ${nuevos.length}`)
  expect.soft(nuevos.length, 'al abrir y recorrer, se pide').toBeGreaterThan(0)
  await expect.soft(contenido(limpia).getByRole('heading', { name: MIS_TAREAS_ALUMNO.cerradas, exact: true })).toBeVisible()
})

test('4 · campanita: «Tarea nueva, ya cerrada»', async ({ browser }) => {
  const e = await escenario(browser)
  const a = await alumno(browser, e, 'cuenta', 'Ana')
  await sql`UPDATE classroom_members SET joined_at = NOW() - INTERVAL '5 days' WHERE user_id = ${a.id}`
  const cerrada = await tarea(e, `eqd6 Pasada ${suf}`, [opcion(1)])
  const abierta = await tarea(e, `eqd6 Vigente ${suf}`, [opcion(1)])
  await sql`UPDATE classroom_assignments SET created_at = NOW() - INTERVAL '2 days', opens_at = NOW() - INTERVAL '2 days', due_at = NOW() - INTERVAL '1 hour' WHERE id = ${cerrada.asignacionId}`
  const { page } = a
  await ir(page, '/aulas')
  await page.getByRole('button', { name: /^Avisos/ }).click()
  const panel = page.getByRole('dialog', { name: AVISOS.titulo })
  await expect(panel.getByText(cerrada.titulo)).toBeVisible({ timeout: 30_000 })
  const avisos = await panel.locator('[data-aviso]').allInnerTexts()
  console.log(`[eqd6 4] avisos: ${JSON.stringify(avisos.map(plano))}`)
  const de = (t: string) => panel.locator('[data-aviso]').filter({ hasText: t })
  await expect.soft(de(cerrada.titulo)).toContainText('Tarea nueva, ya cerrada')
  await expect.soft(de(abierta.titulo)).not.toContainText('ya cerrada')
  await page.waitForTimeout(800)
  await axe(page, 'campanita')
})

// ── 5 · «Deshacer» un reparto ───────────────────────────────────────────────────────────────────

test('5 · «Deshacer» con uno que ya entregó: los demás dejan de verla y el suyo queda', async ({ browser }) => {
  const e = await escenario(browser)
  const otra = await tarea(e, `eqd6 Otra ${suf}`, [opcion(1)])
  const diag = await tarea(e, `eqd6 Diagnóstico ${suf}`, [opcion(1)])
  const practica = await tarea(e, `eqd6 Práctica ${suf}`, [opcion(1), opcion(2)])
  const [d] = (await sql`INSERT INTO diagnosticos (teacher_id, classroom_id, teacher_program_id, modo) VALUES (${e.docenteId}, ${e.grupoId}, ${e.programaId}, 'integral') RETURNING id`) as { id: number }[]
  await sql`UPDATE teacher_quizzes SET tipo = 'diagnostico', diagnostico_id = ${d.id} WHERE id = ${diag.quizId}`
  const ana = await alumno(browser, e, 'cuenta', 'Ana')
  const beto = await alumno(browser, e, 'cuenta', 'Beto')
  const caro = await alumno(browser, e, 'cuenta', 'Caro')
  const ids = [ana.id, beto.id, caro.id]
  for (const id of ids) {
    await sql`INSERT INTO classroom_assignment_alumnos (assignment_id, user_id) VALUES (${practica.asignacionId}, ${id})`
    await sql`INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
      VALUES (${id}, ${e.materia}, 'practico', ARRAY['Sumas'], 1, 0, 1, 0, false, NOW() - INTERVAL '1 day', ${e.grupoId}, ${diag.asignacionId})`
  }
  const [r] = (await sql`INSERT INTO repartos_de_practica (teacher_id, classroom_id, diagnostico_id) VALUES (${e.docenteId}, ${e.grupoId}, ${d.id}) RETURNING id`) as { id: number }[]
  const plan = { titulo: 'eqd6 Refuerzo', temas: [{ id: 't1', nombre: 'Sumas' }], preguntas: 2 }
  await sql`INSERT INTO reparto_practicas (reparto_id, unidad_id, titulo, plan, user_ids, teacher_quiz_id, assignment_id, asignada_el)
    VALUES (${r.id}, 'u1', 'eqd6 Refuerzo', ${JSON.stringify(plan)}::jsonb, ${ids}::text[], ${practica.quizId}, ${practica.asignacionId}, NOW())`

  // Ana entrega; Caro verifica una y la deja.
  await abrir(ana.page, practica.titulo)
  await responderOpcion(ana.page, 1, false)
  await responderOpcion(ana.page, 2, true)
  await expect.poll(async () => ((await sql`SELECT COUNT(*)::int AS n FROM quiz_attempts WHERE user_id = ${ana.id} AND assignment_id = ${practica.asignacionId}`) as { n: number }[])[0].n, { timeout: 60_000 }).toBe(1)
  await abrir(caro.page, practica.titulo)
  await capa(caro.page).getByRole('radio').first().click()
  await barra(caro.page).getByRole('button', { name: /^Verificar/ }).click()
  await expect(barra(caro.page).getByRole('button', { name: /^Siguiente/ })).toBeVisible({ timeout: 60_000 })
  await ir(beto.page, '/aulas')
  await expect(tarjeta(beto.page, practica.titulo)).toBeVisible({ timeout: 60_000 })

  const foto = async () => ({
    practica: (await sql`SELECT (due_at IS NOT NULL AND due_at <= NOW()) AS cerrada FROM classroom_assignments WHERE id = ${practica.asignacionId}`) as { cerrada: boolean }[],
    lista: ((await sql`SELECT user_id FROM classroom_assignment_alumnos WHERE assignment_id = ${practica.asignacionId} ORDER BY user_id`) as { user_id: string }[]).map((f) => f.user_id.split('-')[2]),
    otra: (await sql`SELECT due_at, opens_at, max_attempts, updated_at FROM classroom_assignments WHERE id = ${otra.asignacionId}`)[0],
    intentos: (await sql`SELECT user_id, score::float AS score, correct_answers FROM quiz_attempts WHERE assignment_id = ${practica.asignacionId}`) as { user_id: string }[],
  })
  const antes = await foto()

  const docente = e.docente
  await ir(docente, `/teacher/grupos/${e.grupoId}?pesta%C3%B1a=diagnosticos`)
  await contenido(docente).getByRole('button', { name: REPARTO.deshacer.boton }).click({ timeout: 60_000 })
  await contenido(docente).getByRole('button', { name: REPARTO.deshacer.confirmarBoton }).click()
  await expect.poll(async () => (await foto()).practica[0]?.cerrada, { timeout: 60_000, message: 'se cierra' }).toBe(true)
  await docente.waitForTimeout(2000)
  const despues = await foto()
  console.log(`[eqd6 5] base antes ${JSON.stringify({ lista: antes.lista, cerrada: antes.practica[0].cerrada, intentos: antes.intentos.length })} · después ${JSON.stringify({ lista: despues.lista, cerrada: despues.practica[0].cerrada, intentos: despues.intentos.length })}`)
  console.log(`[eqd6 5] docente: ${(await texto(contenido(docente))).match(/[^.]*(cerr|retir|deshic)[^.]*\./i)?.[0] ?? '(sin mensaje)'}`)
  expect.soft(despues.lista, 'quedan quienes la entregaron o la empezaron').toEqual(['ana', 'caro'])
  expect.soft(despues.otra, 'la otra tarea no cambia').toEqual(antes.otra)
  expect.soft(despues.intentos).toEqual(antes.intentos)

  for (const [quien, a] of [['ana', ana], ['beto', beto], ['caro', caro]] as const) {
    await ir(a.page, '/aulas')
    await expect(tarjeta(a.page, otra.titulo)).toBeVisible({ timeout: 60_000 })
    const visto = await texto(contenido(a.page))
    console.log(`[eqd6 5] ${quien}: ${visto.slice(0, 450)}`)
    if (quien === 'beto') expect.soft(visto, 'beto deja de verla').not.toContain(practica.titulo)
    if (quien === 'ana') {
      expect.soft(visto).toContain(practica.titulo)
      expect.soft(visto).not.toContain(MIS_TAREAS_ALUMNO.noLaEntregaste)
      await ir(a.page, '/history')
      await expect.soft(contenido(a.page).locator('[data-intento]').filter({ hasText: practica.titulo }), 'conserva su resultado').toBeVisible({ timeout: 60_000 })
    }
  }
  await ir(beto.page, '/history')
  await expect.soft(contenido(beto.page).getByText(practica.titulo)).toHaveCount(0)
})
