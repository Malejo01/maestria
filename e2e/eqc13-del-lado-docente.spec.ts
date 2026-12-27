/**
 * EQC13.1 · Del lado docente: la copia que avisa la clave cambiada, la barra de «Revisá y aprobá», el diagnóstico sin
 * promedio, «Revisar cortas» y el «Confirmar» apagado. Contra la base de verdad.
 *
 * Sin IA: los intentos (también las cortas y las largas pendientes) se cargan por SQL, sin pasar por la entrega, que
 * haría corregir al servidor; el diagnóstico se arma por SQL y no se toca «Sugerir nota».
 *
 *   E2E_BASE=http://localhost:3400 npx playwright test e2e/eqc13-del-lado-docente.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { ENSAYO, ETIQUETAS_ACCESIBLES, PAGINA_DEL_GRUPO, REVISA_Y_APROBA, REVISION_DEL_CUESTIONARIO } from '../lib/textos'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

const ZONA = 'America/Argentina/Buenos_Aires'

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
  for (const id of docentes) await borrarTodo(sql, id, alumnos)
})

const carpeta = () => {
  const c = carpetaDeCapturas('eqc/verif-eqc13')
  mkdirSync(c, { recursive: true })
  return c
}

async function contextoNuevo(browser: Browser, ancho = 390) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 844 }, locale: 'es-AR', timezoneId: ZONA })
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
const base = (id: string, question: string) => ({ id, topic: 't1', topicName: 'Sumas', question, explanation: 'Se suman.' })
const opcionMultiple = (n: number) => ({ ...base(`eqc13-q${n}-${suf}`, `¿Cuánto es ${n} + ${n}?`), type: 'multiple_choice', options: [`${n * 2}`, `${n * 2 + 1}`, `${n * 2 + 2}`, `${n * 2 + 3}`], correctAnswer: 0 })
const CONSIGNA_LARGA = 'Explicá con tus palabras por qué el orden de los sumandos no cambia el resultado.'
const CRITERIOS = ['Nombra la propiedad', 'Da un ejemplo propio', 'Escribe con claridad']

/** Docente de curso y su grupo, ya con sesión en el celular. */
async function escenario(browser: Browser) {
  const docenteId = `eqc13-doc-${suf}`
  await crearDocente(sql, { id: docenteId, nombre: 'eqc13 Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(docenteId)
  const page = await (await contextoNuevo(browser)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => {
    await b.click()
  })
  await entrarConId(page, docenteId)
  const materia = `eqc13 Matemática ${suf}`
  const { program } = await pedir<{ program: { id: number } }>(page, '/api/teacher/programs', {
    subjectName: materia,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: program.id, name: `eqc13 Curso ${suf}` })
  return { docente: page, docenteId, grupoId: classroom.id, codigo: classroom.join_code, programaId: program.id, materia }
}
type Escenario = Awaited<ReturnType<typeof escenario>>

async function cuestionario(e: Escenario, titulo: string, preguntas: object[]) {
  const { quiz } = await pedir<{ quiz: { id: number } }>(e.docente, '/api/teacher/quizzes', {
    teacherProgramId: e.programaId, title: titulo, subjectName: e.materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: preguntas.length, questions: preguntas,
  })
  return quiz.id
}
async function mandar(e: Escenario, quizId: number) {
  await pedir(e.docente, `/api/teacher/classrooms/${e.grupoId}/assignments`, { teacherQuizId: quizId, maxAttempts: 2 })
  const [fila] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${e.grupoId} AND teacher_quiz_id = ${quizId}`) as { id: number }[]
  return fila.id
}

async function alumno(browser: Browser, e: Escenario, nombre: string) {
  const contexto = await contextoNuevo(browser)
  const r = await contexto.request.post('/api/classrooms/join', { data: { code: e.codigo, displayName: `eqc13 ${nombre} ${suf}` }, timeout: 90_000 })
  expect(r.ok(), `unir: ${r.status()} ${await r.text()}`).toBe(true)
  const { id } = (await (await contexto.request.get('/api/student/viewer', { timeout: 90_000 })).json()) as { id: string }
  alumnos.push(id)
  return id
}

type Respuesta = { tipo: 'multiple_choice' | 'short_answer' | 'essay'; consigna: string; payload: object; correcta: boolean | null }
/** Un intento entregado, escrito en la base: el servidor no llama a nadie. */
async function intento(e: Escenario, userId: string, asignacionId: number, respuestas: Respuesta[]) {
  const bien = respuestas.filter((r) => r.correcta === true).length
  const mal = respuestas.filter((r) => r.correcta === false).length
  const nota = bien + mal ? (bien / (bien + mal)) * 10 : 0
  const [fila] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
    VALUES (${userId}, ${e.materia}, 'practico', ARRAY['Sumas'], ${respuestas.length}, ${bien}, ${mal}, ${nota}, ${nota >= 6}, NOW() - INTERVAL '1 hour', ${e.grupoId}, ${asignacionId})
    RETURNING id
  `) as { id: number }[]
  for (const [i, r] of respuestas.entries()) {
    await sql`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name, created_at)
      VALUES (${fila.id}, ${i}, ${`eqc13-r${i}`}, ${r.consigna}, ${r.tipo}, ${[]}, NULL, NULL, ${JSON.stringify(r.payload)}::jsonb, ${r.correcta}, 'Se suman.', 'Sumas', NOW() - INTERVAL '1 hour')
    `
  }
}
const unaBien: Respuesta = { tipo: 'multiple_choice', consigna: '¿Cuánto es 1 + 1?', payload: { selectedIndex: 0 }, correcta: true }

async function ir(page: Page, ruta: string) {
  await page.goto(ruta, { timeout: 90_000 })
  await esperarHidratacion(page)
  await page.waitForLoadState('networkidle').catch(() => {})
}

const usoDeIa = async (e: Escenario) => ((await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id = ANY(${[e.docenteId, ...alumnos]}::text[])`) as { n: number }[])[0].n

test('a · guardar como copia avisa solo si cambió una respuesta correcta', async ({ browser }) => {
  const e = await escenario(browser)
  const quizId = await cuestionario(e, `eqc13 Guía ${suf}`, [1, 2, 3].map(opcionMultiple))
  const asignacion = await mandar(e, quizId)
  await intento(e, await alumno(browser, e, 'Rindio'), asignacion, [unaBien])
  const page = e.docente

  async function dialogoAlGuardar(editar: () => Promise<void>) {
    await ir(page, `/teacher/tareas/${quizId}/revisar`)
    await contenido(page).getByRole('button', { name: REVISA_Y_APROBA.editarEtiqueta(1), exact: true }).click({ timeout: 90_000 })
    await editar()
    await contenido(page).getByRole('button', { name: REVISA_Y_APROBA.terminarEdicionEtiqueta(1), exact: true }).click()
    await contenido(page).getByRole('button', { name: /^Guardar( cambios)?$/ }).and(page.locator(':enabled')).first().click()
    const dialogo = page.getByRole('dialog').filter({ has: page.getByRole('button', { name: REVISION_DEL_CUESTIONARIO.guardarComoCopia, exact: true }) })
    await expect(dialogo).toContainText('1 alumno ya la rindió', { timeout: 60_000 })
    await expect(dialogo).toContainText('hace que los cursos pasen a usar')
    console.log(`[eqc13 a] ${(await dialogo.innerText()).replace(/\s+/g, ' ')}`)
    return dialogo
  }

  const conClave = await dialogoAlGuardar(async () => {
    await contenido(page).getByRole('radio', { name: ETIQUETAS_ACCESIBLES.opcion.marcarCorrecta('B'), exact: true }).check()
  })
  await expect(conClave).toContainText(REVISION_DEL_CUESTIONARIO.cambiasteLaClave)
  await sinViolacionesGraves(page, 'diálogo de la copia con clave cambiada')
  await page.screenshot({ path: `${carpeta()}/copia-con-clave-cambiada-390.png` })

  // Recargar descarta lo sin guardar (el aviso del navegador se acepta).
  page.on('dialog', (d) => void d.accept())
  const soloEnunciado = await dialogoAlGuardar(async () => {
    await contenido(page).getByRole('textbox', { name: 'Enunciado', exact: true }).fill('¿Cuánto da 1 + 1?')
  })
  await expect(soloEnunciado).not.toContainText('Cambiaste la respuesta correcta')
  await soloEnunciado.getByRole('button', { name: REVISION_DEL_CUESTIONARIO.cancelar, exact: true }).click()
  expect(await usoDeIa(e)).toBe(0)
})

/** Renglones del contador y qué cosas de la barra se montan entre sí. */
async function medirBarra(donde: Locator, etiqueta: string) {
  const barra = donde.locator('[data-barra-fija]')
  await barra.scrollIntoViewIfNeeded()
  const m = await barra.evaluate((b) => {
    const p = b.querySelector('p') as HTMLElement
    const rango = document.createRange()
    rango.selectNodeContents(p)
    const renglones = new Set([...rango.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top / 4))).size
    const piezas = [p, ...b.querySelectorAll('button, [data-slot="badge"]')]
      .filter((x) => (x as HTMLElement).getClientRects().length > 0)
      .map((x) => ({ n: (x.textContent || x.getAttribute('aria-label') || '').trim().slice(0, 40), r: x.getBoundingClientRect() }))
    const montados: string[] = []
    piezas.forEach((a, i) => piezas.slice(i + 1).forEach((c) => {
      if (Math.min(a.r.right, c.r.right) - Math.max(a.r.left, c.r.left) > 0.5 && Math.min(a.r.bottom, c.r.bottom) - Math.max(a.r.top, c.r.top) > 0.5) montados.push(`${a.n} × ${c.n}`)
    }))
    const caja = b.getBoundingClientRect()
    return {
      texto: p.textContent,
      renglones,
      alto: Math.round(p.getBoundingClientRect().height),
      renglon: parseFloat(getComputedStyle(p).lineHeight),
      ancho: Math.round(p.getBoundingClientRect().width),
      montados,
      salidos: piezas.filter((x) => x.r.left < caja.left - 0.5 || x.r.right > caja.right + 0.5).map((x) => x.n),
      desborde: b.scrollWidth - b.clientWidth,
      pagina: document.documentElement.scrollWidth - window.innerWidth,
      piezas: piezas.map((x) => x.n),
    }
  })
  console.log(`[eqc13 b] ${etiqueta}: ${JSON.stringify(m)}`)
  expect.soft(Math.round(m.alto / m.renglon), `${etiqueta}: renglones del contador`).toBeLessThanOrEqual(2)
  expect.soft(m.montados, `${etiqueta}: montados`).toEqual([])
  expect.soft(m.salidos, `${etiqueta}: se salen`).toEqual([])
  expect.soft(m.desborde, etiqueta).toBeLessThanOrEqual(0)
  expect.soft(m.pagina, etiqueta).toBeLessThanOrEqual(0)
}

test('b · la barra de «Revisá y aprobá» a 360 y 390, en página y en diálogo, sin cambios y editando', async ({ browser }) => {
  const e = await escenario(browser)
  const doce = Array.from({ length: 12 }, (_, i) => opcionMultiple(i + 1))
  const suelta = await cuestionario(e, `eqc13 Suelta ${suf}`, doce)
  const pendiente = await cuestionario(e, `eqc13 Pendiente ${suf}`, doce)
  await sql`UPDATE teacher_quizzes SET status = 'pending_share' WHERE id = ${pendiente}`
  const diag = await cuestionario(e, `eqc13 Diagnóstico ${suf}`, doce)
  const [d] = (await sql`INSERT INTO diagnosticos (teacher_id, classroom_id, teacher_program_id, modo) VALUES (${e.docenteId}, ${e.grupoId}, ${e.programaId}, 'integral') RETURNING id`) as { id: number }[]
  await sql`UPDATE teacher_quizzes SET tipo = 'diagnostico', diagnostico_id = ${d.id}, status = 'pending_share' WHERE id = ${diag}`
  const page = e.docente
  page.on('dialog', (x) => void x.accept())

  const superficies: { nombre: string; abrir: () => Promise<Locator> }[] = [
    { nombre: 'página', abrir: async () => (await ir(page, `/teacher/tareas/${suelta}/revisar`), contenido(page)) },
    { nombre: 'Mis tareas', abrir: async () => (await ir(page, `/teacher?seccion=tareas&revisar=${pendiente}`), contenido(page)) },
    {
      nombre: 'diálogo',
      abrir: async () => {
        await ir(page, `/teacher/grupos/${e.grupoId}?pestana=diagnosticos`)
        await contenido(page).getByRole('button', { name: /^Revisá y aprobá / }).click({ timeout: 90_000 })
        return page.getByRole('dialog')
      },
    },
  ]
  for (const ancho of [360, 390]) {
    for (const s of superficies) {
      await page.setViewportSize({ width: ancho, height: 844 })
      const donde = await s.abrir()
      await expect(donde.locator('[data-contador-revisadas]')).toBeVisible({ timeout: 90_000 })
      for (let n = 1; n <= 11; n++) {
        const aprobar = donde.getByRole('button', { name: REVISA_Y_APROBA.aprobarEtiqueta(n), exact: true })
        if (await aprobar.count()) await aprobar.click()
      }
      await expect(donde.locator('[data-contador-revisadas]')).toHaveText('11 de 12 revisadas')
      await page.waitForTimeout(600)
      await medirBarra(donde, `${ancho} ${s.nombre} sin cambios`)

      await donde.getByRole('button', { name: REVISA_Y_APROBA.editarEtiqueta(12), exact: true }).click()
      await donde.getByRole('textbox', { name: 'Enunciado', exact: true }).fill('¿Cuánto da 12 + 12?')
      await donde.getByRole('button', { name: REVISA_Y_APROBA.terminarEdicionEtiqueta(12), exact: true }).click()
      await expect(donde.locator('[data-barra-fija]')).toContainText('1 editada')
      await expect(donde.locator('[data-barra-fija]')).toContainText(REVISION_DEL_CUESTIONARIO.cambiosSinGuardar)
      await page.waitForTimeout(600)
      await medirBarra(donde, `${ancho} ${s.nombre} editando`)
      if (s.nombre === 'diálogo') {
        // La barra pegada al borde de arriba del diálogo: por encima no se ve pasar ninguna pregunta.
        const hueco = await donde.evaluate((d) => Math.round(d.querySelector('[data-barra-fija]')!.getBoundingClientRect().top - d.getBoundingClientRect().top))
        console.log(`[eqc13 b] ${ancho} hueco sobre la barra en el diálogo: ${hueco} px`)
        expect.soft(hueco, `${ancho}: hueco sobre la barra`).toBeLessThanOrEqual(30)
      }
      if (ancho === 390) await page.screenshot({ path: `${carpeta()}/barra-${s.nombre.normalize('NFD').replace(/\p{M}/gu, '').replace(/ /g, '-').toLowerCase()}-390.png` })
    }
  }
  expect(await usoDeIa(e)).toBe(0)
})

test('c · la tarjeta del diagnóstico no muestra promedio y cerrarlo dice qué cuenta', async ({ browser }) => {
  const e = await escenario(browser)
  const comun = await cuestionario(e, `eqc13 Común ${suf}`, [1, 2].map(opcionMultiple))
  const diag = await cuestionario(e, `eqc13 Diagnóstico ${suf}`, [1, 2].map(opcionMultiple))
  const deLaComun = await mandar(e, comun)
  const delDiag = await mandar(e, diag)
  const [d] = (await sql`INSERT INTO diagnosticos (teacher_id, classroom_id, teacher_program_id, modo) VALUES (${e.docenteId}, ${e.grupoId}, ${e.programaId}, 'integral') RETURNING id`) as { id: number }[]
  await sql`UPDATE teacher_quizzes SET tipo = 'diagnostico', diagnostico_id = ${d.id} WHERE id = ${diag}`
  const ana = await alumno(browser, e, 'Ana')
  await intento(e, ana, deLaComun, [unaBien, unaBien])
  await intento(e, ana, delDiag, [unaBien, unaBien])
  const page = e.docente

  await ir(page, `/teacher/grupos/${e.grupoId}?pestana=tareas`)
  const tarjeta = (titulo: string) => contenido(page).getByRole('listitem').filter({ hasText: titulo }).filter({ hasText: 'Intentos' })
  await expect(tarjeta(`eqc13 Común ${suf}`)).toContainText('Entregó 1 de 1', { timeout: 90_000 })
  await expect(tarjeta(`eqc13 Común ${suf}`)).toContainText('Promedio')
  await expect(tarjeta(`eqc13 Diagnóstico ${suf}`)).toContainText('Entregó 1 de 1')
  await expect(tarjeta(`eqc13 Diagnóstico ${suf}`)).not.toContainText('Promedio')
  await tarjeta(`eqc13 Diagnóstico ${suf}`).scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${carpeta()}/tarjeta-de-diagnostico-390.png` })

  await ir(page, `/teacher/grupos/${e.grupoId}?pestana=diagnosticos`)
  await contenido(page).getByRole('button', { name: 'Cerrar diagnóstico', exact: true }).click({ timeout: 90_000 })
  const dialogo = page.getByRole('dialog', { name: '¿Cerrar este diagnóstico?' })
  await expect(dialogo).toContainText('Nadie más va a poder empezarlo. Cuenta lo que entreguen: quien lo tiene abierto puede hacerlo hasta 2 horas después. Quien lo deje a la mitad no aparece.')
  await sinViolacionesGraves(page, 'diálogo de cerrar el diagnóstico')
  await page.screenshot({ path: `${carpeta()}/cerrar-diagnostico-390.png` })
  await dialogo.getByRole('button', { name: 'Sí, cerrarlo', exact: true }).click()
  await expect(dialogo).toBeHidden({ timeout: 60_000 })
  await expect(contenido(page).getByText('Cerrado: ya nadie puede empezarlo. Cuenta lo que entreguen; quien lo tenía abierto al cerrarse tiene 2 horas. Lo que quede a la mitad no aparece.')).toBeVisible({ timeout: 60_000 })
  expect(await usoDeIa(e)).toBe(0)
})

