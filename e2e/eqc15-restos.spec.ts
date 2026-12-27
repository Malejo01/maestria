/**
 * EQC15.2 · Restos de los reportes y de la tarea corregida: «Ver quién la hizo» de un diagnóstico (y su CSV) sin nota,
 * la segunda corrección numerada y la campanita sin los reportes ya revisados. Contra staging, sin IA ni mails: los
 * intentos se escriben por SQL.
 *
 *   E2E_BASE=http://localhost:3400 npx playwright test e2e/eqc15-restos.spec.ts --workers=1
 */
import { readFileSync } from 'node:fs'
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { CONFIRMAR, MIS_TAREAS, REPORTES_DEL_GRUPO, REVISA_Y_APROBA } from '../lib/textos'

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
  for (const id of [...alumnos, ...docentes]) await sql`DELETE FROM feedback_reports WHERE user_id = ${id}`
  for (const id of docentes) await borrarTodo(sql, id, alumnos)
})

async function contextoNuevo(browser: Browser, ancho = 1280) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: ancho < 800 ? 844 : 800 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', acceptDownloads: true })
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

const temas = [{ id: 't1', name: 'Sumas' }]
const opcion = (n: number) => ({ id: `eqc15-q${n}-${suf}`, topic: 't1', topicName: 'Sumas', type: 'multiple_choice', question: `¿Cuánto es ${n} + ${n}?`, options: [`${n * 2}`, `${n * 2 + 1}`, `${n * 2 + 2}`, `${n * 2 + 3}`], correctAnswer: 0, explanation: 'Se suman.' })
const corta = () => ({ id: `eqc15-corta-${suf}`, topic: 't1', topicName: 'Sumas', type: 'short_answer', question: '¿Cómo se llama esa propiedad?', acceptedAnswers: ['conmutativa'], explanation: 'Se suman.' })

