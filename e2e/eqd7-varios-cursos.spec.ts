/**
 * EQD7.2 en el navegador: la tarea en varios cursos, el relleno «Importadas», importar sin materia, primeros pasos con el curso
 * vacío, lo que anticipa la corrección y «Crear curso» sin materia. Datos `eqd7-` creados y borrados por el spec; las entregas se
 * cargan por SQL y las rutas de IA se cortan.
 *
 *   E2E_BASE=http://localhost:3410 npx playwright test e2e/eqd7-varios-cursos.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { IMPORTAR_MOODLE, PRIMEROS_PASOS } from '../lib/textos'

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
  await sql`DELETE FROM users WHERE id = ANY(${alumnos}::text[])`
})

const ANCHOS = [390, 768, 1280] as const
const alto = (a: number) => (a === 390 ? 844 : a === 768 ? 1024 : 800)

async function contextoNuevo(browser: Browser, ancho = 390) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: alto(ancho) }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(c)
  await sinPrimeraVez(c)
  for (const ia of ['**/api/explain-error', '**/api/generate-quiz', '**/api/quiz/grade-short-answer', '**/api/quiz/pista', '**/api/teacher/correcciones/*/sugerir']) await c.route(ia, (r) => r.abort())
  return c
}
async function pedir<R>(page: Page, ruta: string, data: object): Promise<R> {
  const r = await page.request.post(ruta, { data, timeout: 90_000 })
  expect(r.ok(), `${ruta}: ${r.status()} ${await r.text()}`).toBe(true)
  return (await r.json()) as R
}
async function ir(page: Page, ruta: string) {
  await page.goto(ruta, { timeout: 120_000 })
  await esperarHidratacion(page)
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
}
const plano = (s: string) => s.replace(/\s+/g, ' ').trim()
const texto = async (l: Locator) => plano(await l.innerText())
const desborde = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const captura = (page: Page, n: string) => page.screenshot({ path: `${carpetaDeCapturas('eqd')}/${n}.png` })
async function ancho(page: Page, a: number) {
  await page.setViewportSize({ width: a, height: alto(a) })
  await page.waitForTimeout(700)
}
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

async function docente(browser: Browser, apodo = 'doc') {
  const id = `eqd7-${apodo}-${suf}`
  await crearDocente(sql, { id, nombre: 'eqd7 Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(id)
  const page = await (await contextoNuevo(browser, 1280)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => { await b.click() })
  await entrarConId(page, id)
  return { id, page }
}
const temas = [{ id: 't1', name: 'Sumas' }]
async function materiaPorApi(page: Page) {
  const materia = `eqd7 Mate ${suf}`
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
async function cursoPorApi(page: Page, programaId: number, nombre: string) {
  return (await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: programaId, name: nombre })).classroom
}
const base = (n: string, question: string) => ({ id: `eqd7-${n}-${suf}`, topic: 't1', topicName: 'Sumas', question, explanation: 'Se suman.' })
const mc = (n: string) => ({ ...base(n, `eqd7 ¿Cuánto es ${n.slice(1)} + 1?`), type: 'multiple_choice', options: ['a', 'b', 'c', 'd'], correctAnswer: 0 })
async function tareaPorApi(page: Page, programaId: number, materia: string, titulo: string, preguntas: object[], cursos: number[], seleccionados: object[] = temas) {
  const { quiz } = await pedir<{ quiz: { id: number } }>(page, '/api/teacher/quizzes', {
    teacherProgramId: programaId, title: titulo, subjectName: materia, mode: 'practico', status: 'saved', selectedTopics: seleccionados, questionCount: preguntas.length, questions: preguntas,
  })
  const asignacion: Record<number, number> = {}
  for (const c of cursos) {
    await pedir(page, `/api/teacher/classrooms/${c}/assignments`, { teacherQuizId: quiz.id, maxAttempts: 3 })
    const [f] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${c} AND teacher_quiz_id = ${quiz.id}`) as { id: number }[]
    asignacion[c] = f.id
  }
  return { quizId: quiz.id, asignacion, titulo }
}
async function alumno(clave: string, cursoId: number, dias: number, estado = 'active') {
  const id = `eqd7-al-${clave}-${suf}`
  const nombre = `eqd7 ${clave} ${suf}`
  if (!alumnos.includes(id)) {
    alumnos.push(id)
    await sql`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, 'ALUMNO', true, NOW(), NOW())`
  }
  await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, joined_at, status) VALUES (${cursoId}, ${id}, ${nombre}, NOW() - (${dias} * INTERVAL '1 day'), ${estado})`
  return { id, nombre }
}
/** Un intento escrito en la base: `bien` de 10, `sin` sin corregir. */
async function intento(userId: string, materia: string, cursoId: number, asignacionId: number, bien: number, sin = 0) {
  await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, ungraded_answers, score, passed, completed_at, classroom_id, assignment_id)
    VALUES (${userId}, ${materia}, 'practico', ARRAY['Sumas'], 10, ${bien}, ${10 - bien - sin}, ${sin}, ${bien}, ${bien >= 6}, NOW() - INTERVAL '3 days', ${cursoId}, ${asignacionId})`
}
const cifras = (s: string) => ({
  entregaron: s.match(/Entregaron (\d+) de (\d+)/)?.slice(1).join('/') ?? '—',
  promedio: s.match(/Promedio \(mejor intento\): ([\d,]+)/)?.[1] ?? '—',
  porCorregir: s.match(/(\d+) por corregir/)?.[1] ?? '—',
})

// ── a ───────────────────────────────────────────────────────────────────────────────────────────

test('a · tarea en dos y tres cursos: un enlace por curso, con las cuentas de la página de ese curso', async ({ browser }) => {
  const d = await docente(browser)
  const { materia, programaId } = await materiaPorApi(d.page)
  const nombres = [`eqd7 Curso A de primer año turno mañana división única con un nombre larguísimo ${suf}`, `eqd7 Curso B ${suf} Supercalifragilisticoespialidosocontinuacion`, `eqd7 Curso C vacío ${suf}`]
  const [A, B, C] = await Promise.all(nombres.map((n) => cursoPorApi(d.page, programaId, n.slice(0, 100))))
  const preguntas = [mc('q1'), mc('q2')]
  const tres = await tareaPorApi(d.page, programaId, materia, `eqd7 En tres ${suf}`, preguntas, [A.id, B.id, C.id])
  const dos = await tareaPorApi(d.page, programaId, materia, `eqd7 En dos ${suf}`, preguntas, [A.id, B.id])
  const una = await tareaPorApi(d.page, programaId, materia, `eqd7 En una ${suf}`, preguntas, [A.id])

  // Un invitado que entra de verdad, con el link del curso A.
  const ctxInv = await contextoNuevo(browser)
  await pedir((await ctxInv.newPage()), '/api/classrooms/join', { code: A.join_code, displayName: `eqd7 Invitado ${suf}` })
  const { id: invitadoId } = (await (await ctxInv.request.get('/api/student/viewer')).json()) as { id: string }
  alumnos.push(invitadoId)
  await sql`UPDATE classroom_members SET joined_at = NOW() - INTERVAL '30 days' WHERE user_id = ${invitadoId}`

  const uno = await alumno('uno', A.id, 30)
  const dosA = await alumno('dos', A.id, 30)
  const tresA = await alumno('tres', A.id, 30)
  await alumno('cuatro', A.id, 30)
  const baja = await alumno('baja', A.id, 30, 'removed')
  const tarde = await alumno('tarde', A.id, 0)
  const bUno = await alumno('buno', B.id, 30)
  const bDos = await alumno('bdos', B.id, 30)
  await alumno('btres', B.id, 30)
  for (const t of [tres, dos, una]) {
    const a = t.asignacion[A.id]
    await intento(uno.id, materia, A.id, a, 8)
    await intento(dosA.id, materia, A.id, a, 5, 1)
    await intento(tresA.id, materia, A.id, a, 4)
    await intento(tresA.id, materia, A.id, a, 9)
    await intento(baja.id, materia, A.id, a, 10)
    await intento(invitadoId, materia, A.id, a, 6, 2)
  }
  for (const t of [tres, dos]) {
    await intento(bUno.id, materia, B.id, t.asignacion[B.id], 7)
    await intento(bDos.id, materia, B.id, t.asignacion[B.id], 2)
  }
  // Cerradas en A: «tarde» llegó después del cierre.
  await sql`UPDATE classroom_assignments SET created_at = NOW() - INTERVAL '10 days', opens_at = NOW() - INTERVAL '10 days', due_at = NOW() - INTERVAL '1 day' WHERE classroom_id = ${A.id}`
  void tarde

  const page = d.page
  const tarjeta = (titulo: string) => contenido(page).getByRole('listitem').filter({ has: page.getByRole('heading', { name: titulo }) }).first()
  const enlaces: Record<string, string[]> = {}
  for (const a of ANCHOS) {
    await ancho(page, a)
    await ir(page, '/teacher?seccion=tareas')
    await expect(tarjeta(tres.titulo).locator('[data-por-curso] a')).toHaveCount(3, { timeout: 90_000 })
    await expect.soft(tarjeta(dos.titulo).locator('[data-por-curso] a')).toHaveCount(2)
    await expect.soft(tarjeta(una.titulo).locator('[data-por-curso]'), 'con un curso, como siempre').toHaveCount(0)
    await expect.soft(tarjeta(una.titulo).getByRole('link', { name: /Ver quién la hizo/ })).toHaveCount(1)
    for (const t of [tres, dos]) enlaces[t.titulo] = (await tarjeta(t.titulo).locator('[data-por-curso] li').allInnerTexts()).map(plano)
    const cajas = await contenido(page).locator('[data-por-curso] a').evaluateAll((l) => l.map((x) => { const r = x.getBoundingClientRect(); return { i: Math.round(r.left), d: Math.round(r.right), h: Math.round(r.height), s: x.scrollWidth - x.clientWidth } }))
    console.log(`[eqd7b a] ${a}: desborde ${await desborde(page)} · ${JSON.stringify(cajas)}`)
    expect.soft(await desborde(page), `${a}`).toBeLessThanOrEqual(0)
    expect.soft(cajas.filter((c) => c.d > a || c.i < 0 || c.h < 44 || c.s > 1), `${a}: enlaces dentro de la pantalla y de 44 px`).toEqual([])
    // Las cuentas van bajo el enlace: tampoco se salen ni quedan arriba del nombre.
    const cuentas = await contenido(page).locator('[data-por-curso] li').evaluateAll((l) => l.flatMap((li) => { const p = li.querySelector('p'); if (!p) return []; const r = p.getBoundingClientRect(); const e = li.querySelector('a')!.getBoundingClientRect(); return [{ i: Math.round(r.left), d: Math.round(r.right), s: p.scrollWidth - p.clientWidth, bajo: Math.round(r.top - e.bottom) }] }))
    console.log(`[eqd7b a] ${a} cuentas: ${JSON.stringify(cuentas)}`)
    expect.soft(cuentas.length, `${a}`).toBeGreaterThan(0)
    expect.soft(cuentas.filter((c) => c.d > a || c.i < 0 || c.s > 1 || c.bajo < -2), `${a}: cuentas dentro de la pantalla y bajo el nombre`).toEqual([])
    await tarjeta(tres.titulo).scrollIntoViewIfNeeded()
    if (a === 390) await captura(page, 'e7b-tarea-en-tres-390')
    await axe(page, `Mis tareas ${a}`)
  }

  // Contra la página de cada curso.
  for (const t of [tres, dos]) {
    for (const [c, nombre] of [[A, nombres[0]], [B, nombres[1]], [C, nombres[2]]] as const) {
      if (!t.asignacion[c.id]) continue
      const enlace = enlaces[t.titulo].find((x) => x.includes(nombre.slice(0, 13)))!
      await ir(page, `/teacher/grupos/${c.id}?pesta%C3%B1a=tareas`)
      const suya = contenido(page).getByRole('listitem').filter({ hasText: t.titulo }).filter({ hasText: 'Intentos' }).first()
      await expect(suya).toBeVisible({ timeout: 90_000 })
      await page.waitForTimeout(1000)
      const delCurso = await texto(suya)
      console.log(`[eqd7b a] ${t.titulo.replace(suf, '')} · enlace «${enlace.replaceAll(suf, '')}» · curso «${delCurso.replaceAll(suf, '').slice(0, 300)}» · ${JSON.stringify(cifras(enlace))} vs ${JSON.stringify(cifras(delCurso))}`)
      expect.soft(cifras(enlace), `${t.titulo} ${nombre.slice(0, 13)}`).toEqual(cifras(delCurso))
    }
  }
  // Y los números son los que corresponden: en A entregaron 4 (uno, dos, tres, invitado) de 5 (la baja y el que llegó tarde no cuentan).
  const deA = cifras(enlaces[tres.titulo].find((x) => x.includes(nombres[0].slice(0, 13)))!)
  expect.soft(deA).toEqual({ entregaron: '4/5', promedio: '7,0', porCorregir: '3' })
  expect.soft(cifras(enlaces[tres.titulo].find((x) => x.includes(nombres[1].slice(0, 13)))!)).toEqual({ entregaron: '2/3', promedio: '4,5', porCorregir: '—' })

  // El enlace abre ese curso.
  await ancho(page, 390)
  await ir(page, '/teacher?seccion=tareas')
  await tarjeta(tres.titulo).getByRole('link', { name: /Curso B/ }).click()
  await page.waitForURL(new RegExp(`/teacher/grupos/${B.id}\\?`), { timeout: 60_000 })
  await expect.soft(contenido(page)).toContainText(tres.titulo, { timeout: 60_000 })

  // «falta N por corregir» a 768, debajo del valor, en «Quién hizo» y en la planilla del curso.
  await ancho(page, 768)
  for (const [donde, ruta] of [['quién hizo', `/teacher/grupos/${A.id}?pesta%C3%B1a=tareas&tarea=${tres.asignacion[A.id]}`], ['planilla del curso', `/teacher/grupos/${A.id}`]] as const) {
    await ir(page, ruta)
    const fila = contenido(page).locator('tbody tr').filter({ hasText: dosA.nombre }).first()
    await expect(fila).toBeVisible({ timeout: 90_000 })
    await page.waitForTimeout(1500)
    const m = await fila.evaluate((tr) => {
      const textos: Text[] = []
      const w = document.createTreeWalker(tr, NodeFilter.SHOW_TEXT)
      while (w.nextNode()) {
        const n = w.currentNode as Text
        if (n.textContent?.trim() && n.parentElement!.getClientRects().length && !n.parentElement!.closest('.sr-only')) textos.push(n)
      }
      const caja = (n: Text) => { const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); return { t: n.textContent!.trim(), x: Math.round(b.left), y: Math.round(b.top), b: Math.round(b.bottom) } }
      return textos.flatMap((n, i) => (/por corregir/.test(n.textContent!) ? [{ valor: caja(textos[i - 1]), aviso: caja(n) }] : []))
    })
    console.log(`[eqd7b a] 768 ${donde}: ${JSON.stringify(m)}`)
    expect.soft(m.length, donde).toBeGreaterThan(0)
    for (const x of m) expect.soft(x.aviso.y, `768 ${donde}: «${x.aviso.t}» bajo «${x.valor.t}»`).toBeGreaterThanOrEqual(x.valor.b - 2)
    await fila.scrollIntoViewIfNeeded()
    if (donde === 'quién hizo') await captura(page, 'e7b-por-corregir-768')
  }
})

// ── b ───────────────────────────────────────────────────────────────────────────────────────────

async function importar(page: Page, opciones: { gift: string; titulo: string; destino: 'banco' | 'cuestionario' }) {
  const materia = contenido(page).getByRole('combobox', { name: IMPORTAR_MOODLE.materia, exact: true })
  await expect(materia.locator('option')).not.toHaveCount(1, { timeout: 60_000 })
  await materia.selectOption({ index: 1 })
  const radio = contenido(page).getByRole('radio', { name: IMPORTAR_MOODLE.destino[opciones.destino] })
  await radio.check({ timeout: 60_000 })
  await contenido(page).getByLabel(IMPORTAR_MOODLE.archivo, { exact: true }).setInputFiles({ name: 'eqd7.gift', mimeType: 'text/plain', buffer: Buffer.from(opciones.gift) })
  await expect(contenido(page).locator('[data-importable]').first()).toBeVisible({ timeout: 30_000 })
  if (opciones.destino === 'cuestionario') {
    await contenido(page).getByLabel(IMPORTAR_MOODLE.tituloDelCuestionario, { exact: true }).fill(opciones.titulo)
    await contenido(page).locator('form button[type="submit"]').click()
    await expect(contenido(page).locator('[data-importado]')).toBeVisible({ timeout: 90_000 })
  } else {
    await contenido(page).getByRole('button', { name: /banco/i }).last().click()
    await expect(contenido(page).locator('[data-importado-banco]')).toBeVisible({ timeout: 90_000 })
  }
}
const gift = (categoria: string | null, n: string) => `${categoria ? `$CATEGORY: ${categoria}\n\n` : ''}::${n}1:: eqd7 ${n} El agua hierve a 100 grados. {T}\n\n::${n}2:: eqd7 ${n} ¿Cuánto es 2 + 2? {=4 ~5 ~6}\n`

test('b · GIFT sin categoría: ni el mensaje para compartir ni el de la familia dicen «Importadas»; lo escrito a mano queda', async ({ browser }) => {
  const d = await docente(browser)
  const { materia, programaId } = await materiaPorApi(d.page)
  const curso = await cursoPorApi(d.page, programaId, `eqd7 Curso ${suf}`)
  const al = await alumno('flojo', curso.id, 30)
  const page = d.page
  await ancho(page, 390)

  const titulo = `eqd7 Sin categoría ${suf}`
  await ir(page, '/teacher/importar')
  await importar(page, { gift: gift(null, 'SIN'), titulo, destino: 'cuestionario' })
  await axe(page, 'importado, 390')
  await contenido(page).getByRole('link', { name: IMPORTAR_MOODLE.mandarLaTarea }).click()
  const dialogo = page.getByRole('dialog').filter({ hasText: /Mandar|Revisá/ }).first()
  await expect(dialogo).toBeVisible({ timeout: 90_000 })
  await page.waitForTimeout(3000)
  console.log(`[eqd7b b] al abrir: ${(await texto(dialogo)).replaceAll(suf, '').slice(0, 600)}`)
  expect.soft(await texto(dialogo)).not.toMatch(/Tema.{0,20}Importadas/i)
  const mandar = dialogo.getByRole('button', { name: /^(Mandar|Aprobar)/ }).last()
  await mandar.click()
  const mensaje = page.getByRole('dialog').locator('textarea')
  await expect(mensaje).toBeVisible({ timeout: 90_000 })
  const dicho = await mensaje.inputValue()
  console.log(`[eqd7b b] mensaje para compartir: «${dicho.replace(/http\S+/g, '(link)')}»`)
  expect.soft(dicho).not.toMatch(/importadas/i)

  const [q] = (await sql`SELECT q.id, q.selected_topics, a.id AS asignacion FROM teacher_quizzes q JOIN classroom_assignments a ON a.teacher_quiz_id = q.id WHERE q.user_id = ${d.id} AND q.title = ${titulo}`) as { id: number; selected_topics: unknown; asignacion: number }[]
  console.log(`[eqd7b b] temas guardados: ${JSON.stringify(q.selected_topics)}`)

  // Un intento flojo, con sus respuestas en el tema de relleno: es lo que alimenta «para repasar».
  const rellena = (q.selected_topics as { id: string; name: string }[])[0]
  const [a] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
    VALUES (${al.id}, ${materia}, 'practico', ARRAY[${rellena.name}], 4, 0, 4, 0, false, NOW(), ${curso.id}, ${q.asignacion}) RETURNING id`) as { id: number }[]
  for (let i = 0; i < 4; i++)
    await sql`INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name, created_at)
      VALUES (${a.id}, ${i}, ${`p${i}`}, 'eqd7 SIN', 'true_false', '[]'::jsonb, NULL, NULL, ${JSON.stringify({ selectedAnswer: false, correctAnswer: true })}::jsonb, false, '', ${rellena.name}, NOW())`

  await ir(page, `/teacher/grupos/${curso.id}?pesta%C3%B1a=tareas&tarea=${q.asignacion}`)
  const fila = contenido(page).locator('tbody tr').filter({ hasText: al.nombre })
  await fila.getByRole('button', { name: /^Contarle cómo le fue/ }).click({ timeout: 90_000 })
  const familia = page.getByRole('dialog').locator('textarea')
  await expect(familia).toBeVisible({ timeout: 30_000 })
  const aLaFamilia = await familia.inputValue()
  console.log(`[eqd7b b] a la familia: «${aLaFamilia}»`)
  expect.soft(aLaFamilia).not.toMatch(/importadas/i)
  expect.soft(aLaFamilia, 'con 0 no dice «seguí así»').not.toMatch(/segu[ií] as[ií]/i)

  // La tarjeta: sin relleno; con categoría, la muestra; «Importadas» escrito a mano se conserva.
  await ir(page, '/teacher/importar')
  await importar(page, { gift: gift('Triángulos', 'CAT'), titulo: `eqd7 Con categoría ${suf}`, destino: 'cuestionario' })
  await tareaPorApi(page, programaId, materia, `eqd7 A mano ${suf}`, [mc('q3')], [], [{ id: 't9', name: 'Importadas' }])
  await ir(page, '/teacher?seccion=tareas')
  const tarjeta = async (t: string) => {
    const l = contenido(page).getByRole('listitem').filter({ has: page.getByRole('heading', { name: t }) }).first()
    await expect(l).toBeVisible({ timeout: 90_000 })
    return (await texto(l)).replaceAll(suf, '')
  }
  const [sin, con, aMano] = [await tarjeta(titulo), await tarjeta(`eqd7 Con categoría ${suf}`), await tarjeta(`eqd7 A mano ${suf}`)]
  console.log(`[eqd7b b] tarjetas: sin «${sin}» · con «${con}» · a mano «${aMano}»`)
  // El título de la tarea sin categoría es el que escribimos; no tiene que sumar el tema.
  expect.soft(sin).not.toMatch(/importadas/i)
  expect.soft(con).toContain('Triángulos')
  expect.soft(aMano).toContain('Importadas')
})

