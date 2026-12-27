/**
 * EQD5.2 en el navegador: fórmulas y consigna larga en Correcciones, el filtro de curso y tarea, Mis alumnos con muchos, letra al
 * 200 % y nombres de 80 letras. Datos `eqd5-` creados y borrados por el spec. Sin IA: las respuestas largas se cargan por SQL.
 *
 *   E2E_BASE=http://localhost:3400 npx playwright test e2e/eqd5-que-se-lea.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { BUSCAR_ALUMNO, CUESTIONARIO_A_PANTALLA, ENSAYO } from '../lib/textos'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>
const T = ENSAYO.correcciones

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
})

async function contextoNuevo(browser: Browser, ancho = 390) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: ancho < 800 ? 844 : 800 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(c)
  await sinPrimeraVez(c)
  for (const ia of ['**/api/explain-error', '**/api/quiz/grade-short-answer', '**/api/teacher/correcciones/*/sugerir']) await c.route(ia, (r) => r.abort())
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
  await page.waitForTimeout(1500)
}
const archivo = (n: string) => `${carpetaDeCapturas('eqd')}/${n}.png`
const desborde = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
/** Lo más hondo que se sale de la pantalla sin un contenedor que lo recorte o lo deslice. */
const culpables = (page: Page) => page.evaluate(() => {
  const libre = (el: HTMLElement) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return false; return true }
  const fuera = [...document.querySelectorAll<HTMLElement>('body *')].filter((el) => el.getClientRects().length && el.getBoundingClientRect().right > innerWidth + 1 && libre(el))
  return fuera.filter((el) => !fuera.some((o) => o !== el && el.contains(o))).slice(0, 4).map((el) => `${el.tagName}.${(el.getAttribute('class') ?? '').slice(0, 90)} «${(el.textContent ?? '').trim().slice(0, 30)}» ancho ${Math.round(el.getBoundingClientRect().width)} derecha ${Math.round(el.getBoundingClientRect().right)} · padre ${el.parentElement!.tagName}.${(el.parentElement!.getAttribute('class') ?? '').slice(0, 90)}`)
})
/** El elemento que, escondido, quita el desborde de la página: se baja hasta el más hondo. */
const quienEnsancha = (page: Page) => page.evaluate(() => {
  const sobra = () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  const antes = sobra()
  let actual: HTMLElement = document.body
  for (;;) {
    const hijo = ([...actual.children] as HTMLElement[]).find((h) => { if (!h.style) return false; const d = h.style.display; h.style.display = 'none'; const baja = sobra() < antes; h.style.display = d; return baja })
    if (!hijo) break
    actual = hijo
  }
  return `${actual.tagName}.${(actual.getAttribute('class') ?? '').slice(0, 160)} «${(actual.textContent ?? '').trim().slice(0, 40)}» ancho ${Math.round(actual.getBoundingClientRect().width)} · padre ${actual.parentElement?.tagName}.${(actual.parentElement?.getAttribute('class') ?? '').slice(0, 120)}`
})
const letraAl200 = async (page: Page) => {
  const s = await page.context().newCDPSession(page)
  await s.send('Page.enable')
  await s.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } })
}
async function axe(page: Page, donde: string) {
  for (const tema of ['claro', 'oscuro']) {
    await page.evaluate((t) => { document.documentElement.dataset.theme = t }, tema)
    await page.waitForTimeout(700)
    let fallo = ''
    await sinViolacionesGraves(page, `${donde} (${tema})`).catch((e: Error) => { fallo = e.message.replace(/\s+/g, ' ').slice(0, 900) })
    expect.soft(fallo, `axe ${donde} ${tema}`).toBe('')
  }
  await page.evaluate(() => { document.documentElement.dataset.theme = 'claro' })
  await page.waitForTimeout(700)
}

const temas = [{ id: 't1', name: 'Sumas' }]