async function escenario(browser: Browser) {
  const docenteId = `eqc15-doc-${suf}`
  await crearDocente(sql, { id: docenteId, nombre: 'eqc15 Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(docenteId)
  const page = await (await contextoNuevo(browser)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => { await b.click() })
  await entrarConId(page, docenteId)
  const materia = `eqc15 Matemática ${suf}`
  const { program } = await pedir<{ program: { id: number } }>(page, '/api/teacher/programs', {
    subjectName: materia,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: program.id, name: `eqc15 Curso ${suf}` })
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

async function alumno(browser: Browser, e: Escenario, nombre: string) {
  const contexto = await contextoNuevo(browser, 390)
  const completo = `eqc15 ${nombre} ${suf}`
  const r = await contexto.request.post('/api/classrooms/join', { data: { code: e.codigo, displayName: completo }, timeout: 90_000 })
  expect(r.ok(), `unir: ${r.status()} ${await r.text()}`).toBe(true)
  const { id } = (await (await contexto.request.get('/api/student/viewer', { timeout: 90_000 })).json()) as { id: string }
  alumnos.push(id)
  return { id, contexto, page: await contexto.newPage(), nombre: completo }
}

/** Un intento entregado, escrito en la base. `null` = sin corregir. */
async function intento(e: Escenario, userId: string, asignacionId: number, correctas: (boolean | null)[]) {
  const bien = correctas.filter((c) => c === true).length
  const mal = correctas.filter((c) => c === false).length
  const nota = bien + mal ? (bien / (bien + mal)) * 10 : 0
  const [fila] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id, ungraded_answers)
    VALUES (${userId}, ${e.materia}, 'practico', ARRAY['Sumas'], ${correctas.length}, ${bien}, ${mal}, ${nota}, ${nota >= 6}, NOW() - INTERVAL '1 hour', ${e.grupoId}, ${asignacionId}, ${correctas.length - bien - mal})
    RETURNING id
  `) as { id: number }[]
  for (const [i, c] of correctas.entries()) {
    const escrita = c === null
    await sql`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name, created_at)
      VALUES (${fila.id}, ${i}, ${`eqc15-r${i}`}, ${escrita ? '¿Cómo se llama esa propiedad?' : `¿Cuánto es ${i + 1} + ${i + 1}?`}, ${escrita ? 'short_answer' : 'multiple_choice'}, ${[]}, NULL, NULL,
        ${JSON.stringify(escrita ? { selectedText: 'la del orden', acceptedAnswers: ['conmutativa'] } : { selectedIndex: c ? 0 : 1 })}::jsonb, ${c}, 'Se suman.', 'Sumas', NOW() - INTERVAL '1 hour')
    `
  }
}

async function ir(page: Page, ruta: string) {
  await page.goto(ruta, { timeout: 90_000 })
  await esperarHidratacion(page)
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
}
const captura = (page: Page, nombre: string) => page.screenshot({ path: `${carpetaDeCapturas('eqc/verif-eqc15')}/${nombre}.png`, fullPage: true })

// ── 1 · «Ver quién la hizo» de un diagnóstico ───────────────────────────────────────────────────

test('1 · «Ver quién la hizo» y el CSV: un diagnóstico sin nota ni promedio, una tarea común como siempre', async ({ browser }) => {
  const e = await escenario(browser)
  const comun = await tarea(e, `eqc15 Común ${suf}`, [opcion(1), opcion(2), corta()])
  const diag = await tarea(e, `eqc15 Diagnóstico ${suf}`, [opcion(1), opcion(2), corta()])
  const [d] = (await sql`INSERT INTO diagnosticos (teacher_id, classroom_id, teacher_program_id, modo) VALUES (${e.docenteId}, ${e.grupoId}, ${e.programaId}, 'integral') RETURNING id`) as { id: number }[]
  await sql`UPDATE teacher_quizzes SET tipo = 'diagnostico', diagnostico_id = ${d.id} WHERE id = ${diag.quizId}`
  const ana = await alumno(browser, e, 'Ana')
  const bruno = await alumno(browser, e, 'Bruno')
  const carla = await alumno(browser, e, 'Carla')
  await alumno(browser, e, 'Debe')
  for (const t of [comun, diag]) {
    await intento(e, ana.id, t.asignacionId, [true, true, null]) // una parte por corregir
    await intento(e, bruno.id, t.asignacionId, [false, false]) // corregida entera, baja
    await intento(e, carla.id, t.asignacionId, [null]) // todo por corregir
  }
  const page = e.docente

  for (const ancho of [1280, 390]) {
    await page.setViewportSize({ width: ancho, height: ancho < 800 ? 844 : 800 })
    for (const [t, esDiag] of [[diag, true], [comun, false]] as const) {
      const clase = esDiag ? 'diagnóstico' : 'común'
      await ir(page, `/teacher/grupos/${e.grupoId}?pestana=tareas`)
      const tarjeta = contenido(page).getByRole('listitem').filter({ hasText: t.titulo }).filter({ hasText: 'Intentos' })
      await tarjeta.getByRole('button', { name: /^Ver quién/ }).click({ timeout: 90_000 })
      const planilla = contenido(page).locator('[data-planilla-abierta]')
      await expect(planilla).toContainText(bruno.nombre, { timeout: 60_000 })
      const texto = (await planilla.innerText()).replace(/\s+/g, ' ')
      console.log(`[eqc15 1] ${ancho} ${clase}: ${texto}`)
      await captura(page, `quien-la-hizo-${clase === 'común' ? 'comun' : 'diagnostico'}-${ancho}`)
      const ordenes = ancho < 800 ? await planilla.locator('option').allInnerTexts() : []
      if (ancho < 800) console.log(`[eqc15 1] ${ancho} ${clase}: opciones de orden ${JSON.stringify(ordenes)}`)
      const enlaces = await planilla.getByRole('link').evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''))
      const mensajes = enlaces.filter((h) => h.startsWith('https://wa.me/')).map((h) => new URL(h).searchParams.get('text') ?? '')
      if (mensajes.length) console.log(`[eqc15 1] ${ancho} ${clase}: mensajes ${JSON.stringify(mensajes)}`)
      // «Contarle cómo le fue» de quien sacó mal: se abre y se lee el mensaje entero.
      await planilla.getByText('Contarle cómo le fue', { exact: true }).nth(1).click()
      const ventana = page.getByRole('dialog', { name: 'Contarle cómo le fue' })
      const comoLeFue = [await ventana.getByRole('textbox', { name: 'Mensaje para WhatsApp', exact: true }).inputValue()]
      await page.keyboard.press('Escape')
      await expect(ventana).toHaveCount(0)
      console.log(`[eqc15 1] ${ancho} ${clase}: cómo le fue ${JSON.stringify(comoLeFue)}`)
      if (esDiag) for (const m of comoLeFue) expect.soft(m, 'el mensaje de un diagnóstico no lleva nota').not.toMatch(/nota|\d,\d/i)
      if (esDiag) {
        await expect.soft(planilla, `${ancho} diagnóstico: sin promedio, nota ni «Debajo de»`).not.toContainText(/promedio|mejor nota|debajo de|\bnota\b/i)
        expect.soft(texto, `${ancho} diagnóstico: ningún número de nota`).not.toMatch(/\b\d{1,2},\d\b|\/10\b/)
        await expect.soft(planilla, `${ancho} diagnóstico: lo que falta corregir sigue a la vista`).toContainText(/por corregir/i)
        await expect.soft(planilla, `${ancho} diagnóstico`).toContainText(/falta corregir/i)
        for (const m of mensajes) expect.soft(m, 'el mensaje no lleva nota').not.toMatch(/nota|\/10|\d,\d/i)
        expect.soft(ordenes.join(' '), `${ancho} diagnóstico: no se ordena por nota`).not.toMatch(/nota|promedio/i)
      } else {
        await expect.soft(planilla, `${ancho} común: con nota`).toContainText(/nota/i)
        await expect.soft(planilla, `${ancho} común: con «Debajo de»`).toContainText(/debajo de/i)
      }
      await sinViolacionesGraves(page, `quién la hizo ${clase}`)
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${ancho} ${clase}: desborde`).toBeLessThanOrEqual(0)

      const [bajada] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), planilla.getByRole('button', { name: /CSV|Descargar/ }).click()])
      const csv = readFileSync((await bajada.path())!, 'utf8').replace(/^﻿/, '').trim().split(/\r?\n/)
      console.log(`[eqc15 1] ${ancho} ${clase} CSV:\n${csv.join('\n')}`)
      if (esDiag) {
        expect.soft(csv[0], 'CSV del diagnóstico: sin columnas de nota').not.toMatch(/nota|promedio/i)
        expect.soft(csv.slice(1).join('\n'), 'CSV del diagnóstico: sin valores de nota').not.toMatch(/(^|[;,"])\s*(10|\d[.,]\d+)\s*($|[;,"])/m)
        const separador = csv[0].includes(';') ? ';' : ','
        for (const fila of csv.slice(1)) expect.soft(fila.split(separador).length, `misma cantidad de columnas: ${fila}`).toBeGreaterThanOrEqual(csv[0].split(separador).length)
      } else {
        expect.soft(csv[0], 'CSV de la común: con nota y promedio').toMatch(/nota/i)
        expect.soft(csv[0]).toMatch(/promedio/i)
      }
    }
  }
})

