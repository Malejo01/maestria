import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, entrarDocente, simularGeneracionConStream } from './ar1-ayudas'
import { atajosDeFecha, fechaDeAtajo } from '../lib/fechas-de-tarea'

/**
 * CE2 + CE4 · Del alumno flojo a la tarea mandada, sin IA.
 *
 * Una docente particular con tres alumnos. Bruno anda flojo en «Ecuaciones de primer grado» (1 de 6) y «empieza flojo» en
 * «Proporcionalidad directa» (0 de 2); Carla también anda floja en «Ecuaciones» (1 de 5); Ana no hizo nada. Desde la FICHA de Bruno:
 *
 *   «Armarle una tarea nueva» → el armado llega con los dos temas tildados y el cartel «Para Bruno · para repasar …»
 *   → «Generar cuestionario» → enfoque → cantidad → «Generar N preguntas» → «Listo: guardar» → «Mandar la tarea»
 *   → el diálogo llega con «Elegir alumnos» y Bruno marcado → «Mandar la tarea a 1 alumno» → mandada.
 *
 * Cuenta los clics (≤ 8) y mira que la tarea haya ido SOLO a Bruno (el cuerpo del POST). La generación va simulada con
 * `page.route` sobre `/api/generate-quiz`: no hay ninguna llamada a un modelo. Segundo test: a 390 × 844, «Hasta» se ve
 * y el pie fijo no tapa ningún campo; los atajos de fecha llenan la fecha. Tercero: lo que la URL pide y no es de la
 * docente (un alumno ajeno) se descarta en silencio.
 *
 * Datos `stg-ce2-…@staging.invalid`, sembrados y borrados con `sqlDeStaging()`.
 *
 *   npx playwright test e2e/ce2-del-flojo-a-la-tarea.spec.ts --project=escritorio
 */
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-ce2-docente-${SUFIJO}`
const MATERIA = `E2E CE2 Matemática ${SUFIJO}`
const TEMA_FLOJO = 'Ecuaciones de primer grado'
const TEMA_EMPIEZA = 'Proporcionalidad directa'
const TEMA_OTRO = 'Geometría del plano'
const NOMBRES = { bruno: `Bruno Prueba CE2 ${SUFIJO}`, carla: `Carla Prueba CE2 ${SUFIJO}`, ana: `Ana Prueba CE2 ${SUFIJO}` }
const CLICS_MAXIMOS = 8
const VIEWPORT_CELULAR = { width: 390, height: 844 }

test.describe.configure({ mode: 'serial' })

let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let programaId = 0
let grupoId = 0
let codigo = ''
const ids: Record<'bruno' | 'carla' | 'ana', string> = { bruno: '', carla: '', ana: '' }
const contextosDeAlumnos: BrowserContext[] = []
const invitados: string[] = []

async function sembrarIntento(alumno: string, tema: string, correctas: number, total: number) {
  const [intento] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id)
    VALUES (${alumno}, ${MATERIA}, 'practico', ARRAY[${tema}], ${total}, ${correctas}, ${total - correctas}, ${Math.round((correctas / total) * 10)}, false, NOW() - INTERVAL '2 days', ${grupoId})
    RETURNING id
  `) as { id: number }[]
  for (let i = 0; i < total; i++) {
    const bien = i < correctas
    await sql`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, is_correct, explanation, topic_name, created_at)
      VALUES (${intento.id}, ${i}, ${`ce2-${SUFIJO}-${i}`}, ${`Pregunta ${i + 1} de ${tema}`}, 'multiple_choice', ${JSON.stringify(['1', '2', '3', '4'])}, ${bien ? 0 : 1}, 0, ${bien}, 'Porque sí.', ${tema}, NOW() - INTERVAL '2 days')
    `
  }
}

