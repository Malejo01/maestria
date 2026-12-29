/**
 * EQD8 en el navegador: el invitado que crea su cuenta, el link de un grupo cerrado, el link a una tarea que no está, la docente
 * con su propio código, la docente sumada que no se cuenta, la vista de alumno, el buscador y la ayuda. Datos `eqd8-` creados y
 * borrados por el spec; las rutas de IA se cortan.
 *
 *   E2E_BASE=http://localhost:3410 npx playwright test e2e/eqd8-pantallas-secundarias.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { BUSCADOR_DE_LA_BARRA as BUSCADOR, ENTRADA, GRUPO, MODALIDAD, MIS_TAREAS_ALUMNO, ONBOARDING_ALUMNO, TRASPASO_COMPARTIDO, VISTA_PREVIA_SIN_TAREAS } from '../lib/textos'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

let sql: Sql
let suf = ''
let docentes: string[] = []
let alumnos: string[] = []
let contextos: BrowserContext[] = []

test.beforeEach(async () => {
  test.setTimeout(600_000)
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
  await sql`DELETE FROM users WHERE id = ANY(${alumnos}::text[])`
})

const ANCHOS = [390, 1280] as const
const alto = (a: number) => (a === 390 ? 844 : 800)

async function contextoNuevo(browser: Browser, ancho: number) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: alto(ancho) }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(c)
  await sinPrimeraVez(c)
  for (const ia of ['**/api/explain-error', '**/api/generate-quiz', '**/api/quiz/grade-short-answer', '**/api/quiz/pista', '**/api/teacher/correcciones/*/sugerir', '**/api/ayuda/preguntar']) await c.route(ia, (r) => r.abort())
  return c
}
async function pagina(c: BrowserContext) {
  const page = await c.newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => { await b.click() })
  return page
}
async function pedir<R>(page: Page, ruta: string, data: object): Promise<R> {
  const r = await page.request.post(ruta, { data, timeout: 90_000 })
  expect(r.ok(), `${ruta}: ${r.status()} ${await r.text()}`).toBe(true)
  return (await r.json()) as R
}
async function leer<R>(page: Page, ruta: string): Promise<R> {
  const r = await page.request.get(ruta, { timeout: 90_000 })
  expect(r.ok(), `${ruta}: ${r.status()} ${await r.text()}`).toBe(true)
  return (await r.json()) as R
}
async function ir(page: Page, ruta: string) {
  await page.goto(ruta, { timeout: 120_000 })
  await esperarHidratacion(page)
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
}
const plano = (s: string) => s.replace(/\s+/g, ' ').trim()
const cuerpo = async (page: Page) => plano(await page.evaluate(() => (document.getElementById('contenido') ?? document.querySelector('main') ?? document.body).innerText))
const desborde = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const captura = (page: Page, n: string) => page.screenshot({ path: `${carpetaDeCapturas('eqd')}/${n}.png` })
async function axe(page: Page, donde: string) {
  for (const tema of ['claro', 'oscuro']) {
    await page.evaluate((t) => { document.documentElement.dataset.theme = t }, tema)
    await page.waitForTimeout(700)
    let fallo = ''
    await sinViolacionesGraves(page, `${donde} (${tema})`).catch((e: Error) => { fallo = plano(e.message).slice(0, 900) })
    expect.soft(fallo, `axe ${donde} ${tema}`).toBe('')
  }
  await page.evaluate(() => { document.documentElement.dataset.theme = 'claro' })
  await page.waitForTimeout(500)
}
/** Anota si un texto se vio alguna vez, aunque haya sido un instante. */
async function vigilar(page: Page, texto: string) {
  await page.evaluate((t) => {
    const w = window as unknown as { __visto?: boolean }
    w.__visto = false
    new MutationObserver(() => { if (document.body.innerText.includes(t)) w.__visto = true }).observe(document.body, { childList: true, subtree: true, characterData: true })
  }, texto)
}
const seVio = (page: Page) => page.evaluate(() => (window as unknown as { __visto?: boolean }).__visto === true)

async function docente(browser: Browser, apodo = 'doc', modalidad: 'curso' | 'particular' = 'curso', ancho = 1280) {
  const id = `eqd8-${apodo}-${suf}`
  const nombre = apodo === 'doc' ? 'eqd8 Docente Prueba' : `eqd8 Colega Prueba`
  await crearDocente(sql, { id, nombre, modalidad, planPago: true, nivelPlan: 5 })
  docentes.push(id)
  const page = await pagina(await contextoNuevo(browser, ancho))
  await entrarConId(page, id)
  return { id, nombre, page }
}
const temas = [{ id: 't1', name: 'Sumas' }]
async function materiaPorApi(page: Page, materia = `eqd8 Mate ${suf}`) {
  const { program } = await pedir<{ program: { id: number } }>(page, '/api/teacher/programs', {
    subjectName: materia,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })
  return { materia, programaId: program.id }
}
async function cursoPorApi(page: Page, programaId: number, nombre = `eqd8 Curso A ${suf}`) {
  return (await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: programaId, name: nombre })).classroom
}
const mc = (n: number) => ({ id: `eqd8-q${n}-${suf}`, topic: 't1', topicName: 'Sumas', question: `eqd8 ¿Cuánto es ${n} + 1?`, explanation: 'Se suman.', type: 'multiple_choice', options: [`${n + 1}`, 'cero', 'diez', 'cien'], correctAnswer: 0 })
async function guardarTarea(page: Page, programaId: number, materia: string, titulo: string) {
  const preguntas = [mc(1), mc(2)]
  const { quiz } = await pedir<{ quiz: { id: number } }>(page, '/api/teacher/quizzes', {
    teacherProgramId: programaId, title: titulo, subjectName: materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: preguntas.length, questions: preguntas,
  })
  return quiz.id
}
async function mandar(page: Page, cursoId: number, quizId: number) {
  await pedir(page, `/api/teacher/classrooms/${cursoId}/assignments`, { teacherQuizId: quizId, maxAttempts: 3 })
  const [f] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${cursoId} AND teacher_quiz_id = ${quizId}`) as { id: number }[]
  return f.id
}
async function escenario(browser: Browser) {
  const d = await docente(browser)
  const { materia, programaId } = await materiaPorApi(d.page)
  const curso = await cursoPorApi(d.page, programaId)
  const titulo = `eqd8 Tarea uno ${suf}`
  const quizId = await guardarTarea(d.page, programaId, materia, titulo)
  const asignacion = await mandar(d.page, curso.id, quizId)
  return { d, materia, programaId, curso, titulo, quizId, asignacion }
}
async function cuenta(clave: string, nombre: string, onboarded = true) {
  const id = `eqd8-al-${clave}-${suf}`
  alumnos.push(id)
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, ${onboarded ? 'ALUMNO' : null}, ${onboarded}, NOW(), NOW())`
  return { id, nombre }
}
async function invitado(browser: Browser, codigo: string, nombre: string, ancho: number) {
  const c = await contextoNuevo(browser, ancho)
  const page = await pagina(c)
  await pedir(page, '/api/classrooms/join', { code: codigo, displayName: nombre })
  const { id } = await leer<{ id: string }>(page, '/api/student/viewer')
  alumnos.push(id)
  return { c, page, id, nombre }
}
/** El invitado hace la tarea por la pantalla: la primera bien, la segunda mal. */
async function hacerLaTarea(page: Page, titulo: string) {
  await ir(page, '/aulas')
  await contenido(page).getByRole('listitem').filter({ hasText: titulo }).first().getByRole('button', { name: /^Empezar/ }).click()
  const capa = page.getByRole('dialog').first()
  const barra = capa.locator('[data-quiz-action-bar]')
  for (let i = 0; i < 2; i++) {
    await capa.getByRole('radio').nth(0).waitFor({ timeout: 60_000 })
    const enunciado = plano(await capa.innerText())
    const n = enunciado.includes('1 + 1') ? 1 : 2
    await capa.getByRole('radio').filter({ hasText: n === 1 ? `${n + 1}` : 'cero' }).first().click()
    const verificar = barra.getByRole('button', { name: /^Verificar/ })
    if (await verificar.count()) await verificar.click()
    const guardada = i === 1 ? page.waitForResponse((r) => r.url().includes('/api/quiz/save-result'), { timeout: 90_000 }) : null
    await barra.getByRole('button', { name: /^(Siguiente|Ver resultados|Terminar)/ }).first().click({ timeout: 60_000 })
    await guardada
  }
}
const intentosDe = async (id: string) => ((await sql`SELECT COUNT(*)::int AS n FROM quiz_attempts WHERE user_id = ${id}`) as { n: number }[])[0].n
const gruposDe = async (id: string) => (await sql`SELECT classroom_id, status FROM classroom_members WHERE user_id = ${id}`) as { classroom_id: number; status: string }[]