// ── c ───────────────────────────────────────────────────────────────────────────────────────────

async function crearMateriaEnElAsistente(page: Page, nombre: string) {
  const wizard = page.getByRole('dialog', { name: 'Crear materia' })
  const camino = page.getByRole('button', { name: /Usar el plan oficial/ })
  await wizard.or(camino).first().waitFor({ state: 'visible', timeout: 90_000 })
  if (await camino.isVisible()) await camino.click()
  await expect(wizard).toBeVisible({ timeout: 30_000 })
  await wizard.getByRole('button', { name: /Nivel Secundario/ }).click()
  await wizard.getByRole('button', { name: '2do Año' }).click()
  await wizard.getByRole('button', { name: 'Continuar' }).click()
  await wizard.getByRole('button', { name: 'Geografía', exact: true }).click()
  await wizard.getByRole('textbox', { name: 'Nombre de la materia' }).fill(nombre)
  await wizard.getByRole('button', { name: 'Continuar' }).click()
  // AS4: a veces pregunta antes por el archivo.
  const sinArchivo = wizard.getByRole('button', { name: 'No, elegir del plan oficial' })
  const sumar = wizard.getByRole('button', { name: /Sumar toda la unidad/ }).first()
  await expect(sinArchivo.or(sumar).first()).toBeVisible({ timeout: 60_000 })
  if (await sinArchivo.isVisible()) await sinArchivo.click()
  await wizard.getByRole('button', { name: /Sumar toda la unidad/ }).first().click()
  await wizard.getByRole('button', { name: 'Continuar' }).click()
  await wizard.getByRole('textbox', { name: 'Tu metodología de enseñanza' }).fill('Prueba eqd7.')
  await wizard.getByRole('button', { name: 'Crear materia' }).click()
  await expect(wizard).toBeHidden({ timeout: 90_000 })
}