/** Una tarea con una larga y una corta, con dos entregas pendientes: las cortas quedan lejos, debajo de las largas. */
async function conPendientes(browser: Browser) {
  const e = await escenario(browser)
  const quizId = await cuestionario(e, `eqc13 Escritas ${suf}`, [
    { ...base(`eqc13-larga-${suf}`, CONSIGNA_LARGA), type: 'essay', rubrica: CRITERIOS.map((criterio) => ({ criterio })) },
    { ...base(`eqc13-corta-${suf}`, '¿Cómo se llama esa propiedad?'), type: 'short_answer', acceptedAnswers: ['conmutativa'] },
  ])
  const asignacion = await mandar(e, quizId)
  for (const nombre of ['Ana', 'Bruno']) {
    await intento(e, await alumno(browser, e, nombre), asignacion, [
      { tipo: 'essay', consigna: CONSIGNA_LARGA, payload: { selectedText: `eqc13 ${nombre}: da lo mismo sumar 2 y 3 que 3 y 2, porque se juntan las mismas cosas.`, rubrica: CRITERIOS.map((criterio) => ({ criterio })) }, correcta: null },
      { tipo: 'short_answer', consigna: '¿Cómo se llama esa propiedad?', payload: { selectedText: 'la del orden', acceptedAnswers: ['conmutativa'] }, correcta: null },
    ])
  }
  return { e, asignacion }
}