test.beforeAll(async ({ browser }: { browser: Browser }) => {
  sql = await sqlDeStaging()
  await crearDocente(sql, { id: DOCENTE_ID, nombre: 'Docente Prueba CE2', modalidad: 'particular', planPago: true, nivelPlan: 3 })
  // La materia y el grupo por la API, con la sesión de la docente.
  const contexto = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await contexto.newPage()
  await entrarDocente(page, DOCENTE_ID)
  const temas1 = [
    { id: 't1', name: TEMA_FLOJO },
    { id: 't2', name: TEMA_EMPIEZA },
  ]
  const temas2 = [{ id: 't3', name: TEMA_OTRO }]
  const materia = await page.request.post('/api/teacher/programs', {
    data: {
      subjectName: MATERIA,
      units: [
        { id: 'u1', name: 'Unidad 1: Álgebra', topics: temas1 },
        { id: 'u2', name: 'Unidad 2: Geometría', topics: temas2 },
      ],
      pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '2do Año', complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Práctica guiada.' },
      nivel: 'Secundario',
      grado: '2do Año',
      createdFrom: 'manual',
    },
  })
  expect(materia.ok(), await materia.text()).toBe(true)
  programaId = ((await materia.json()) as { program: { id: number } }).program.id
  const aula = await page.request.post('/api/teacher/classrooms', { data: { teacherProgramId: programaId, name: `E2E CE2 Grupo ${SUFIJO}` } })
  expect(aula.ok(), await aula.text()).toBe(true)
  const clase = ((await aula.json()) as { classroom: { id: number; join_code: string } }).classroom
  grupoId = clase.id
  codigo = clase.join_code
  for (const clave of ['bruno', 'carla', 'ana'] as const) {
    const contextoAlumno = await browser.newContext({ viewport: VIEWPORT_CELULAR })
    contextosDeAlumnos.push(contextoAlumno)
    const unido = await contextoAlumno.request.post('/api/classrooms/join', { data: { code: codigo, displayName: NOMBRES[clave] } })
    expect(unido.ok(), await unido.text()).toBe(true)
    ids[clave] = ((await (await contextoAlumno.request.get('/api/student/viewer')).json()) as { id: string }).id
    invitados.push(ids[clave])
  }
  await sembrarIntento(ids.bruno, TEMA_FLOJO, 1, 6)
  await sembrarIntento(ids.bruno, TEMA_EMPIEZA, 0, 2)
  await sembrarIntento(ids.carla, TEMA_FLOJO, 1, 5)
  await contexto.close()
})

test.afterAll(async () => {
  for (const c of contextosDeAlumnos) await c.close().catch(() => {})
  if (!sql) return
  for (const id of invitados) {
    await sql`DELETE FROM quiz_answers WHERE quiz_attempt_id IN (SELECT id FROM quiz_attempts WHERE user_id = ${id})`.catch(() => {})
    await sql`DELETE FROM quiz_attempts WHERE user_id = ${id}`.catch(() => {})
  }
  // `borrarTodo` borra las materias de la docente y, por ON DELETE CASCADE, sus grupos, tareas (`teacher_quizzes`) y asignaciones; después a la docente.
  await borrarTodo(sql, DOCENTE_ID, invitados)
})

/** Cuenta cada toque de la persona. */
function contador() {
  let n = 0
  return {
    get clics() {
      return n
    },
    async clic(objetivo: Locator) {
      n++
      await objetivo.click()
    },
  }
}

/** Desde la ficha de Bruno hasta el diálogo «Mandar la tarea» abierto. Devuelve los clics usados hasta ahí. */
async function deLaFichaAlDialogo(page: Page, cuenta: ReturnType<typeof contador>) {
  await simularGeneracionConStream(page)
  await page.goto(`/teacher/alumnos/${encodeURIComponent(ids.bruno)}`)
  await expect(page.getByRole('heading', { level: 1, name: NOMBRES.bruno })).toBeVisible({ timeout: 60_000 })
  // «Empieza flojo» a la vista en la lista de temas (no plegado en «sin datos»).
  await expect(page.getByText(/^Empieza flojo · 0 de 2 bien$/)).toBeVisible()

  await cuenta.clic(page.locator('[data-acciones-de-la-ficha]').getByRole('link', { name: 'Armarle una tarea nueva' }).first())
  await page.waitForURL(/armar=1/)
  const url = new URL(page.url())
  expect(url.searchParams.get('alumno')).toBe(ids.bruno)
  expect(url.searchParams.getAll('temas').sort()).toEqual([TEMA_EMPIEZA, TEMA_FLOJO].sort())

  // Llega con los dos temas tildados y el cartel, sin tocar nada más.
  const cartel = page.locator('[data-tarea-para-alumno]')
  await expect(cartel).toBeVisible({ timeout: 60_000 })
  await expect(cartel).toContainText(/^Para Bruno Prueba CE2 .* · para repasar /)
  await expect(cartel).toContainText('Ecuaciones de primer grado')
  await expect(cartel).toContainText('Proporcionalidad directa')
  await expect(page.getByText('2 temas elegidos').first()).toBeVisible()

  await cuenta.clic(page.getByRole('button', { name: /^Generar cuestionario/ }))
  await cuenta.clic(page.getByRole('radio', { name: /^(Ejercicios|Examen práctico|Práctico:)/ }).first())
  await page.getByRole('spinbutton', { name: 'Cantidad de preguntas' }).fill('5')
  await cuenta.clic(page.getByRole('button', { name: /^Generar \d+ preguntas?/ }))
  await expect(page.getByRole('heading', { name: /^Revisá tu cuestionario/ })).toBeVisible({ timeout: 60_000 })
  const guardar = page.getByRole('button', { name: 'Listo: guardar' })
  await expect(guardar).toBeEnabled({ timeout: 60_000 })
  await cuenta.clic(guardar)
  await cuenta.clic(page.getByRole('button', { name: 'Mandar la tarea', exact: true }))
  const dialogo = page.getByRole('dialog', { name: 'Mandar la tarea' })
  await expect(dialogo).toBeVisible({ timeout: 30_000 })
  return dialogo
}