for (const a of ANCHOS) {
  test(`c · a ${a}: importar sin materias dice qué hacer, crea la materia y vuelve; cada destino ofrece el paso siguiente`, async ({ browser }) => {
    const d = await docente(browser)
    const page = d.page
    await ancho(page, a)
    await ir(page, '/teacher/importar')
    const aviso = contenido(page).locator('[data-sin-materias]')
    await expect(aviso).toContainText(IMPORTAR_MOODLE.sinMaterias, { timeout: 60_000 })
    await expect.soft(contenido(page).locator('input[type="file"]'), 'sin formulario sin materia').toHaveCount(0)
    expect.soft(await desborde(page)).toBeLessThanOrEqual(0)
    await axe(page, `importar sin materias ${a}`)
    await aviso.getByRole('link', { name: IMPORTAR_MOODLE.crearMateria }).click()
    await crearMateriaEnElAsistente(page, `eqd7 Geo ${suf}`)
    const seguir = contenido(page).locator('[data-seguir-con-el-curso]')
    await expect(seguir).toContainText('Ya podés traer las preguntas de Moodle.', { timeout: 60_000 })
    expect.soft(await desborde(page)).toBeLessThanOrEqual(0)
    if (a === 390) await captura(page, 'e7b-materia-creada-390')
    await axe(page, `materia creada, traer preguntas ${a}`)
    await seguir.getByRole('link', { name: 'Traer las preguntas' }).click()
    await page.waitForURL(/\/teacher\/importar/, { timeout: 60_000 })

    await importar(page, { gift: gift(null, 'BAN'), titulo: '', destino: 'banco' })
    const enBanco = contenido(page).locator('[data-importado-banco]')
    await expect.soft(enBanco).toContainText(IMPORTAR_MOODLE.banco.comoMandarlas)
    expect.soft(await desborde(page)).toBeLessThanOrEqual(0)
    await axe(page, `importado al banco ${a}`)
    await enBanco.getByRole('link', { name: IMPORTAR_MOODLE.banco.armar }).click()
    await page.waitForURL(/\/teacher\/banco/, { timeout: 60_000 })
    await expect.soft(contenido(page).getByRole('checkbox').first()).toBeVisible({ timeout: 60_000 })

    await ir(page, '/teacher/importar')
    await importar(page, { gift: gift(null, 'TAR'), titulo: `eqd7 Importada ${suf}`, destino: 'cuestionario' })
    expect.soft(await desborde(page)).toBeLessThanOrEqual(0)
    await contenido(page).getByRole('link', { name: IMPORTAR_MOODLE.mandarLaTarea }).click()
    const dialogo = page.getByRole('dialog').filter({ hasText: /Mandar|Revisá/ }).first()
    await expect(dialogo).toBeVisible({ timeout: 90_000 })
    await page.waitForTimeout(3000)
    console.log(`[eqd7b c] ${a}: «Mandar la tarea» abre: ${(await texto(dialogo)).replaceAll(suf, '').slice(0, 250)} · URL ${page.url().replace(BASE, '')}`)
    expect.soft(page.url(), 'el parámetro se consume').not.toContain('mandar=')
  })
}