async function docenteNuevo(browser: Browser, ancho = 390) {
  const docenteId = `eqd5-doc-${suf}`
  await crearDocente(sql, { id: docenteId, nombre: 'eqd5 Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(docenteId)
  const page = await (await contextoNuevo(browser, ancho)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => { await b.click() })
  await entrarConId(page, docenteId)
  return { page, docenteId }
}
async function grupo(page: Page, materia: string, curso: string) {
  const { program } = await pedir<{ program: { id: number } }>(page, '/api/teacher/programs', {
    subjectName: materia,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: program.id, name: curso })
  return { programaId: program.id, grupoId: classroom.id, codigo: classroom.join_code, materia, curso }
}
type Grupo = Awaited<ReturnType<typeof grupo>>

async function tarea(page: Page, g: Grupo, titulo: string, preguntas: object[]) {
  const { quiz } = await pedir<{ quiz: { id: number } }>(page, '/api/teacher/quizzes', {
    teacherProgramId: g.programaId, title: titulo, subjectName: g.materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: preguntas.length, questions: preguntas,
  })
  await pedir(page, `/api/teacher/classrooms/${g.grupoId}/assignments`, { teacherQuizId: quiz.id, maxAttempts: 2 })
  const [fila] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${g.grupoId} AND teacher_quiz_id = ${quiz.id}`) as { id: number }[]
  return { quizId: quiz.id, asignacionId: fila.id, titulo }
}
type Tarea = Awaited<ReturnType<typeof tarea>>

async function alumno(browser: Browser, g: Grupo, nombre: string) {
  const contexto = await contextoNuevo(browser)
  const r = await contexto.request.post('/api/classrooms/join', { data: { code: g.codigo, displayName: nombre }, timeout: 90_000 })
  expect(r.ok(), `unir: ${r.status()} ${await r.text()}`).toBe(true)
  const { id } = (await (await contexto.request.get('/api/student/viewer', { timeout: 90_000 })).json()) as { id: string }
  alumnos.push(id)
  return { id, contexto }
}

async function escrita(g: Grupo, t: Tarea, userId: string, consigna: string, respuesta: string) {
  const rubrica = [{ criterio: 'Explica la idea' }]
  const [intento] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
    VALUES (${userId}, ${g.materia}, 'practico', ARRAY['Sumas'], 1, 0, 0, 0, false, NOW() - INTERVAL '1 hour', ${g.grupoId}, ${t.asignacionId})
    RETURNING id
  `) as { id: number }[]
  const [r] = (await sql`
    INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name, created_at)
    VALUES (${intento.id}, 0, 'eqd5-r0', ${consigna}, 'essay', ${[]}, NULL, NULL, ${JSON.stringify({ selectedText: respuesta, rubrica })}::jsonb, NULL, 'Se suman.', 'Sumas', NOW() - INTERVAL '1 hour')
    RETURNING id
  `) as { id: number }[]
  return r.id
}
const larga = (consigna: string, guia: string) => ({ id: `eqd5-l-${suf}`, topic: 't1', topicName: 'Sumas', type: 'essay', question: consigna, explanation: guia, rubrica: [{ criterio: 'Explica la idea' }] })

// ── 1 · Correcciones ────────────────────────────────────────────────────────────────────────────

for (const ancho of [390, 1280]) {
  test(`1 · Correcciones a ${ancho}: fórmulas, precios, consigna plegada, filtro y \\rule`, async ({ browser }) => {
    const { page } = await docenteNuevo(browser, ancho)
    const a = await grupo(page, `eqd5 Matemática ${suf}`, `eqd5 Curso A ${suf}`)
    const b = await grupo(page, `eqd5 Física ${suf}`, `eqd5 Curso B ${suf}`)
    let consigna = 'Explicá por qué $\\frac{1}{2}+\\frac{1}{3}=\\frac{5}{6}$ y compará con $x^2$. '
    consigna += 'Pensá un ejemplo de la vida diaria y contalo con tus palabras. '.repeat(30)
    consigna = `${consigna.slice(0, 1500 - 'FIN-DE-LA-CONSIGNA'.length)}FIN-DE-LA-CONSIGNA`
    const guia = 'Usa $\\sqrt{16}=4$ y menciona el denominador común.'
    const ta = await tarea(page, a, `eqd5 Larga ${suf}`, [larga(consigna, guia)])
    const corta = 'Contá cuánto sale cada una.'
    const tb = await tarea(page, b, `eqd5 Precios ${suf}`, [larga(corta, guia)])
    const respuestas = ['eqd5 Da $\\frac{5}{6}$ porque se igualan.', 'eqd5 Sale $100 y la otra $200', 'eqd5 U$S 100 - U$S 20', 'eqd5 Mirá $\\rule{500em}{500em}$ esto']
    const ids: number[] = []
    for (const [i, r] of respuestas.entries()) {
      const g = i === 0 ? a : b
      const u = await alumno(browser, g, `eqd5 Al${i} ${suf}`)
      ids.push(await escrita(g, i === 0 ? ta : tb, u.id, i === 0 ? consigna : corta, r))
    }

    await ir(page, '/teacher/correcciones')
    const tarjeta = (i: number) => contenido(page).locator(`[data-ensayo="${ids[i]}"]`)
    await expect(tarjeta(0)).toBeVisible({ timeout: 90_000 })
    const pregunta = contenido(page).locator(`[data-pregunta]:has([data-ensayo="${ids[0]}"])`)

    // Consigna plegada.
    const recorte = pregunta.locator('summary span.line-clamp-3')
    await expect(recorte).toBeVisible()
    await page.waitForTimeout(1500)
    const medir = () => recorte.evaluate((el) => ({ alto: Math.round(el.getBoundingClientRect().height), renglon: parseFloat(getComputedStyle(el).lineHeight), total: el.scrollHeight, formulas: el.querySelectorAll('.katex').length }))
    const plegada = await medir()
    console.log(`[eqd5 1] ${ancho} consigna ${consigna.length} letras, plegada: ${JSON.stringify(plegada)}`)
    expect.soft(plegada.alto, 'tres renglones').toBeLessThanOrEqual(Math.ceil(plegada.renglon * 3) + 8)
    expect.soft(plegada.total, 'está recortada').toBeGreaterThan(plegada.alto)
    await expect.soft(pregunta.locator('.katex').first(), 'fórmula en la consigna').toBeVisible()
    await page.screenshot({ path: archivo(`e2-consigna-plegada-${ancho}`) })
    await pregunta.locator('summary').click()
    const entera = pregunta.locator('details > div')
    await expect(entera).toContainText('FIN-DE-LA-CONSIGNA')
    const abierta = await entera.evaluate((el) => ({ alto: Math.round(el.getBoundingClientRect().height), total: el.scrollHeight, formulas: el.querySelectorAll('.katex').length }))
    console.log(`[eqd5 1] ${ancho} abierta: ${JSON.stringify(abierta)}`)
    expect.soft(abierta.total - abierta.alto, 'se lee entera').toBeLessThanOrEqual(2)
    expect.soft(abierta.formulas).toBeGreaterThanOrEqual(2)
    await expect.soft(recorte).toBeHidden()
    await expect.soft(pregunta.locator('header p .katex').first(), 'fórmula en la guía').toBeVisible()
    await expect.soft(tarjeta(0).locator('[data-respuesta] .katex'), 'fórmula en la respuesta').toBeVisible()

    // Precios: tal cual se escribieron.
    for (const i of [1, 2]) {
      const t = tarjeta(i)
      if (!(await t.locator('[data-respuesta]').isVisible())) await t.getByRole('button', { name: new RegExp(`eqd5 Al${i} `) }).click()
      await expect.soft(t.locator('[data-respuesta]')).toHaveText(respuestas[i])
      await expect.soft(t.locator('.katex')).toHaveCount(0)
    }
    // \rule: cerrada (vista previa) y abierta.
    const rota = tarjeta(3)
    const cabecera = await rota.locator('h3 button').evaluate((el) => Math.round(el.getBoundingClientRect().height))
    console.log(`[eqd5 1] ${ancho} \\rule cerrada: cabecera ${cabecera} px · desborde ${await desborde(page)}`)
    expect.soft(cabecera, 'la tarjeta cerrada sigue siendo una línea').toBeLessThanOrEqual(100)
    await rota.locator('h3 button').click()
    const caja = await rota.locator('[data-respuesta]').evaluate((el) => ({ alto: Math.round(el.getBoundingClientRect().height), ancho: Math.round(el.getBoundingClientRect().width), sobra: el.scrollWidth - el.clientWidth }))
    console.log(`[eqd5 1] ${ancho} \\rule abierta: ${JSON.stringify(caja)} · desborde ${await desborde(page)}`)
    expect.soft(await desborde(page)).toBeLessThanOrEqual(0)
    expect.soft(caja.alto, 'no tapa la pantalla').toBeLessThanOrEqual(500)
    if (ancho === 390) await rota.scrollIntoViewIfNeeded()
    if (ancho === 390) await page.screenshot({ path: archivo('e2-rule-390') })

    // Filtro: el borrador de lo oculto no se pierde.
    await tarjeta(0).getByRole('textbox', { name: T.devolucionGeneral }).fill('eqd5 borrador sin confirmar')
    const grupoSel = contenido(page).getByRole('combobox', { name: T.filtro.grupo, exact: true })
    const tareaSel = contenido(page).getByRole('combobox', { name: T.filtro.tarea, exact: true })
    await grupoSel.selectOption(String(b.grupoId))
    await expect.soft(tarjeta(0)).toBeHidden()
    await expect.soft(contenido(page).getByText(T.filtro.afuera(1), { exact: true })).toBeVisible()
    await grupoSel.selectOption(String(a.grupoId))
    await expect.soft(contenido(page).getByText(T.filtro.afuera(3), { exact: true })).toBeVisible()
    await expect.soft(tarjeta(0).getByRole('textbox', { name: T.devolucionGeneral })).toHaveValue('eqd5 borrador sin confirmar')
    await grupoSel.selectOption('')
    await tareaSel.selectOption(String(tb.quizId)).catch(async () => { await tareaSel.selectOption({ label: tb.titulo }) })
    await expect.soft(tarjeta(0)).toBeHidden()
    await expect.soft(contenido(page).getByText(T.filtro.afuera(1), { exact: true })).toBeVisible()
    await tareaSel.selectOption('')
    await expect.soft(tarjeta(0).getByRole('textbox', { name: T.devolucionGeneral })).toHaveValue('eqd5 borrador sin confirmar')
    expect.soft(await desborde(page)).toBeLessThanOrEqual(0)
    const pista = await contenido(page).locator('[data-ensayo] [aria-hidden="true"].nota').evaluateAll((es) => es.filter((e) => e.getClientRects().length).map((e) => { let p: Element | null = e; let fondo = 'rgba(0, 0, 0, 0)'; while (p && fondo === 'rgba(0, 0, 0, 0)') { fondo = getComputedStyle(p).backgroundColor; p = p.parentElement } return `${getComputedStyle(e).color} sobre ${fondo}` }))
    console.log(`[eqd5 1] ${ancho} pista de fórmula: ${JSON.stringify(pista)}`)
    await axe(page, `correcciones ${ancho}`)
  })
}

// ── 2 · Mis alumnos ─────────────────────────────────────────────────────────────────────────────

test('2 · Mis alumnos con 240 y dos cursos a 390: plegados, se abren al buscar y vuelven', async ({ browser }) => {
  const { page } = await docenteNuevo(browser)
  const a = await grupo(page, `eqd5 Matemática ${suf}`, `eqd5 Curso A ${suf}`)
  const b = await grupo(page, `eqd5 Física ${suf}`, `eqd5 Curso B ${suf}`)
  for (const [g, letra] of [[a, 'Alfa'], [b, 'Beta']] as const) {
    const nombres = Array.from({ length: 120 }, (_, i) => `eqd5 ${letra} ${String(i).padStart(3, '0')}`)
    await sql`INSERT INTO classroom_invitations (classroom_id, nombre) SELECT ${g.grupoId}::int, n FROM unnest(${nombres}::text[]) AS n`
  }
  await ir(page, '/teacher?seccion=alumnos&vista=alumnos')
  const pliegues = contenido(page).locator('details[data-seccion-plegable]')
  await expect(pliegues).toHaveCount(2, { timeout: 90_000 })
  const abiertos = () => pliegues.evaluateAll((ds) => ds.map((d) => (d as HTMLDetailsElement).open))
  const alto = () => page.evaluate(() => document.documentElement.scrollHeight)
  console.log(`[eqd5 2] alto plegado ${await alto()} · ${JSON.stringify(await pliegues.locator('summary').allInnerTexts())}`)
  expect.soft(await abiertos()).toEqual([false, false])
  for (const i of [0, 1]) await expect.soft(pliegues.nth(i).locator('summary')).toContainText(BUSCAR_ALUMNO.cuantos(120))
  expect.soft(await alto(), 'alto a 390 (antes 61937)').toBeLessThan(3000)
  await page.screenshot({ path: archivo('e2-alumnos-plegados-390') })
  await axe(page, 'mis alumnos plegado')

  const buscador = contenido(page).getByRole('combobox', { name: BUSCAR_ALUMNO.buscador.etiqueta })
  const cerrarLista = () => buscador.press('Escape').catch(() => {})
  await buscador.fill('Beta 05')
  await expect.poll(async () => (await abiertos()).filter(Boolean).length).toBe(1)
  console.log(`[eqd5 2] buscando «Beta 05»: ${JSON.stringify(await abiertos())}`)
  await expect.soft(contenido(page).getByRole('listitem').filter({ hasText: 'eqd5 Beta 050' }).last()).toBeVisible()
  await buscador.fill('eqd5')
  await expect.poll(async () => await abiertos()).toEqual([true, true])
  await buscador.fill('')
  await cerrarLista()
  await expect.poll(async () => await abiertos(), { message: 'al borrar vuelven plegados' }).toEqual([false, false])

  // Uno abierto a mano sigue abierto después de buscar y borrar. El primero es el de Física (Beta).
  await pliegues.nth(0).locator('summary').click()
  await expect.poll(async () => await abiertos()).toEqual([true, false])
  await axe(page, 'mis alumnos con un curso abierto')
  await buscador.fill('Alfa 05')
  await expect.poll(async () => (await abiertos())[1]).toBe(true)
  await buscador.fill('')
  await cerrarLista()
  await expect.poll(async () => await abiertos(), { message: 'como estaban' }).toEqual([true, false])

  // Filtrar por curso.
  const chips = contenido(page).getByRole('group', { name: BUSCAR_ALUMNO.filtro.etiqueta })
  await chips.getByRole('button', { name: new RegExp(b.curso) }).click()
  await page.waitForTimeout(800)
  const secciones = await pliegues.count()
  const filtrado = { pliegues: secciones, abiertos: await abiertos(), filaVisible: await contenido(page).getByText('eqd5 Beta 000', { exact: true }).first().isVisible(), alto: await alto() }
  console.log(`[eqd5 2] filtrado por curso B: ${JSON.stringify(filtrado)}`)
  expect.soft(filtrado.filaVisible, 'al filtrar se ven los del curso').toBe(true)
  await chips.getByRole('button', { name: BUSCAR_ALUMNO.filtro.todos, exact: true }).click()
  await expect.poll(async () => await abiertos()).toEqual([true, false])
  expect.soft(await desborde(page)).toBeLessThanOrEqual(0)
})

// ── 3 · Letra al 200 % ──────────────────────────────────────────────────────────────────────────

/** Controles cuyo texto no entra o se salen de la pantalla (sin contar lo que se desliza a propósito). */
const cortados = (page: Page) => contenido(page).evaluate((m) => [...m.querySelectorAll<HTMLElement>('button, a[href], summary, select')]
  .filter((x) => x.getClientRects().length && !x.closest('.sr-only'))
  // Lo que está en algo que se desliza de costado (una tabla) no está cortado.
  .filter((x) => { for (let p = x.parentElement; p && p !== m; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return false; return true })
  .filter((x) => { const r = x.getBoundingClientRect(); if (r.width < 2) return false; const dentro = [...x.querySelectorAll<HTMLElement>('*')].some((h) => h.getClientRects().length && !h.closest('.sr-only') && h.getBoundingClientRect().right > r.right + 1); return r.right > innerWidth + 1 || r.left < -1 || (x.tagName !== 'SELECT' && x.scrollWidth > x.clientWidth + 1) || dentro })
  .map((x) => `${x.tagName} «${(x.textContent ?? '').trim().slice(0, 40)}»`))

test('3 · letra al 200 % a 390: botones del curso y de la ficha, y la nota de los resultados', async ({ browser }) => {
  const { page } = await docenteNuevo(browser)
  const g = await grupo(page, `eqd5 Matemática ${suf}`, `eqd5 Curso ${suf}`)
  const opcion = (n: number) => ({ id: `eqd5-o${n}-${suf}`, topic: 't1', topicName: 'Sumas', type: 'multiple_choice', question: `eqd5 ¿Cuánto es ${n} + ${n}?`, options: [`${n * 2}`, `${n * 2 + 1}`, `${n * 2 + 2}`, `${n * 2 + 3}`], correctAnswer: 0, explanation: 'Se suman.' })
  const t = await tarea(page, g, `eqd5 Grande ${suf}`, [opcion(1), opcion(2)])
  const u = await alumno(browser, g, `eqd5 Lucía Fernández ${suf}`)

  const a = await u.contexto.newPage()
  await ir(a, '/aulas')
  await letraAl200(a)
  await contenido(a).getByRole('listitem').filter({ hasText: t.titulo }).getByRole('button', { name: /^Empezar/ }).click()
  const capa = a.getByRole('dialog', { name: CUESTIONARIO_A_PANTALLA.etiqueta })
  for (const n of [1, 2]) {
    await expect(capa.getByText(`¿Cuánto es ${n} + ${n}?`)).toBeVisible({ timeout: 90_000 })
    await capa.getByRole('radio').first().click()
    await capa.locator('[data-quiz-action-bar]').getByRole('button', { name: /^Verificar/ }).click()
    await capa.locator('[data-quiz-action-bar]').getByRole('button', { name: n < 2 ? /^Siguiente/ : /^Ver resultados/ }).click({ timeout: 60_000 })
  }
  await expect(capa.getByText('2 de 2 correctas')).toBeVisible({ timeout: 60_000 })
  await a.waitForTimeout(5000)
  const caja = await capa.evaluate((c) => {
    const card = [...c.querySelectorAll<HTMLElement>('[data-slot=card]')].find((x) => x.textContent?.includes('2 de 2 correctas'))!
    card.scrollIntoView({ block: 'start' })
    const r = card.getBoundingClientRect()
    const salen = [...card.querySelectorAll<HTMLElement>('*')].filter((x) => x.getClientRects().length && !x.closest('svg') && (x.getBoundingClientRect().right > r.right + 1 || x.getBoundingClientRect().left < r.left - 1)).map((x) => `${x.tagName} «${(x.textContent ?? '').slice(0, 20)}» ${Math.round(x.getBoundingClientRect().right - r.right)}`)
    return { tarjeta: [Math.round(r.left), Math.round(r.right)], salen: salen.slice(0, 5) }
  })
  console.log(`[eqd5 3] resultados: ${JSON.stringify(caja)} · desborde ${await desborde(a)}`)
  expect.soft(caja.salen, 'nada sale de la tarjeta de la nota').toEqual([])
  if ((await desborde(a)) > 0) console.log(`[eqd5 3] resultados, quién: ${JSON.stringify(await culpables(a))}`)
  expect.soft(await desborde(a)).toBeLessThanOrEqual(0)
  await a.screenshot({ path: archivo('d8-resultados-200') })

  await letraAl200(page)
  for (const [donde, ruta] of [['curso', `/teacher/grupos/${g.grupoId}`], ['ficha', `/teacher/alumnos/${u.id}`], ['Mis cursos', '/teacher?seccion=alumnos&vista=grupos']] as const) {
    await ir(page, ruta)
    await expect(contenido(page).getByText(/eqd5/).first()).toBeVisible({ timeout: 90_000 })
    await page.waitForTimeout(3000)
    const lista = await cortados(page)
    console.log(`[eqd5 3] ${donde}: desborde ${await desborde(page)} · cortados ${JSON.stringify(lista)}`)
    if ((await desborde(page)) > 0) console.log(`[eqd5 3] ${donde}, quién: ${JSON.stringify(await culpables(page))}`)
    if (donde === 'ficha') {
      const boton = contenido(page).getByRole('button', { name: 'Quitar de mis cursos' })
      await boton.scrollIntoViewIfNeeded()
      await page.screenshot({ path: archivo('e3-ficha-boton-200') })
    }
    expect.soft(lista, `${donde}: botones enteros`).toEqual([])
    expect.soft(await desborde(page), donde).toBeLessThanOrEqual(0)
  }
})

// ── 4 · Nombres de 80 letras (docente; lo del alumno lo cubre eqd3 punto 4) ─────────────────────

test('4 · nombres de 80 letras a 390: Mis cursos, ficha, curso, Correcciones, Tareas y Mis alumnos', async ({ browser }) => {
  const { page, docenteId } = await docenteNuevo(browser)
  const largo = (l: string) => `eqd5${l.repeat(76)}`
  const g = await grupo(page, `eqd5 Matemática ${suf}`, `eqd5 Curso ${suf}`)
  const t = await tarea(page, g, `eqd5 Escrita ${suf}`, [larga('Contá con tus palabras.', 'Cualquiera.')])
  const u = await alumno(browser, g, `eqd5 Ana ${suf}`)
  await escrita(g, t, u.id, 'Contá con tus palabras.', largo('R'))
  await sql`UPDATE users SET name = ${largo('N')} WHERE id = ${u.id}`
  await sql`UPDATE users SET name = ${largo('D')} WHERE id = ${docenteId}`
  await sql`UPDATE classroom_members SET display_name = ${largo('N')} WHERE user_id = ${u.id}`
  await sql`UPDATE classrooms SET name = ${largo('G')} WHERE id = ${g.grupoId}`
  await sql`UPDATE teacher_programs SET subject_name = ${largo('M')}, units = ${JSON.stringify([{ id: 'u1', name: largo('U'), topics: [{ id: 't1', name: largo('T') }] }])}::jsonb WHERE id = ${g.programaId}`
  await sql`UPDATE teacher_quizzes SET title = ${largo('Q')}, subject_name = ${largo('M')} WHERE id = ${t.quizId}`
  for (const [donde, ruta] of [
    ['Mis cursos', '/teacher?seccion=alumnos&vista=grupos'],
    ['curso', `/teacher/grupos/${g.grupoId}`],
    ['ficha', `/teacher/alumnos/${u.id}`],
    ['Correcciones', '/teacher/correcciones'],
    ['Tareas', '/teacher?seccion=tareas'],
    ['Mis alumnos', '/teacher?seccion=alumnos&vista=alumnos'],
  ] as const) {
    await ir(page, ruta)
    await expect(contenido(page).getByText(/eqd5(N|G|M|Q){5}/).first()).toBeAttached({ timeout: 90_000 })
    await page.waitForTimeout(2500)
    const sobra = await desborde(page)
    const quien = sobra > 0 ? await quienEnsancha(page) : ''
    console.log(`[eqd5 4] ${donde}: sobra ${sobra} ${JSON.stringify(quien)}`)
    expect.soft(sobra, `${donde}: scrollWidth == clientWidth`).toBe(0)
  }
})