// ── 2 · Corregir dos veces una tarea ya entregada ───────────────────────────────────────────────

test('2 · la segunda corrección queda como «(versión anterior 2)», y quien entregó no ve la marca', async ({ browser }) => {
  const e = await escenario(browser)
  const t = await tarea(e, `eqc15 Guía ${suf}`, [opcion(1), opcion(2), opcion(3)])
  const ana = await alumno(browser, e, 'Ana')
  const beto = await alumno(browser, e, 'Beto')
  await intento(e, ana.id, t.asignacionId, [true, true, true])
  const page = e.docente
  const titulos = async () => ((await sql`SELECT id, title FROM teacher_quizzes WHERE teacher_program_id = ${e.programaId} ORDER BY id`) as { id: number; title: string }[])

  async function corregir(quizId: number) {
    await ir(page, `/teacher?seccion=tareas&revisar=${quizId}`)
    await contenido(page).getByRole('button', { name: REVISA_Y_APROBA.quitarEtiqueta(2), exact: true }).click({ timeout: 90_000 })
    await page.getByRole('button', { name: CONFIRMAR.quitarPregunta.si, exact: true }).click()
    await contenido(page).getByRole('button', { name: /^Guardar( cambios)?$/ }).and(page.locator(':enabled')).first().click()
    const dialogo = page.getByRole('dialog')
    await dialogo.getByRole('button', { name: 'Guardar como copia', exact: true }).click({ timeout: 60_000 })
    await expect(dialogo).toBeHidden({ timeout: 60_000 })
  }

  await corregir(t.quizId)
  const primera = await titulos()
  console.log(`[eqc15 2] tras la primera: ${JSON.stringify(primera)}`)
  expect(primera.map((q) => q.title)).toEqual([`${t.titulo} ${MIS_TAREAS.versionAnterior}`, t.titulo])

  await intento(e, beto.id, t.asignacionId, [true, false])
  await corregir(primera[1].id)
  const segunda = await titulos()
  console.log(`[eqc15 2] tras la segunda: ${JSON.stringify(segunda)}`)
  const dosVersiones = `${t.titulo} ${MIS_TAREAS.versionAnterior.slice(0, -1)} 2)`
  expect(segunda.map((q) => q.title)).toEqual([`${t.titulo} ${MIS_TAREAS.versionAnterior}`, dosVersiones, t.titulo])

  await ir(page, '/teacher?seccion=tareas')
  for (const titulo of segunda.map((q) => q.title)) await expect.soft(contenido(page).getByText(titulo, { exact: true }), titulo).toBeVisible({ timeout: 60_000 })
  await captura(page, 'mis-tareas-dos-versiones-1280')
  await page.setViewportSize({ width: 390, height: 844 })
  await ir(page, '/teacher?seccion=tareas')
  await expect(contenido(page).getByText(dosVersiones, { exact: true })).toBeVisible({ timeout: 60_000 })
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), '390: desborde').toBeLessThanOrEqual(0)
  await captura(page, 'mis-tareas-dos-versiones-390')

  for (const a of [ana, beto]) {
    for (const ruta of ['/aulas', '/history']) {
      await ir(a.page, ruta)
      await expect(contenido(a.page)).toContainText(/eqc15/, { timeout: 60_000 })
      await a.page.waitForTimeout(1500)
      await expect.soft(a.page.locator('body'), `${a.nombre} ${ruta}`).not.toContainText(/versi[oó]n anterior/i)
    }
  }
})