// ── d ───────────────────────────────────────────────────────────────────────────────────────────

test('d · primeros pasos con la tarea mandada y el curso vacío', async ({ browser }) => {
  const d = await docente(browser)
  const { materia, programaId } = await materiaPorApi(d.page)
  const curso = await cursoPorApi(d.page, programaId, `eqd7 Curso ${suf}`)
  await tareaPorApi(d.page, programaId, materia, `eqd7 Mandada ${suf}`, [mc('q1')], [curso.id])
  const page = d.page
  for (const a of ANCHOS) {
    await ancho(page, a)
    await ir(page, '/teacher')
    const plegada = contenido(page).getByRole('button', { name: new RegExp(PRIMEROS_PASOS.etiqueta) }).first()
    const titulo = contenido(page).getByText(PRIMEROS_PASOS.esperandoAlumnos.titulo)
    await expect(plegada.or(titulo).first()).toBeVisible({ timeout: 90_000 })
    if ((await plegada.count()) && (await plegada.getAttribute('aria-expanded')) === 'false') await plegada.click()
    await expect(titulo).toBeVisible({ timeout: 30_000 })
    const todo = await texto(contenido(page))
    console.log(`[eqd7b d] ${a}: ${todo.replaceAll(suf, '').slice(0, 700)}`)
    expect.soft(todo).not.toMatch(/Mandá (la|tu primera) tarea/i)
    expect.soft(await desborde(page), `${a}`).toBeLessThanOrEqual(0)
    await titulo.scrollIntoViewIfNeeded()
    if (a === 390) await captura(page, 'e7b-primeros-pasos-390')
    await axe(page, `primeros pasos ${a}`)
  }
  await ancho(page, 390)
  await ir(page, '/teacher')
  const plegada = contenido(page).getByRole('button', { name: new RegExp(PRIMEROS_PASOS.etiqueta) }).first()
  const boton = contenido(page).getByRole('button', { name: PRIMEROS_PASOS.esperandoAlumnos.boton })
  await expect(plegada.or(boton).first()).toBeVisible({ timeout: 90_000 })
  if (!(await boton.isVisible())) await plegada.click()
  await boton.click()
  await page.waitForURL(/seccion=alumnos/, { timeout: 60_000 })
  await page.waitForTimeout(3000)
  console.log(`[eqd7b d] «Ver el link para entrar» lleva a ${page.url().replace(BASE, '')}: ${(await texto(contenido(page))).replaceAll(suf, '').slice(0, 300)}`)
  await expect.soft(contenido(page)).toContainText(`eqd7 Curso ${suf}`, { timeout: 30_000 })
})