/** De la portada a la segunda pantalla de la bienvenida del alumno. */
async function hastaElSegundoPaso(page: Page, desde = '/') {
  await ir(page, desde)
  // L58 (C692): sin código de un link recordado, el primer paso dice «Tengo un código».
  const seguir = page.getByRole('button', { name: ONBOARDING_ALUMNO.seguir, exact: true }).or(page.getByRole('button', { name: ONBOARDING_ALUMNO.conCodigo, exact: true }))
  const soyAlumno = page.getByRole('button', { name: /Soy alumno/ })
  await expect(seguir.or(soyAlumno)).toBeVisible({ timeout: 90_000 })
  if (await soyAlumno.isVisible()) await soyAlumno.click()
  await seguir.click()
}

// ── 1 ───────────────────────────────────────────────────────────────────────────────────────────

// L58 (C692): «Me preparo solo» desde el primer paso no se saltea el traspaso.
test('1 · el invitado que elige «Me preparo solo» en el primer paso se lleva tareas y notas', async ({ browser }) => {
  const e = await escenario(browser)
  const inv = await invitado(browser, e.curso.join_code, 'Carla Prueba', ANCHOS[0])
  await hacerLaTarea(inv.page, e.titulo)
  const yo = await cuenta('carla', 'Carla Cuenta', false)
  await ir(inv.page, '/')
  // Sin el código del link en el navegador: es el único caso en que el primer paso ofrece prepararse solo.
  await inv.page.evaluate(() => { localStorage.clear(); sessionStorage.clear() })
  await entrarConId(inv.page, yo.id)
  await ir(inv.page, '/')
  const soyAlumno = inv.page.getByRole('button', { name: /Soy alumno/ })
  const solo = inv.page.getByRole('button', { name: ONBOARDING_ALUMNO.mePreparo, exact: true })
  await expect(solo.or(soyAlumno)).toBeVisible({ timeout: 90_000 })
  if (await soyAlumno.isVisible()) await soyAlumno.click()
  await solo.click()
  await inv.page.waitForURL(/\/autodidacta/, { timeout: 120_000 })
  expect.soft(await intentosDe(yo.id), 'el intento está en la cuenta').toBe(1)
  expect.soft(await intentosDe(inv.id), 'no quedó nada en el invitado').toBe(0)
  expect.soft(await gruposDe(yo.id)).toEqual([{ classroom_id: e.curso.id, status: 'active' }])
})