// ── 3 · La campanita sin los reportes ya revisados ──────────────────────────────────────────────

test('3 · la campanita no cuenta un reporte revisado, resuelto ni descartado', async ({ browser }) => {
  const e = await escenario(browser)
  const t = await tarea(e, `eqc15 Guía ${suf}`, [opcion(1), opcion(2), opcion(3)])
  const a = await alumno(browser, e, 'Reporta')
  const page = e.docente
  const reportar = async (texto: string, questionIndex: number) =>
    (await pedir<{ id: number }>(await a.contexto.newPage(), '/api/feedback', { description: texto, pathname: '/aulas', teacherQuizId: t.quizId, assignmentId: t.asignacionId, classroomId: e.grupoId, questionIndex })).id
  const uno = `eqc15 primero ${suf}`
  const dos = `eqc15 segundo ${suf}`
  await reportar(uno, 0)
  await reportar(dos, 1)

  const deReportes = async () => {
    const r = (await (await page.request.get('/api/teacher/avisos', { timeout: 90_000 })).json()) as { avisos: { tipo?: string; clave: string; titulo: string; detalle: string; href: string }[] }
    return r.avisos.filter((x) => x.clave.startsWith('reporte') || /report/i.test(x.titulo))
  }
  const enElPanel = async (cuando: string) => {
    await ir(page, '/teacher?seccion=materias')
    await page.getByRole('banner').getByRole('button', { name: /^Avisos/ }).click({ timeout: 60_000 })
    const panel = page.getByRole('dialog', { name: 'Avisos' })
    await expect(panel).not.toContainText('Cargando', { timeout: 60_000 })
    await page.waitForTimeout(1000)
    const texto = (await panel.innerText()).replace(/\s+/g, ' ')
    console.log(`[eqc15 3] ${cuando}: panel «${texto}»; api ${JSON.stringify((await deReportes()).map((x) => `${x.titulo} · ${x.detalle} · ${x.href}`))}`)
    return texto
  }

  const T = REPORTES_DEL_GRUPO
  expect(await enElPanel('dos sin revisar')).toMatch(/reportaron 2|2 (problemas|reportes)/i)
  const revisar = async (texto: string) => {
    await ir(page, `/teacher/grupos/${e.grupoId}`)
    const toggle = contenido(page).getByRole('button', { name: /reportaron \d+ problema/ })
    await toggle.click({ timeout: 90_000 })
    const fila = contenido(page).getByRole('listitem').filter({ hasText: texto })
    await fila.getByRole('button', { name: new RegExp(`^${T.yaLaRevise}`) }).click()
    await expect(fila).toHaveCount(0, { timeout: 60_000 })
  }
  await revisar(uno)
  const conUno = await enElPanel('uno revisado')
  expect(conUno).toMatch(/report/i)
  expect(conUno).not.toMatch(/reportaron 2|2 (problemas|reportes)/i)
  await revisar(dos)
  expect(await enElPanel('los dos revisados')).not.toMatch(/report/i)
  expect(await deReportes()).toEqual([])
  await captura(page, 'campanita-sin-reportes-1280')

  // Resuelto y descartado por la administración: tampoco cuentan. Uno nuevo, sí.
  const tres = await reportar(`eqc15 tercero ${suf}`, 2)
  const cuatro = await reportar(`eqc15 cuarto ${suf}`, 0)
  expect(await deReportes(), 'uno nuevo vuelve a avisar').toHaveLength(1)
  await sql`UPDATE feedback_reports SET status = 'resuelto' WHERE id = ${tres}`
  await sql`UPDATE feedback_reports SET status = 'descartado' WHERE id = ${cuatro}`
  expect(await deReportes(), 'resuelto y descartado no cuentan').toEqual([])
  expect(await enElPanel('resuelto y descartado')).not.toMatch(/report/i)
})