test('CE2 · de la ficha de Bruno a la tarea mandada, solo a él, en ≤ 8 clics', async ({ browser }) => {
  test.setTimeout(240_000)
  const contexto = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await contexto.newPage()
  try {
    await entrarDocente(page, DOCENTE_ID)
    const cuenta = contador()
    const dialogo = await deLaFichaAlDialogo(page, cuenta)

    // «Elegir alumnos» con Bruno marcado, sin tocar nada.
    await expect(dialogo.getByRole('radio', { name: 'Elegir alumnos' })).toBeChecked({ timeout: 30_000 })
    await expect(dialogo.getByRole('checkbox', { name: `Mandarle la tarea a ${NOMBRES.bruno}` })).toBeChecked()
    await expect(dialogo.getByRole('checkbox', { name: `Mandarle la tarea a ${NOMBRES.carla}` })).not.toBeChecked()
    // CE4 · junto a cada alumno: su tema flojo y su última actividad.
    // Bruno y Carla andan flojos en Ecuaciones: los dos lo muestran.
    await expect(dialogo.locator('[data-tema-flojo]')).toHaveCount(2)
    await expect(dialogo.locator('[data-tema-flojo]').first()).toContainText('Flojo en Ecuaciones')
    // Ana no hizo nada; Bruno y Carla tienen intentos.
    await expect(dialogo.locator('[data-ultima-actividad]').filter({ hasText: /^Última actividad: / })).toHaveCount(2)
    await expect(dialogo.locator('[data-ultima-actividad]').filter({ hasText: 'Todavía no hizo nada' })).toHaveCount(1)

    const pedido = page.waitForRequest((r) => /\/api\/teacher\/classrooms\/\d+\/assignments$/.test(r.url()) && r.method() === 'POST')
    await cuenta.clic(dialogo.getByRole('button', { name: 'Mandar la tarea a 1 alumno' }))
    const cuerpo = (await pedido).postDataJSON() as { destinatarios?: { userId?: string }[] }
    expect(cuerpo.destinatarios).toEqual([{ userId: ids.bruno }])
    await expect(page.getByRole('heading', { name: /^La tarea ya está en la cuenta de / })).toBeVisible({ timeout: 60_000 })
    // La URL deja de pedir al alumno y los temas: la próxima tarea que se arme no sale marcada ni con el cartel.
    await expect.poll(() => new URL(page.url()).searchParams.has('alumno')).toBe(false)
    await expect(page.locator('[data-tarea-para-alumno]')).toHaveCount(0)

    expect(cuenta.clics, `clics de la ficha a «mandada»: ${cuenta.clics}`).toBeLessThanOrEqual(CLICS_MAXIMOS)
    test.info().annotations.push({ type: 'clics', description: String(cuenta.clics) })
  } finally {
    await contexto.close()
  }
})