for (const ancho of ANCHOS) {
  for (const [sufijo, desde] of [['', '/'], [' y vuelve a /aulas', '/aulas']]) test(`1 · a ${ancho}: el invitado que crea su cuenta${sufijo} no escribe el código y se lleva tareas y notas`, async ({ browser }) => {
    const e = await escenario(browser)
    const inv = await invitado(browser, e.curso.join_code, 'Bruno Prueba', ancho)
    await hacerLaTarea(inv.page, e.titulo)
    expect(await intentosDe(inv.id)).toBe(1)

    const yo = await cuenta('bruno', 'Bruno Cuenta', false)
    await ir(inv.page, '/')
    await entrarConId(inv.page, yo.id)
    await hastaElSegundoPaso(inv.page, desde)
    await expect.soft(inv.page.getByRole('heading', { name: ONBOARDING_ALUMNO.grupo.yaEstas.titulo }), 'ya está en el grupo').toBeVisible({ timeout: 90_000 })
    await expect.soft(inv.page.getByRole('textbox', { name: ONBOARDING_ALUMNO.grupo.etiqueta }), 'no pide código').toHaveCount(0)
    const texto = await cuerpo(inv.page)
    console.log(`[eqd8 1 ${ancho}] paso 2: ${texto}`)
    expect.soft(texto, 'lee que ya están en su cuenta').toContain(ONBOARDING_ALUMNO.traspasado)
    expect.soft(await desborde(inv.page)).toBeLessThanOrEqual(0)
    await captura(inv.page, `eqd8-1-bienvenida-${ancho}${desde === '/' ? '' : '-aulas'}`)
    await axe(inv.page, `bienvenida ${ancho}`)

    // Es cierto.
    expect.soft(await intentosDe(yo.id), 'el intento está en la cuenta').toBe(1)
    expect.soft(await intentosDe(inv.id), 'no quedó nada en el invitado').toBe(0)
    expect.soft(await gruposDe(yo.id)).toEqual([{ classroom_id: e.curso.id, status: 'active' }])
    const quien = async (cuando: string) => {
      const s = await (await inv.page.request.get('/api/auth/session')).json()
      const l = (await (await inv.page.request.get('/api/student/classrooms')).json()) as { classrooms?: unknown[]; viewer?: unknown }
      console.log(`[eqd8 1 ${ancho}] ${cuando}: sesión ${JSON.stringify(s?.user ? { id: s.user.id, role: s.user.role, isOnboarded: s.user.isOnboarded } : s)} · grupos ${l.classrooms?.length} · viewer ${JSON.stringify(l.viewer)}`)
    }
    await quien('en el paso 2')

    const pedidos: string[] = []
    inv.page.on('response', (r) => { if (/\/api\/|\/aulas/.test(r.url())) pedidos.push(`${r.request().method()} ${r.url().replace(BASE, '')} ${r.status()}`) })
    await inv.page.getByRole('button', { name: ONBOARDING_ALUMNO.seguir, exact: true }).click()
    await vigilar(inv.page, 'Todavía no estás en ningún grupo')
    await inv.page.getByRole('button', { name: ONBOARDING_ALUMNO.tareas.boton }).click()
    await inv.page.waitForURL(/\/aulas/, { timeout: 120_000 })
    await inv.page.waitForTimeout(8_000)
    expect.soft(await seVio(inv.page), '«Todavía no estás en ningún grupo» no se vio ni un instante').toBe(false)
    console.log(`[eqd8 1 ${ancho}] pedidos tras «Ir a mis tareas»: ${pedidos.join(' | ')}`)
    console.log(`[eqd8 1 ${ancho}] base: ${JSON.stringify(await sql`SELECT role, is_onboarded FROM users WHERE id = ${yo.id}`)}`)
    await captura(inv.page, `eqd8-1-mis-tareas-${ancho}${desde === '/' ? '' : '-aulas'}`)
    await quien('en /aulas tras la bienvenida')
    await expect.soft(contenido(inv.page).getByRole('listitem').filter({ hasText: e.titulo }).first(), 'la tarea está en Mis tareas').toBeVisible({ timeout: 60_000 })
    console.log(`[eqd8 1 ${ancho} ${desde}] Mis tareas: ${(await cuerpo(inv.page)).slice(0, 500)}`)
    await ir(inv.page, '/aulas')
    await inv.page.waitForTimeout(5_000)
    console.log(`[eqd8 1 ${ancho}] Mis tareas tras recargar: ${(await cuerpo(inv.page)).slice(0, 300)}`)
    await quien('tras recargar')
    await ir(inv.page, '/history')
    const historial = await cuerpo(inv.page)
    console.log(`[eqd8 1 ${ancho}] Mi progreso: ${historial.slice(0, 500)}`)
    expect.soft(historial, 'la nota está en Mi progreso').toMatch(/eqd8 Mate/)
    const fin = (await (await inv.page.request.get('/api/auth/session')).json()) as { user?: { role?: string; isOnboarded?: boolean } }
    console.log(`[eqd8 1 ${ancho}] sesión al final: ${fin.user?.role} ${fin.user?.isOnboarded}`)
    expect.soft(fin.user?.isOnboarded, 'la sesión quedó con la bienvenida hecha').toBe(true)
  })

  test(`1 · a ${ancho}: otra persona con otro nombre en ese navegador, nada se mueve sin confirmar`, async ({ browser }) => {
    const e = await escenario(browser)
    const inv = await invitado(browser, e.curso.join_code, 'Bruno Prueba', ancho)
    await hacerLaTarea(inv.page, e.titulo)
    const yo = await cuenta('carla', 'Carla Cuenta', false)
    await ir(inv.page, '/')
    await entrarConId(inv.page, yo.id)
    const intacto = async (cuando: string) => {
      expect.soft(await intentosDe(inv.id), `${cuando}: el intento sigue en el invitado`).toBe(1)
      expect.soft(await intentosDe(yo.id), `${cuando}: la cuenta no recibe intentos`).toBe(0)
      expect.soft(await gruposDe(yo.id), `${cuando}: la cuenta no queda en el grupo`).toEqual([])
      expect.soft((await gruposDe(inv.id)).length, `${cuando}: el invitado sigue en el grupo`).toBe(1)
    }
    await hastaElSegundoPaso(inv.page)
    await expect.soft(inv.page.getByRole('textbox', { name: ONBOARDING_ALUMNO.grupo.etiqueta }), 'sin grupos propios: el código').toBeVisible({ timeout: 90_000 })
    expect.soft(await cuerpo(inv.page), 'no dice que se traspasó').not.toContain(ONBOARDING_ALUMNO.traspasado)
    await intacto('en la bienvenida')
    await inv.page.getByRole('button', { name: ONBOARDING_ALUMNO.grupo.codigoDespues }).click()
    await inv.page.getByRole('button', { name: ONBOARDING_ALUMNO.tareas.boton }).click()
    await inv.page.waitForURL(/\/aulas/, { timeout: 120_000 })
    await expect.soft(contenido(inv.page).getByRole('button', { name: TRASPASO_COMPARTIDO.si }), 'Mis tareas pregunta').toBeVisible({ timeout: 60_000 })
    const texto = await cuerpo(inv.page)
    console.log(`[eqd8 1b ${ancho}] Mis tareas: ${texto.slice(0, 500)}`)
    expect.soft(texto).toContain(TRASPASO_COMPARTIDO.pregunta('Bruno Prueba'))
    expect.soft(texto, 'no muestra la tarea de la otra persona').not.toContain(e.titulo)
    await captura(inv.page, `eqd8-1b-pregunta-${ancho}`)
    await intacto('con la pregunta a la vista')
    await contenido(inv.page).getByRole('button', { name: TRASPASO_COMPARTIDO.no('Bruno Prueba') }).click()
    await inv.page.waitForTimeout(2_000)
    await ir(inv.page, '/aulas')
    await intacto('después de «No soy»')
  })
}

// ── 1c ──────────────────────────────────────────────────────────────────────────────────────────

// EQD9.2 · Era una carrera: cada recorrido se repite tres veces.
for (const vez of [1, 2, 3]) {
  for (const [quien, ruta, rol] of [['docente', '/teacher', 'DOCENTE'], ['alumna', '/aulas', 'ALUMNO']] as const) {
    test(`1c · alta de ${quien} sin rol que entra por ${ruta}, vez ${vez}: al recargar no vuelve a preguntar`, async ({ browser }) => {
      const page = await pagina(await contextoNuevo(browser, 390))
      const yo = await cuenta(`alta-${quien}-${vez}`, 'eqd8 Alta Prueba', false)
      await ir(page, '/')
      await entrarConId(page, yo.id)
      await ir(page, ruta)
      const soy = page.getByRole('button', { name: quien === 'docente' ? /Soy docente/ : /Soy alumno/ })
      await expect(soy).toBeVisible({ timeout: 90_000 })
      await soy.click()
      if (quien === 'docente') {
        await page.getByRole('radio', { name: new RegExp(MODALIDAD.opciones.curso.titulo) }).click()
      } else {
        await page.getByRole('button', { name: ONBOARDING_ALUMNO.conCodigo, exact: true }).click()
        await page.getByRole('button', { name: ONBOARDING_ALUMNO.grupo.codigoDespues }).click()
        await page.getByRole('button', { name: ONBOARDING_ALUMNO.tareas.boton }).click()
      }
      await expect.poll(async () => ((await sql`SELECT is_onboarded FROM users WHERE id = ${yo.id}`) as { is_onboarded: boolean }[])[0].is_onboarded, { timeout: 90_000 }).toBe(true)
      await page.waitForTimeout(8_000)
      const sesion = async () => ((await (await page.request.get('/api/auth/session')).json()) as { user?: { role: string; isOnboarded: boolean } }).user
      for (const momento of ['antes de recargar', 'tras recargar', 'tras recargar otra vez']) {
        if (momento !== 'antes de recargar') {
          await page.reload({ timeout: 120_000 })
          await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
          await page.waitForTimeout(3_000)
        }
        const s = await sesion()
        const texto = await cuerpo(page)
        console.log(`[eqd8 1c] ${quien} ${vez} ${momento}: ${page.url().replace(BASE, '')} · ${s?.role} ${s?.isOnboarded} · ${texto.slice(0, 80)}`)
        expect.soft([s?.role, s?.isOnboarded], `${momento}: la sesión`).toEqual([rol, true])
        expect.soft(texto, `${momento}: no vuelve a preguntar`).not.toContain(ENTRADA.titulo)
        expect.soft(texto.length, `${momento}: la pantalla tiene contenido`).toBeGreaterThan(20)
      }
    })
  }
}