test('d · «Revisar cortas» deja las cortas a la vista, y no mueve a quien ya se desplazó', async ({ browser }) => {
  const { e } = await conPendientes(browser)
  const page = e.docente
  const seccion = contenido(page).locator('#cortas')
  async function aLaVista(cuando: string) {
    await expect(seccion).toBeVisible({ timeout: 90_000 })
    await page.waitForTimeout(2500)
    const m = await seccion.evaluate((s) => ({ arriba: Math.round(s.getBoundingClientRect().top), desplazado: Math.round(window.scrollY), enLaPagina: Math.round(s.getBoundingClientRect().top + window.scrollY) }))
    console.log(`[eqc13 d] ${cuando}: ${JSON.stringify(m)}`)
    expect(m.enLaPagina, 'las cortas quedan más abajo de una pantalla').toBeGreaterThan(844)
    expect.soft(m.arriba, cuando).toBeGreaterThanOrEqual(0)
    expect.soft(m.arriba, cuando).toBeLessThanOrEqual(200)
  }

  await ir(page, '/teacher')
  const boton = contenido(page).getByRole('link', { name: /^Revisar cortas/ }).or(contenido(page).getByRole('button', { name: /^Revisar cortas/ }))
  await boton.first().click({ timeout: 90_000 })
  await page.waitForURL(/\/teacher\/correcciones#cortas$/, { timeout: 90_000 })
  await aLaVista('navegando desde Hoy')
  await page.screenshot({ path: `${carpeta()}/revisar-cortas-390.png` })
  for (const vez of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    await page.reload()
    await esperarHidratacion(page)
    await aLaVista(`recargando (${vez})`)
  }
  await ir(page, '/teacher')
  await ir(page, '/teacher/correcciones#cortas')
  await aLaVista('entrando por la dirección')

  // Ya se desplazó: la página se ve antes de que responda el código (celular lento), se mueve y recién ahí llega.
  await ir(page, '/teacher')
  let soltar = () => {}
  const llega = new Promise<void>((r) => (soltar = r))
  await page.route('**/_next/static/**/*.js*', async (ruta) => {
    await llega
    await ruta.continue()
  })
  await page.goto('/teacher/correcciones#cortas', { waitUntil: 'commit', timeout: 90_000 })
  await expect(seccion).toBeAttached({ timeout: 90_000 })
  await page.waitForTimeout(1500)
  const solo = await page.evaluate(() => window.scrollY)
  await page.evaluate(() => window.scrollTo({ top: 260, behavior: 'instant' }))
  const antes = await page.evaluate(() => window.scrollY)
  soltar()
  await esperarHidratacion(page)
  await page.waitForTimeout(3000)
  const despues = await page.evaluate(() => window.scrollY)
  console.log(`[eqc13 d] ya desplazada: el navegador la había dejado en ${solo}; la persona en ${antes}; después ${despues}`)
  expect(antes).toBe(260)
  expect(Math.abs(despues - antes), 'no la mueve').toBeLessThanOrEqual(5)
  expect(await usoDeIa(e)).toBe(0)
})

test('e · «Confirmar» apagado dice por qué, y al completar se confirma', async ({ browser }) => {
  const { e, asignacion } = await conPendientes(browser)
  const page = e.docente
  await ir(page, '/teacher/correcciones')
  const T = ENSAYO.correcciones
  const tarjeta = contenido(page).getByRole('article').filter({ hasText: 'eqc13 Ana' })
  const confirmar = tarjeta.getByRole('button', { name: new RegExp(`^(${T.confirmar}|${T.confirmarYSeguir})$`) })
  const nota = tarjeta.getByRole('textbox', { name: /^Nota \(0 a 10\)/ })
  await expect(confirmar).toBeDisabled({ timeout: 90_000 })
  await expect(confirmar).toHaveAccessibleDescription(T.faltaParaConfirmar.todo)

  await nota.fill('8')
  await expect(confirmar).toBeDisabled()
  await expect(confirmar).toHaveAttribute('aria-describedby', /.+/)
  await expect(confirmar).toHaveAccessibleDescription('Para confirmar, marcá cada criterio.')
  const motivo = tarjeta.getByText('Para confirmar, marcá cada criterio.', { exact: true })
  const [b, m] = [await confirmar.boundingBox(), await motivo.boundingBox()]
  expect(m!.y, 'debajo del botón').toBeGreaterThanOrEqual(b!.y + b!.height - 1)
  await confirmar.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${carpeta()}/confirmar-apagado-390.png` })
  await sinViolacionesGraves(page, 'corregir con el motivo')

  for (const criterio of CRITERIOS) await tarjeta.getByRole('group', { name: criterio, exact: true }).getByRole('radio', { name: 'Logrado', exact: true }).check()
  await expect(confirmar).toBeEnabled()
  await expect(confirmar).not.toHaveAttribute('aria-describedby', /.+/)
  await expect(tarjeta.getByText(/^Para confirmar/)).toHaveCount(0)
  await nota.fill('')
  await expect(confirmar).toHaveAccessibleDescription(T.faltaParaConfirmar.nota)
  await nota.fill('8')
  await confirmar.click()
  await expect
    .poll(async () => ((await sql`SELECT COUNT(*)::int AS n FROM correcciones_ensayo c JOIN quiz_answers a ON a.id = c.quiz_answer_id JOIN quiz_attempts att ON att.id = a.quiz_attempt_id WHERE att.assignment_id = ${asignacion} AND c.confirmada_el IS NOT NULL`) as { n: number }[])[0].n, { timeout: 60_000 })
    .toBe(1)
  expect(await usoDeIa(e)).toBe(0)
})