test('CE4 · a 390 × 844: atajos de fecha, «Hasta» a la vista y el pie fijo no tapa ningún campo; «los que andan flojos»', async ({ browser }) => {
  test.setTimeout(240_000)
  const contexto = await browser.newContext({ viewport: VIEWPORT_CELULAR })
  const page = await contexto.newPage()
  try {
    await entrarDocente(page, DOCENTE_ID)
    const dialogo = await deLaFichaAlDialogo(page, contador())
    await expect(dialogo.getByRole('radio', { name: 'Elegir alumnos' })).toBeChecked({ timeout: 30_000 })

    // El enlace marca a los que andan flojos en los temas de la tarea (Bruno y Carla en «Ecuaciones»; Ana no).
    await dialogo.getByRole('button', { name: 'Elegir a los que andan flojos en estos temas' }).click()
    await expect(dialogo.getByRole('checkbox', { name: `Mandarle la tarea a ${NOMBRES.bruno}` })).toBeChecked()
    await expect(dialogo.getByRole('checkbox', { name: `Mandarle la tarea a ${NOMBRES.ana}` })).not.toBeChecked()

    await dialogo.getByRole('button', { name: 'Poner fechas o límite de intentos' }).click()
    const hasta = dialogo.getByLabel('Hasta', { exact: true })
    const desde = dialogo.getByLabel('Desde', { exact: true })
    const intentos = dialogo.getByLabel('Cuántas veces la pueden hacer', { exact: true })
    const pie = dialogo.locator('[data-pie-de-mandar]')
    await expect(hasta).toBeVisible()

    // «Hasta» está dentro del viewport sin que la persona desplace, y por encima del pie fijo.
    await page.waitForTimeout(400)
    const cajaHasta = (await hasta.boundingBox())!
    const cajaPie = (await pie.boundingBox())!
    expect(cajaHasta.y, '«Hasta» arranca dentro de la pantalla').toBeGreaterThanOrEqual(0)
    expect(cajaHasta.y + cajaHasta.height, '«Hasta» termina dentro de la pantalla').toBeLessThanOrEqual(VIEWPORT_CELULAR.height)
    expect(cajaHasta.y + cajaHasta.height, '«Hasta» no queda debajo del pie').toBeLessThanOrEqual(cajaPie.y + 1)

    // Ningún campo queda tapado por el pie cuando se lo lleva a la vista.
    for (const campo of [hasta, desde, intentos]) {
      await campo.scrollIntoViewIfNeeded()
      await page.waitForTimeout(150)
      const c = (await campo.boundingBox())!
      const p = (await pie.boundingBox())!
      const tapado = c.y < p.y + p.height && c.y + c.height > p.y
      expect(tapado, 'un campo quedó debajo del pie fijo').toBe(false)
    }

    const atajosAntes = await dialogo.locator('[data-atajos-de-fecha]').evaluate((grupo, id) => Boolean(grupo.compareDocumentPosition(document.getElementById(id)!) & Node.DOCUMENT_POSITION_FOLLOWING), (await hasta.getAttribute('id')) ?? '')
    expect(atajosAntes, 'los atajos van antes del campo «Hasta» en el DOM').toBe(true)

    // Los cuatro atajos llenan la fecha límite de hoy (día argentino) a las 23:59.
    const nombres: Record<string, string> = { hoy: 'Hoy', en3dias: 'En 3 días', viernes: 'El viernes', enUnaSemana: 'En una semana' }
    for (const atajo of atajosDeFecha(new Date())) {
      // CE7b · Cada atajo dice su fecha («El viernes 25/12») y va antes del campo en el DOM.
      await dialogo.getByRole('button', { name: `${nombres[atajo.clave]} ${fechaDeAtajo(atajo.valor)}`, exact: true }).click()
      await expect(hasta).toHaveValue(atajo.valor)
    }
  } finally {
    await contexto.close()
  }
})

test('CE2 · lo que la URL pide y no es de la docente se descarta en silencio', async ({ browser }) => {
  test.setTimeout(120_000)
  const contexto = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await contexto.newPage()
  try {
    await entrarDocente(page, DOCENTE_ID)
    const errores: string[] = []
    page.on('pageerror', (e) => errores.push(String(e)))
    // Un alumno que no existe (o es de otra docente) y un tema que no es de la materia.
    await page.goto(`/teacher?seccion=tareas&armar=1&materia=${programaId}&alumno=stg-ajeno-${SUFIJO}&temas=${encodeURIComponent('Tema inexistente')}&temas=${encodeURIComponent(TEMA_FLOJO)}`)
    await expect(page.getByText('1 tema elegido').first()).toBeVisible({ timeout: 60_000 })
    await expect(page.locator('[data-tarea-para-alumno]')).toHaveCount(0)
    expect(errores).toEqual([])
  } finally {
    await contexto.close()
  }
})