// ── 2 ───────────────────────────────────────────────────────────────────────────────────────────

for (const ancho of ANCHOS) {
  test(`2 · a ${ancho}: link de un grupo cerrado, solo a quien era parte se le habla de Mis tareas`, async ({ browser }) => {
    const e = await escenario(browser)
    const conSesion = async (clave: string, estado: 'active' | 'removed' | null) => {
      const u = await cuenta(clave, `eqd8 ${clave} Prueba`)
      const page = await pagina(await contextoNuevo(browser, ancho))
      await ir(page, '/')
      await entrarConId(page, u.id)
      if (estado) await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, joined_at, status) VALUES (${e.curso.id}, ${u.id}, ${u.nombre}, NOW() - INTERVAL '5 days', ${estado})`
      return { u, page }
    }
    const miembro = await conSesion('miembro', 'active')
    const [at] = (await sql`
      INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
      VALUES (${miembro.u.id}, ${e.materia}, 'practico', ARRAY['Sumas'], 2, 1, 1, 5, false, NOW() - INTERVAL '1 day', ${e.curso.id}, ${e.asignacion}) RETURNING id`) as { id: number }[]
    expect(at.id).toBeTruthy()
    const inv = await invitado(browser, e.curso.join_code, 'eqd8 Invitado Cerrado', ancho)
    await hacerLaTarea(inv.page, e.titulo)
    const sinHacer = await conSesion('sinhacer', 'active')
    const ajeno = await conSesion('ajeno', null)
    const baja = await conSesion('baja', 'removed')
    const nadie = await pagina(await contextoNuevo(browser, ancho))
    await sql`UPDATE classrooms SET status = 'closed' WHERE id = ${e.curso.id}`

    const casos = [
      { quien: 'miembro con cuenta', page: miembro.page, era: true },
      { quien: 'miembro invitado', page: inv.page, era: true },
      { quien: 'miembro sin nada hecho', page: sinHacer.page, era: true },
      { quien: 'ajeno', page: ajeno.page, era: false },
      { quien: 'dado de baja', page: baja.page, era: false },
      { quien: 'sin sesión', page: nadie, era: false },
    ]
    for (const c of casos) {
      const api = await c.page.request.get(`/api/classrooms/join?code=${e.curso.join_code}`)
      const json = (await api.json()) as Record<string, unknown>
      expect.soft(api.status(), c.quien).toBe(403)
      expect.soft(Object.keys(json).sort(), `${c.quien}: el cuerpo no revela más`).toEqual(c.era ? ['eraParte', 'error'] : ['error'])
      await ir(c.page, `/aula/${e.curso.join_code}`)
      await expect.soft(c.page.getByRole('main').or(c.page.getByRole('heading').first()).first()).toBeVisible()
      const texto = await cuerpo(c.page)
      console.log(`[eqd8 2 ${ancho}] ${c.quien}: ${texto.slice(0, 300)}`)
      expect.soft(texto, `${c.quien}: dice que está cerrado`).toMatch(/cerrado/i)
      expect.soft(texto.includes('Tus tareas de este grupo siguen en Mis tareas.'), `${c.quien}: «Tus tareas de este grupo siguen en Mis tareas.»`).toBe(c.era)
      if (!c.era) expect.soft(texto, `${c.quien}: nada de Mis tareas`).not.toMatch(/Mis tareas/)
      expect.soft(texto, `${c.quien}: no filtra la materia ni las tareas`).not.toContain(e.titulo)
      expect.soft(await desborde(c.page), c.quien).toBeLessThanOrEqual(0)
    }
    await ir(miembro.page, `/aula/${e.curso.join_code}`)
    await captura(miembro.page, `eqd8-2-cerrado-miembro-${ancho}`)
    await axe(miembro.page, `grupo cerrado, miembro ${ancho}`)
    // Y lo que se le promete es cierto.
    for (const c of casos.filter((x) => x.era)) {
      await ir(c.page, `/aula/${e.curso.join_code}`)
      await c.page.getByRole('link', { name: GRUPO.yaEstas.boton }).click()
      await c.page.waitForURL(/\/aulas/, { timeout: 120_000 })
      await esperarHidratacion(c.page)
      await expect.soft(c.page.getByRole('main'), 'termina de cargar').not.toContainText(/(Cargando|Buscando) tus tareas/, { timeout: 90_000 })
      await c.page.waitForTimeout(1_000)
      const texto = await cuerpo(c.page)
      console.log(`[eqd8 2 ${ancho}] ${c.quien} en Mis tareas: ${texto.slice(0, 500)}`)
      if (c.quien !== 'miembro sin nada hecho') expect.soft(texto, `${c.quien}: lo que hizo sigue en Mis tareas`).toContain(e.titulo)
      await captura(c.page, `eqd8-2-mis-tareas-${c.quien.replace(/\W+/g, '-')}-${ancho}`)
    }
  })
}

// ── 3 ───────────────────────────────────────────────────────────────────────────────────────────

for (const ancho of ANCHOS) {
  test(`3 · a ${ancho}: ?tarea= de una borrada avisa; una recién mandada con Mis tareas abierto, no`, async ({ browser }) => {
    const e = await escenario(browser)
    const q2 = await guardarTarea(e.d.page, e.programaId, e.materia, `eqd8 Borrada ${suf}`)
    const borrada = await mandar(e.d.page, e.curso.id, q2)
    await sql`DELETE FROM classroom_assignments WHERE id = ${borrada}`
    const u = await cuenta('ana', 'eqd8 Ana Prueba')
    const conCuenta = await pagina(await contextoNuevo(browser, ancho))
    await ir(conCuenta, '/')
    await entrarConId(conCuenta, u.id)
    await pedir(conCuenta, '/api/classrooms/join', { code: e.curso.join_code })
    const inv = await invitado(browser, e.curso.join_code, 'eqd8 Invitado Link', ancho)
    const aviso = MIS_TAREAS_ALUMNO.laDelLinkNoEsta

    for (const [quien, page] of [['con cuenta', conCuenta], ['invitado', inv.page]] as const) {
      await ir(page, `/aulas?tarea=${borrada}`)
      await expect.soft(contenido(page).locator('p[aria-hidden="true"]').filter({ hasText: aviso }), `${quien}: aviso`).toBeVisible({ timeout: 60_000 })
      expect.soft(await desborde(page)).toBeLessThanOrEqual(0)
      if (quien === 'con cuenta') {
        await captura(page, `eqd8-3-tarea-borrada-${ancho}`)
        await axe(page, `aviso de tarea que no está ${ancho}`)
      }
    }
    // Sin ?tarea y con una que sí está: nada.
    await ir(conCuenta, '/aulas')
    expect.soft(await cuerpo(conCuenta)).not.toContain(aviso)
    await ir(conCuenta, `/aulas?tarea=${e.asignacion}`)
    await conCuenta.waitForTimeout(2_000)
    expect.soft(await cuerpo(conCuenta), 'la tarea está').not.toContain(aviso)

    // /aulas ya abierta, se manda otra y llega su link sin recargar.
    for (const [quien, page] of [['con cuenta', conCuenta], ['invitado', inv.page]] as const) {
      await ir(page, '/aulas')
      await expect(contenido(page).getByRole('listitem').filter({ hasText: e.titulo }).first()).toBeVisible({ timeout: 60_000 })
      const titulo = `eqd8 Nueva ${quien} ${suf}`
      const nueva = await mandar(e.d.page, e.curso.id, await guardarTarea(e.d.page, e.programaId, e.materia, titulo))
      await vigilar(page, aviso)
      await page.evaluate((id) => window.history.pushState(null, '', `/aulas?tarea=${id}`), nueva)
      await expect.soft(contenido(page).getByRole('listitem').filter({ hasText: titulo }).first(), `${quien}: la nueva aparece sin recargar`).toBeVisible({ timeout: 60_000 })
      await page.waitForTimeout(3_000)
      expect.soft(await seVio(page), `${quien}: el aviso no salió ni un instante`).toBe(false)
      const tarjeta = await page.evaluate((id) => {
        const t = document.getElementById(`tarea-${id}`)
        const r = t?.getBoundingClientRect()
        return { marcada: t?.hasAttribute('data-destacada') ?? false, aLaVista: r ? r.top < window.innerHeight && r.bottom > 0 : false }
      }, nueva)
      expect.soft(tarjeta, `${quien}: marcada y a la vista`).toEqual({ marcada: true, aLaVista: true })
    }
  })
}

// ── 4 ───────────────────────────────────────────────────────────────────────────────────────────

for (const ancho of ANCHOS) {
  test(`4 · a ${ancho}: la docente con su propio código recibe 403 sin fila; una colega entra bien`, async ({ browser }) => {
    const e = await escenario(browser)
    const filas = async () => (await sql`SELECT user_id, status FROM classroom_members WHERE classroom_id = ${e.curso.id} ORDER BY user_id`) as { user_id: string; status: string }[]
    await e.d.page.setViewportSize({ width: ancho, height: alto(ancho) })

    const r = await e.d.page.request.post('/api/classrooms/join', { data: { code: e.curso.join_code, displayName: e.d.nombre }, timeout: 90_000 })
    const json = (await r.json()) as { grupoPropio?: boolean; error?: string }
    console.log(`[eqd8 4] POST propio ${r.status()} ${JSON.stringify(json)}`)
    expect.soft(r.status()).toBe(403)
    expect.soft(json.grupoPropio).toBe(true)
    expect.soft(await filas(), 'sin fila nueva').toEqual([])

    await ir(e.d.page, `/aula/${e.curso.join_code}`)
    const link = await cuerpo(e.d.page)
    console.log(`[eqd8 4 ${ancho}] la docente en su link: ${link.slice(0, 500)}`)
    await captura(e.d.page, `eqd8-4-su-link-${ancho}`)
    const boton = e.d.page.getByRole('button', { name: /^(Sumarme|Entrar|Unirme)/ })
    if (await boton.count()) {
      await boton.first().click()
      await e.d.page.waitForTimeout(4_000)
      console.log(`[eqd8 4 ${ancho}] después de tocar: ${(await cuerpo(e.d.page)).slice(0, 500)}`)
      await captura(e.d.page, `eqd8-4-su-link-tocado-${ancho}`)
    }
    await ir(e.d.page, `/aulas?codigo=${e.curso.join_code}`)
    const campo = contenido(e.d.page).getByPlaceholder('7K4P2M')
    if (await campo.count()) {
      await campo.fill(e.curso.join_code)
      await contenido(e.d.page).getByRole('button', { name: /^Entrar/ }).click()
      await e.d.page.waitForTimeout(4_000)
      console.log(`[eqd8 4 ${ancho}] código en Mis tareas: ${(await cuerpo(e.d.page)).slice(0, 600)}`)
      await captura(e.d.page, `eqd8-4-su-codigo-${ancho}`)
    }
    expect.soft(await filas(), 'sin fila después de la pantalla').toEqual([])

    // Como invitada en su propio curso y después entra con su cuenta: no queda de alumna.
    const inv = await invitado(browser, e.curso.join_code, 'eqd8 Docente Prueba', ancho)
    await entrarConId(inv.page, e.d.id)
    const claim = await inv.page.request.post('/api/student/guest/claim', { data: { confirmado: true }, timeout: 90_000 })
    console.log(`[eqd8 4] claim propio ${claim.status()} ${await claim.text()}`)
    expect.soft((await filas()).filter((f) => f.user_id === e.d.id && f.status === 'active'), 'no queda alumna activa').toEqual([])
    await sql`DELETE FROM classroom_members WHERE classroom_id = ${e.curso.id}`

    const colega = await docente(browser, 'colega', 'curso', ancho)
    await ir(colega.page, `/aula/${e.curso.join_code}`)
    console.log(`[eqd8 4 ${ancho}] colega en el link: ${(await cuerpo(colega.page)).slice(0, 400)}`)
    const rc = await colega.page.request.post('/api/classrooms/join', { data: { code: e.curso.join_code, displayName: colega.nombre }, timeout: 90_000 })
    expect.soft(rc.status(), await rc.text()).toBeLessThan(300)
    expect.soft(await filas()).toEqual([{ user_id: colega.id, status: 'active' }])
    await ir(colega.page, '/aulas')
    await expect.soft(contenido(colega.page).getByRole('listitem').filter({ hasText: e.titulo }).first(), 'la colega ve la tarea').toBeVisible({ timeout: 60_000 })
    const { classrooms } = await leer<{ classrooms: { id: number; student_count: number }[] }>(e.d.page, '/api/teacher/classrooms')
    expect.soft(classrooms.find((c) => c.id === e.curso.id)?.student_count, 'la colega cuenta como alumna').toBe(1)
  })
}

// ── 5 ───────────────────────────────────────────────────────────────────────────────────────────

test('5 · la docente sumada por SQL y con intento no se cuenta en ninguna pantalla', async ({ browser }) => {
  const e = await escenario(browser)
  const B = await cursoPorApi(e.d.page, e.programaId, `eqd8 Curso B ${suf}`)
  const asignacionB = await mandar(e.d.page, B.id, e.quizId)
  const miembro = (curso: number, id: string, nombre: string) => sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, joined_at, status) VALUES (${curso}, ${id}, ${nombre}, NOW() - INTERVAL '10 days', 'active')`
  const intento = async (userId: string, curso: number, asignacion: number, bien: number) => {
    const [a] = (await sql`
      INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
      VALUES (${userId}, ${e.materia}, 'practico', ARRAY['Sumas'], 2, ${bien}, ${2 - bien}, ${bien * 5}, ${bien * 5 >= 6}, NOW() - INTERVAL '1 day', ${curso}, ${asignacion}) RETURNING id`) as { id: number }[]
    for (let i = 0; i < 2; i++) {
      const ok = i < bien
      await sql`
        INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name)
        VALUES (${a.id}, ${i}, ${`eqd8-q${i + 1}-${suf}`}, ${`eqd8 ¿Cuánto es ${i + 1} + 1?`}, 'multiple_choice', ${JSON.stringify([`${i + 2}`, 'cero', 'diez', 'cien'])}::jsonb, ${ok ? 0 : 1}, 0, ${JSON.stringify({ selectedIndex: ok ? 0 : 1 })}::jsonb, ${ok}, 'Se suman.', 'Sumas')`
    }
  }
  const alumna = await cuenta('ana', 'eqd8 Ana Prueba')
  const alumnaB = await cuenta('beto', 'eqd8 Beto Prueba')
  await miembro(e.curso.id, alumna.id, alumna.nombre)
  await miembro(B.id, alumnaB.id, alumnaB.nombre)
  await miembro(e.curso.id, e.d.id, e.d.nombre)
  await miembro(B.id, e.d.id, e.d.nombre)
  await intento(alumna.id, e.curso.id, e.asignacion, 1)
  await intento(alumnaB.id, B.id, asignacionB, 1)
  await intento(e.d.id, e.curso.id, e.asignacion, 2)
  await intento(e.d.id, B.id, asignacionB, 2)
  const inv = await invitado(browser, e.curso.join_code, 'eqd8 Invitado Cuenta', 390)
  await sql`UPDATE classroom_members SET joined_at = NOW() - INTERVAL '10 days' WHERE user_id = ${inv.id}`
  await sql`INSERT INTO classroom_invitations (classroom_id, nombre) VALUES (${e.curso.id}, 'eqd8 Lista Sin Entrar')`

  const sinDocente = (cosa: unknown, donde: string) => {
    const s = JSON.stringify(cosa)
    expect.soft(s.includes(e.d.id) && !/"teacher/.test(s), `${donde}: el id de la docente`).toBe(false)
    expect.soft(s, `${donde}: el nombre de la docente`).not.toContain(e.d.nombre)
  }
  const base = `/api/teacher/classrooms/${e.curso.id}`
  const lista = await leer<{ classrooms: { id: number; student_count: number; member_count: number; invited_count: number }[] }>(e.d.page, '/api/teacher/classrooms')
  const deA = lista.classrooms.find((c) => c.id === e.curso.id)!
  expect.soft([deA.student_count, deA.member_count, deA.invited_count], 'Mis cursos A').toEqual([3, 2, 1])
  expect.soft(lista.classrooms.find((c) => c.id === B.id)?.student_count, 'Mis cursos B').toBe(1)
  const informe = await leer<{ summary: Record<string, number>; students: unknown[]; topics?: unknown[]; assignments?: unknown[] }>(e.d.page, `${base}/report`)
  console.log(`[eqd8 5] informe: ${JSON.stringify(informe.summary)} · temas ${JSON.stringify(informe.topics)} · tareas ${JSON.stringify(informe.assignments).slice(0, 500)}`)
  sinDocente(informe, 'informe')
  expect.soft([informe.summary.studentCount, informe.summary.invitedCount, informe.summary.totalAttempts, informe.summary.tareasEntregadas, informe.summary.groupAverage], 'resumen').toEqual([2, 1, 1, 1, 5])
  const falta = await leer<{ tareas: { faltan: string[]; total: number }[] }>(e.d.page, `${base}/quien-falta?tareas=${e.asignacion}`)
  console.log(`[eqd8 5] quién falta: ${JSON.stringify(falta)}`)
  sinDocente(falta, 'quién falta')
  const hizo = await leer<unknown>(e.d.page, `${base}/assignments/${e.asignacion}`)
  console.log(`[eqd8 5] quién hizo: ${JSON.stringify(hizo).slice(0, 900)}`)
  sinDocente(hizo, 'quién hizo')
  const vivo = await leer<unknown>(e.d.page, `${base}/assignments/${e.asignacion}/en-vivo`)
  console.log(`[eqd8 5] en vivo: ${JSON.stringify(vivo).slice(0, 700)}`)
  sinDocente(vivo, 'en vivo')

  for (const ancho of ANCHOS) {
    await e.d.page.setViewportSize({ width: ancho, height: alto(ancho) })
    const pantallas = [
      ['mis-cursos', '/teacher?seccion=alumnos&vista=grupos'],
      ['lista', `/teacher/grupos/${e.curso.id}`],
      ['quien-hizo', `/teacher/grupos/${e.curso.id}?pesta%C3%B1a=tareas&tarea=${e.asignacion}`],
      ['temas', `/teacher/grupos/${e.curso.id}?pesta%C3%B1a=temas`],
      ['entregas', '/teacher?seccion=tareas'],
      ['imprimir', `/teacher/grupos/${e.curso.id}/imprimir`],
      ['alumnos', '/teacher?seccion=alumnos'],
      ['hoy', '/teacher'],
    ]
    for (const [nombre, ruta] of pantallas) {
      await ir(e.d.page, ruta)
      await e.d.page.waitForTimeout(3_000)
      const texto = await cuerpo(e.d.page)
      console.log(`[eqd8 5 ${ancho}] ${nombre}: ${texto.slice(0, 900)}`)
      const menciones = [...texto.matchAll(/.{0,60}eqd8 Docente Prueba.{0,40}/g)].map((m) => m[0])
      expect.soft(menciones, `${nombre} a ${ancho}: la docente no aparece`).toEqual([])
      if (nombre === 'entregas') {
        const porCurso = (await contenido(e.d.page).locator('[data-por-curso] li').allInnerTexts()).map(plano)
        console.log(`[eqd8 5 ${ancho}] por curso: ${JSON.stringify(porCurso)}`)
        expect.soft(porCurso.join(' | '), 'entregas del curso A').toMatch(/1 de 3/)
        expect.soft(porCurso.join(' | '), 'entregas del curso B').toMatch(/1 de 1/)
      }
      if (['mis-cursos', 'lista', 'quien-hizo'].includes(nombre)) await captura(e.d.page, `eqd8-5-${nombre}-${ancho}`)
    }
  }
})

// ── 6 ───────────────────────────────────────────────────────────────────────────────────────────

for (const ancho of ANCHOS) {
  test(`6 · a ${ancho}: /aulas en vista previa explica dónde mirar una tarea y el link anda`, async ({ browser }) => {
    const d = await docente(browser, 'doc', 'curso', ancho)
    const { materia, programaId } = await materiaPorApi(d.page)
    const titulo = `eqd8 Para mirar ${suf}`
    await guardarTarea(d.page, programaId, materia, titulo)
    await ir(d.page, '/aulas')
    await expect.soft(contenido(d.page).getByRole('heading', { name: VISTA_PREVIA_SIN_TAREAS.titulo })).toBeVisible({ timeout: 60_000 })
    const texto = await cuerpo(d.page)
    console.log(`[eqd8 6 ${ancho}] ${texto}`)
    expect.soft(texto).toContain(VISTA_PREVIA_SIN_TAREAS.detalle)
    expect.soft(await desborde(d.page)).toBeLessThanOrEqual(0)
    await captura(d.page, `eqd8-6-vista-previa-${ancho}`)
    await axe(d.page, `vista previa ${ancho}`)
    await contenido(d.page).getByRole('link', { name: VISTA_PREVIA_SIN_TAREAS.accion }).click()
    await d.page.waitForURL(/seccion=tareas/, { timeout: 120_000 })
    // Se sigue la instrucción al pie de la letra.
    const tarjeta = contenido(d.page).getByRole('listitem').filter({ hasText: titulo }).first()
    await expect(tarjeta).toBeVisible({ timeout: 90_000 })
    await tarjeta.getByRole('button', { name: /^Más/ }).click()
    const ver = d.page.getByRole('menuitem', { name: /Ver como alumno/ }).or(d.page.getByRole('link', { name: /Ver como alumno/ })).first()
    await expect.soft(ver, '«Más» › «Ver como alumno»').toBeVisible()
    await ver.click()
    await d.page.waitForTimeout(5_000)
    console.log(`[eqd8 6 ${ancho}] ver como alumno: ${d.page.url().replace(BASE, '')} · ${(await cuerpo(d.page)).slice(0, 300)}`)
  })
}

// ── 7 ───────────────────────────────────────────────────────────────────────────────────────────

async function buscarYElegir(page: Page, texto: string, opcion: RegExp) {
  const lupa = page.getByRole('button', { name: BUSCADOR.abrir, exact: true })
  const campo = page.getByRole('combobox', { name: BUSCADOR.etiqueta })
  await expect(lupa.or(campo).first()).toBeVisible({ timeout: 60_000 })
  if (await lupa.isVisible()) await lupa.click()
  await campo.click()
  await campo.fill(texto)
  const resultado = page.getByRole('option', { name: opcion }).first()
  await expect(resultado, `«${texto}» da resultado`).toBeVisible({ timeout: 60_000 })
  await resultado.click()
}
const estado = (page: Page) => page.evaluate(() => {
  const d = [...document.querySelectorAll<HTMLElement>('[data-destacada]')]
  const r = d[0]?.getBoundingClientRect()
  return {
    destacadas: d.map((x) => x.getAttribute('data-tarea-id') ?? x.getAttribute('data-materia-id')),
    conFoco: d[0] === document.activeElement,
    aLaVista: r ? r.top < window.innerHeight && r.bottom > 0 : false,
    borde: d[0] ? `${getComputedStyle(d[0]).outlineStyle} ${getComputedStyle(d[0]).outlineWidth}` : '',
  }
})

for (const ancho of ANCHOS) {
  test(`7 · a ${ancho}: el buscador lleva a la tarea guardada, mandada, sin terminar y a la materia, con filtro puesto`, async ({ browser }) => {
    const d = await docente(browser, 'doc', 'curso', ancho)
    const a = await materiaPorApi(d.page, `eqd8 Alfa ${suf}`)
    const b = await materiaPorApi(d.page, `eqd8 Beta ${suf}`)
    const curso = await cursoPorApi(d.page, a.programaId)
    const guardada = await guardarTarea(d.page, a.programaId, a.materia, `eqd8 Guardada zorro ${suf}`)
    const mandada = await guardarTarea(d.page, a.programaId, a.materia, `eqd8 Mandada puma ${suf}`)
    await mandar(d.page, curso.id, mandada)
    const borrador = await guardarTarea(d.page, a.programaId, a.materia, `eqd8 Borrador tapir ${suf}`)
    await sql`UPDATE teacher_quizzes SET borrador = true WHERE id = ${borrador}`
    // Relleno: que lo buscado quede abajo.
    for (let i = 0; i < 6; i++) await guardarTarea(d.page, b.programaId, b.materia, `eqd8 Relleno ${i} ${suf}`)

    const ponerFiltro = async () => {
      await ir(d.page, '/teacher?seccion=tareas')
      const filtro = contenido(d.page).getByRole('group', { name: 'Filtrar por materia' }).getByRole('button', { name: new RegExp(b.materia) })
      await filtro.click({ timeout: 90_000 })
      await expect(filtro).toHaveAttribute('aria-pressed', 'true')
    }
    const revisar = async (que: string, id: number) => {
      await expect.poll(async () => (await estado(d.page)).destacadas, { message: `${que}: destacada`, timeout: 60_000 }).toEqual([String(id)]).catch((err: Error) => expect.soft(plano(err.message).slice(0, 300), que).toBe(''))
      await d.page.waitForTimeout(1_500)
      const s = await estado(d.page)
      console.log(`[eqd8 7 ${ancho}] ${que}: ${JSON.stringify(s)} · ${d.page.url().replace(BASE, '')}`)
      expect.soft(s.conFoco, `${que}: con foco`).toBe(true)
      expect.soft(s.aLaVista, `${que}: a la vista`).toBe(true)
      expect.soft(s.borde, `${que}: borde`).toBe('solid 3px')
      expect.soft(d.page.url(), `${que}: sin destacar en la URL`).not.toContain('destacar')
      expect.soft(await desborde(d.page)).toBeLessThanOrEqual(0)
    }
    for (const [que, palabra, nombre, id] of [['guardada', 'zorro', 'Guardada zorro', guardada], ['mandada', 'puma', 'Mandada puma', mandada], ['sin terminar', 'tapir', 'Borrador tapir', borrador]] as const) {
      await ponerFiltro()
      await buscarYElegir(d.page, palabra, new RegExp(nombre))
      await revisar(que, id)
      await captura(d.page, `eqd8-7-${que.replace(' ', '-')}-${ancho}`)
    }
    await axe(d.page, `tarea destacada ${ancho}`)

    // «Atrás» no la vuelve a destacar.
    await ir(d.page, '/teacher?seccion=materias')
    await buscarYElegir(d.page, 'zorro', /Guardada zorro/)
    await revisar('desde Materias', guardada)
    await d.page.goBack()
    await d.page.waitForTimeout(3_000)
    console.log(`[eqd8 7 ${ancho}] atrás 1: ${d.page.url().replace(BASE, '')} ${JSON.stringify((await estado(d.page)).destacadas)}`)
    await d.page.goForward()
    await d.page.waitForTimeout(3_000)
    console.log(`[eqd8 7 ${ancho}] adelante: ${d.page.url().replace(BASE, '')} ${JSON.stringify(await estado(d.page))}`)
    expect.soft((await estado(d.page)).destacadas, 'volver a la lista no la vuelve a destacar').toEqual([])
    expect.soft(d.page.url()).not.toContain('destacar')

    // Estando ya en Tareas, dos veces la misma.
    await ir(d.page, '/teacher?seccion=tareas')
    await buscarYElegir(d.page, 'puma', /Mandada puma/)
    await revisar('ya en Tareas', mandada)
    await contenido(d.page).getByRole('tab').nth(1).click()
    await buscarYElegir(d.page, 'puma', /Mandada puma/)
    await revisar('otra vez, desde «Hechas»', mandada)

    // Lo mismo entrando por carga entera con `?destacar=`: después, buscar otra vez la misma desde «Las que probé yo».
    await ir(d.page, `/teacher?seccion=tareas&destacar=${mandada}`)
    await revisar('carga entera', mandada)
    await contenido(d.page).getByRole('tab').nth(1).click()
    await buscarYElegir(d.page, 'puma', /Mandada puma/)
    await revisar('carga entera y otra vez, desde «Las que probé yo»', mandada)
    await ir(d.page, `/teacher?seccion=tareas&destacar=${borrador}`)
    await revisar('carga entera, sin terminar', borrador)
    await contenido(d.page).getByRole('tab').nth(1).click()
    await buscarYElegir(d.page, 'tapir', /Borrador tapir/)
    await revisar('sin terminar otra vez, desde «Las que probé yo»', borrador)

    // Materia, con los filtros de materias puestos.
    await ir(d.page, '/teacher?seccion=materias')
    await buscarYElegir(d.page, 'Beta', new RegExp(`^${b.materia}`))
    await revisar('materia', b.programaId)
    await captura(d.page, `eqd8-7-materia-${ancho}`)

    // Ya no está: la lista como siempre.
    await ir(d.page, '/teacher?seccion=tareas&destacar=999999999')
    await expect.soft.poll(() => d.page.url(), { message: 'la tarea inexistente sale de la URL', timeout: 60_000 }).not.toContain('destacar')
    expect.soft((await estado(d.page)).destacadas).toEqual([])
    await expect.soft(contenido(d.page).getByRole('listitem').filter({ hasText: 'zorro' }).first()).toBeVisible()
  })

  for (const modalidad of ['curso', 'particular'] as const) {
    test(`7b · a ${ancho}, ${modalidad}: «cerrar tarea», «cerrar sesion» y «modo oscuro» dan resultado y llevan`, async ({ browser }) => {
      const d = await docente(browser, 'doc', modalidad, ancho)
      const { programaId } = await materiaPorApi(d.page)
      if (modalidad === 'curso') await cursoPorApi(d.page, programaId)
      for (const [texto, titulo, objetivo] of [['cerrar tarea', /Cerrar o reabrir una tarea/, 'lista-de-grupos'], ['cerrar sesion', /^Cerrar sesión/, 'menu-cuenta'], ['modo oscuro', /Usar el modo oscuro/, 'modo']] as const) {
        await ir(d.page, '/teacher?seccion=tareas')
        await buscarYElegir(d.page, texto, titulo)
        await d.page.waitForTimeout(5_000)
        const marcado = await d.page.evaluate((o) => [...document.querySelectorAll<HTMLElement>(`[data-recorrido="${o}"]`)].map((x) => ({ visible: x.getClientRects().length > 0, texto: x.innerText.slice(0, 60) })), objetivo)
        const globos = await d.page.getByRole('dialog').allInnerTexts()
        console.log(`[eqd8 7b ${ancho} ${modalidad}] ${texto}: ${d.page.url().replace(BASE, '')} · objetivo ${JSON.stringify(marcado)} · globo ${JSON.stringify(globos.map((g) => plano(g).slice(0, 300)))}`)
        await captura(d.page, `eqd8-7b-${texto.replace(' ', '-')}-${modalidad}-${ancho}`)
        expect.soft(globos.length, `${texto}: explica dónde`).toBeGreaterThan(0)
        await d.page.keyboard.press('Escape')
      }
    })
  }
}

for (const ancho of ANCHOS) {
  test(`7m · a ${ancho}: la materia buscada queda destacada aunque haya filtros`, async ({ browser }) => {
    const d = await docente(browser, 'doc', 'curso', ancho)
    for (const n of ['Alfa', 'Gama', 'Delta', 'Epsilon', 'Zeta']) await materiaPorApi(d.page, `eqd8 ${n} ${suf}`)
    const b = await materiaPorApi(d.page, `eqd8 Beta ${suf}`)
    await ir(d.page, '/teacher?seccion=materias')
    await expect(d.page.locator('#contenido [data-materia-id]').first()).toBeVisible({ timeout: 90_000 })
    const nombre = contenido(d.page).getByRole('textbox', { name: /nombre/i }).first()
    const conFiltro = await nombre.isVisible().catch(() => false)
    if (conFiltro) await nombre.fill('Alfa')
    console.log(`[eqd8 7m ${ancho}] filtro por nombre puesto: ${conFiltro} · tarjetas ${await contenido(d.page).locator('[data-materia-id]').count()}`)
    await buscarYElegir(d.page, 'Beta', new RegExp(`^eqd8 Beta ${suf}`))
    await expect.poll(async () => (await estado(d.page)).destacadas, { timeout: 30_000 }).toEqual([String(b.programaId)])
    await d.page.waitForTimeout(1_500)
    const s = await estado(d.page)
    console.log(`[eqd8 7m ${ancho}] ${JSON.stringify(s)} · ${d.page.url().replace(BASE, '')}`)
    expect.soft([s.conFoco, s.aLaVista, s.borde]).toEqual([true, true, 'solid 3px'])
    expect.soft(d.page.url()).not.toContain('destacar')
    await axe(d.page, `materia destacada ${ancho}`)
  })
}

// ── 8 ───────────────────────────────────────────────────────────────────────────────────────────

for (const ancho of ANCHOS) {
  test(`8 · a ${ancho}: /ayuda con las dos guías nuevas, sus botones y axe`, async ({ browser }) => {
    const d = await docente(browser, 'doc', 'curso', ancho)
    const { programaId } = await materiaPorApi(d.page)
    await cursoPorApi(d.page, programaId)
    for (const [slug, titulo, destino] of [['corregir-respuestas', 'Corregir respuestas largas', /\/teacher\/correcciones/], ['cerrar-o-reabrir-una-tarea', 'Cerrar o reabrir una tarea', /vista=grupos/]] as const) {
      await ir(d.page, '/ayuda')
      const link = d.page.getByRole('link', { name: new RegExp(titulo) }).first()
      await expect(link, `${titulo} en la lista`).toBeVisible({ timeout: 60_000 })
      await link.click()
      await d.page.waitForURL(new RegExp(slug), { timeout: 120_000 })
      await esperarHidratacion(d.page)
      await expect(d.page.getByRole('heading', { level: 1, name: titulo })).toBeVisible()
      console.log(`[eqd8 8 ${ancho}] ${slug}: ${(await cuerpo(d.page)).slice(0, 1200)}`)
      expect.soft(await desborde(d.page)).toBeLessThanOrEqual(0)
      await captura(d.page, `eqd8-8-${slug}-${ancho}`)
      await axe(d.page, `${slug} ${ancho}`)
      const accion = d.page.getByRole('link', { name: /^Ir a / }).last()
      await accion.click()
      await d.page.waitForURL(destino, { timeout: 120_000 })
      console.log(`[eqd8 8 ${ancho}] ${slug} → ${d.page.url().replace(BASE, '')}`)
    }
    await ir(d.page, '/ayuda')
    await axe(d.page, `ayuda ${ancho}`)
  })
}