// ── e ───────────────────────────────────────────────────────────────────────────────────────────

const LARGA = 'eqd7 Explicá con tus palabras por qué el orden de los sumandos no cambia el resultado.'
const CORTA = 'eqd7 ¿Cómo se llama esa propiedad?'
const RUBRICA = [{ criterio: 'Nombra la propiedad' }, { criterio: 'Da un ejemplo' }]

test('e · al corregir: lo que anticipa con 5,95, 6, 4 y «Parcial» es lo que se guarda', async ({ browser }) => {
  const d = await docente(browser)
  const { materia, programaId } = await materiaPorApi(d.page)
  const curso = await cursoPorApi(d.page, programaId, `eqd7 Curso ${suf}`)
  const preguntas = [mc('q1'), { ...base('lar', LARGA), type: 'essay', rubrica: RUBRICA }, { ...base('cor', CORTA), type: 'short_answer', acceptedAnswers: ['conmutativa'] }]
  const t = await tareaPorApi(d.page, programaId, materia, `eqd7 Para corregir ${suf}`, preguntas, [curso.id])
  const casos = [] as { n: string; larga: number; corta: number; nota: string; valoracion: string; nombre: string }[]
  for (const [n, nota, valoracion] of [['a', '5,95', 'Parcial'], ['b', '6', 'Bien'], ['c', '4', 'Mal'], ['d', '5,94', 'Parcial']]) {
    const al = await alumno(`corr${n}`, curso.id, 30)
    const [at] = (await sql`
      INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, ungraded_answers, score, passed, completed_at, classroom_id, assignment_id)
      VALUES (${al.id}, ${materia}, 'practico', ARRAY['Sumas'], 3, 1, 0, 2, 10, true, NOW() - INTERVAL '1 hour', ${curso.id}, ${t.asignacion[curso.id]}) RETURNING id`) as { id: number }[]
    const meter = async (i: number, tipo: string, q: string, payload: object) =>
      ((await sql`INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name, created_at)
        VALUES (${at.id}, ${i}, ${(preguntas[i] as { id: string }).id}, ${q}, ${tipo}, '[]'::jsonb, NULL, NULL, ${JSON.stringify(payload)}::jsonb, NULL, '', 'Sumas', NOW() - INTERVAL '1 hour') RETURNING id`) as { id: number }[])[0].id
    casos.push({ n, nota, valoracion, nombre: al.nombre, larga: await meter(1, 'essay', LARGA, { selectedText: `Porque se juntan ${n}.`, rubrica: RUBRICA }), corta: await meter(2, 'short_answer', CORTA, { selectedText: `la del orden ${n}`, acceptedAnswers: ['conmutativa'] }) })
  }
  const page = d.page
  const queda = async (id: number) => ((await sql`SELECT is_correct, answer_payload FROM quiz_answers WHERE id = ${id}`) as { is_correct: boolean | null; answer_payload: Record<string, unknown> }[])[0]

  for (const [i, c] of casos.entries()) {
    const a = ANCHOS[i % 3]
    await ancho(page, a)
    await ir(page, '/teacher/correcciones')
    const corta = contenido(page).locator(`article[data-corta="${c.corta}"]`)
    await corta.getByRole('radio', { name: new RegExp(`^${c.valoracion}`) }).check({ timeout: 90_000 })
    const anticipaCorta = await texto(corta.locator('[data-cuenta-como]'))
    if (a === 390 && c.n === 'a') await axe(page, 'corregir corta 390')
    const r1 = page.waitForResponse((x) => x.url().endsWith('/api/teacher/correcciones/cortas') && x.request().method() === 'POST', { timeout: 90_000 })
    await corta.getByRole('button', { name: `Guardar revisión de ${c.nombre}` }).click()
    expect((await r1).status()).toBe(200)
    const qc = await queda(c.corta)
    console.log(`[eqd7b e] ${a} corta ${c.valoracion}: anticipa «${anticipaCorta}» · guardado ${qc.is_correct}`)
    expect.soft(anticipaCorta, `corta ${c.valoracion}`).toContain(`como ${c.valoracion === 'Mal' ? 'mal' : 'bien'}`)
    expect.soft(qc.is_correct).toBe(c.valoracion !== 'Mal')

    await ir(page, '/teacher/correcciones')
    const larga = contenido(page).locator(`article[data-ensayo="${c.larga}"]`)
    const cabeza = larga.locator('button[aria-expanded]').filter({ hasText: c.nombre })
    await expect(cabeza).toBeVisible({ timeout: 90_000 })
    if ((await cabeza.getAttribute('aria-expanded')) !== 'true') await cabeza.click()
    for (const logrado of await larga.getByRole('radio', { name: 'Logrado', exact: true }).all()) await logrado.check()
    await larga.getByRole('textbox', { name: /^Nota \(0 a 10\)/ }).fill(c.nota)
    await page.waitForTimeout(600)
    const anticipa = await texto(larga.locator('[data-cuenta-como]'))
    expect.soft(await desborde(page), `${a}`).toBeLessThanOrEqual(0)
    if (c.n === 'a') {
      await larga.locator('[data-cuenta-como]').scrollIntoViewIfNeeded()
      await captura(page, 'e7b-anticipa-595-390')
      await axe(page, 'corregir larga 390')
    }
    await larga.getByRole('textbox', { name: /^Devolución para el alumno/ }).fill('eqd7 Vas bien.')
    const r2 = page.waitForResponse((x) => x.url().endsWith(`/correcciones/${c.larga}/confirmar`), { timeout: 90_000 })
    await larga.getByRole('button', { name: /^Confirmar y/ }).click()
    expect((await r2).status()).toBe(200)
    const ql = await queda(c.larga)
    const notaGuardada = (ql.answer_payload.correccion as { nota?: number } | undefined)?.nota
    console.log(`[eqd7b e] ${a} larga ${c.nota}: anticipa «${anticipa}» · guardado ${ql.is_correct} nota ${notaGuardada}`)
    expect.soft(anticipa.includes('como bien'), `larga ${c.nota}: lo anticipado es lo guardado`).toBe(ql.is_correct)
    expect.soft(ql.is_correct, `larga ${c.nota}`).toBe(c.nota === '5,95' || c.nota === '6')
  }
})

// ── f ───────────────────────────────────────────────────────────────────────────────────────────

for (const a of ANCHOS) {
  test(`f · a ${a}: «Crear curso» sin materia crea la materia y sigue con el curso, con la materia elegida`, async ({ browser }) => {
    const d = await docente(browser)
    const page = d.page
    await ancho(page, a)
    await ir(page, '/teacher?seccion=alumnos&vista=grupos&crear=grupo')
    const dialogo = page.getByRole('dialog', { name: /Crear un curso/ })
    await dialogo.getByRole('link', { name: /Crear (la )?materia/ }).click({ timeout: 90_000 })
    await crearMateriaEnElAsistente(page, `eqd7 Geo ${suf}`)
    const seguir = contenido(page).locator('[data-seguir-con-el-curso]')
    await expect(seguir).toContainText('Ya podés crear el curso.', { timeout: 60_000 })
    expect.soft(await desborde(page)).toBeLessThanOrEqual(0)
    await axe(page, `materia creada, crear curso ${a}`)
    await seguir.getByRole('link', { name: 'Crear el curso' }).click()
    await expect(dialogo).toBeVisible({ timeout: 60_000 })
    const elegida = dialogo.getByRole('button', { name: `eqd7 Geo ${suf}` })
    await expect.soft(elegida).toHaveAttribute('aria-pressed', 'true', { timeout: 30_000 })
    await dialogo.getByRole('textbox', { name: /Nombre del curso/ }).fill(`eqd7 Curso ${suf}`)
    await dialogo.getByRole('button', { name: /Crear curso/ }).click()
    await expect(page.getByRole('heading', { name: `eqd7 Curso ${suf}`, level: 1 })).toBeVisible({ timeout: 90_000 })
  })
}
