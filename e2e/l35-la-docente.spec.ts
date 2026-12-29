import { expect, test, type Page } from '@playwright/test'
import { contenido, entrarConId, MODO_PRACTICO, sqlDeStaging } from './ayudas'
import { HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { DEMO, ESTA_SEMANA, ETIQUETAS_ACCESIBLES, MIS_MATERIAS, MIS_TAREAS, PRIMEROS_PASOS, REVISA_Y_APROBA, vocabularioDe } from '../lib/textos'

/**
 * L35 · La docente: un paso menos (docs/tandas/tanda-l35-la-docente-un-paso-menos-2026-12-28.md): C492 a C497, lado docente.
 * Más abajo, L36 (C500 a C506), con sus propios datos `eqa-l36e2e-`.
 * Docente nueva, modalidad curso, plan gratis, a 390 y 1280 px. Sin IA: todo sembrado por SQL y las rutas de IA cortadas.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l35-la-docente.spec.ts --workers=1
 *
 * Datos ficticios `eqa-l35e2e-`; se borran al principio y al final, y se comprueba que no queda ninguna fila.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PREFIJO = 'eqa-l35e2e-'
/** L36 (C500 a C503): sus datos llevan este otro prefijo. */
const PREFIJO_L36 = 'eqa-l36e2e-'
const PREFIJOS = [PREFIJO, PREFIJO_L36]
const SUFIJO = Date.now().toString(36)
const ANCHOS = [390, 1280] as const
const RUTAS_DE_IA = /\/api\/(generate-quiz|explain-error|quiz\/grade|quiz\/pista|curriculum\/parse-program|teacher\/programs\/extract|teacher\/quizzes\/\d+\/regenerate-question)/
const RUTA_DEL_GRUPO = '/api/teacher/onboarding/grupo'
/** Para mirar a mano; fuera del repo si se da `L35_CAPTURAS`. */
const CAPTURAS = process.env.L35_CAPTURAS

const sqlPromesa = sqlDeStaging()
type Sql = Awaited<typeof sqlPromesa>

async function limpiar(sql: Sql) {
  for (const prefijo of PREFIJOS) await limpiarPrefijo(sql, prefijo)
}

async function limpiarPrefijo(sql: Sql, prefijo: string) {
  const ids = `${prefijo}%`
  await sql`DELETE FROM quiz_attempts WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM teacher_quizzes WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM classrooms WHERE teacher_id LIKE ${ids}`
  await sql`DELETE FROM subjects WHERE teacher_program_id IN (SELECT id FROM teacher_programs WHERE user_id LIKE ${ids})`
  await sql`DELETE FROM teacher_programs WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM users WHERE id LIKE ${ids}`
}

async function docenteNueva(sql: Sql, clave: string) {
  const id = `${PREFIJO}${clave}-${SUFIJO}`
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${id}, ${`${id}@example.com`}, 'Docente Prueba EQA L35', 'DOCENTE', true, 'curso', NOW(), NOW())
  `
  return id
}

const TEMA = 'eqa- Fracciones'

async function materia(sql: Sql, docenteId: string, nombre: string, enfoque: 'teorico' | 'practico' | 'mixto' = 'practico') {
  const unidades = [{ id: 'u1', name: 'Unidad 1: eqa- Números', topics: [{ id: 't1', name: TEMA }] }]
  const perfil = { level: 'Secundario', degree: 'Secundaria', academicYear: '3er Año', complexity: 'media', assessmentStyle: enfoque, methodology: 'eqa- Clases de prueba.' }
  const [fila] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units, nivel, grado)
    VALUES (${docenteId}, ${nombre}, ${JSON.stringify(perfil)}::jsonb, ${JSON.stringify(unidades)}::jsonb, 'Secundario', '3er Año') RETURNING id
  `) as { id: number }[]
  return Number(fila.id)
}

async function grupoConAlumna(sql: Sql, docenteId: string, programaId: number, nombre: string) {
  const codigo = `Q${Math.random().toString(36).slice(2, 7).toUpperCase()}`
  const [grupo] = (await sql`
    INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
    VALUES (${docenteId}, ${programaId}, ${nombre}, ${codigo}, 'open') RETURNING id
  `) as { id: number }[]
  const alumna = `${PREFIJO}alu-${Math.random().toString(36).slice(2, 8)}-${SUFIJO}`
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${alumna}, ${`${alumna}@example.com`}, 'Alumna Prueba EQA L35', 'ALUMNO', true, NOW(), NOW())
  `
  await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status) VALUES (${grupo.id}, ${alumna}, 'Alumna Prueba EQA L35', true, 'active')`
  return { grupoId: Number(grupo.id), alumna }
}

const PREGUNTAS = [0, 1, 2, 3, 4].map((i) => ({
  id: `l35-q${i}`,
  type: 'multiple_choice',
  topic: 't1',
  topicName: TEMA,
  question: `eqa- Consigna ${i + 1}: ¿cuánto es ${i + 1} + ${i + 1}?`,
  options: [String((i + 1) * 2), '99', '98', '97'],
  correctAnswer: 0,
  explanation: 'Se suman.',
}))

async function tarea(sql: Sql, docenteId: string, programaId: number, titulo: string, materiaNombre: string, grupoId: number | null) {
  const [quiz] = (await sql`
    INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
    VALUES (${docenteId}, ${programaId}, ${titulo}, ${materiaNombre}, 'practico', 'saved', ${JSON.stringify([{ id: 't1', name: TEMA }])},
            ${PREGUNTAS.length}, ${JSON.stringify(PREGUNTAS)}, NOW() - INTERVAL '2 days', NOW())
    RETURNING id
  `) as { id: number }[]
  let asignacion: number | null = null
  if (grupoId !== null) {
    const [a] = (await sql`INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id) VALUES (${grupoId}, ${quiz.id}) RETURNING id`) as { id: number }[]
    asignacion = Number(a.id)
  }
  return { id: Number(quiz.id), asignacion }
}

async function preparar(page: Page, docenteId: string, ancho: number) {
  await page.setViewportSize({ width: ancho, height: ancho === 390 ? 844 : 800 })
  await page.route(RUTAS_DE_IA, (ruta) => ruta.abort())
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (boton) => boton.click())
  await page.goto('/')
  await entrarConId(page, docenteId)
}

async function sinDesborde(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'scroll horizontal').toBeLessThanOrEqual(0)
}

const foto = (page: Page, nombre: string) => (CAPTURAS ? page.screenshot({ path: `${CAPTURAS}/l35qa-${nombre}.png`, fullPage: true }) : Promise.resolve(null))

let usoDeIaAntes = 0

test.beforeAll(async () => {
  const sql = await sqlPromesa
  await limpiar(sql)
  const [fila] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log`) as { n: number }[]
  usoDeIaAntes = fila.n
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  const [uso] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log`) as { n: number }[]
  let propios = 0
  for (const prefijo of PREFIJOS) {
    const [fila] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log a WHERE to_jsonb(a) ->> 'user_id' LIKE ${`${prefijo}%`}`) as { n: number }[]
    propios += fila.n
  }
  console.log(`[L35] ai_usage_log: ${usoDeIaAntes} antes, ${uso.n} después; de estos datos: ${propios}`)
  await limpiar(sql)
  let quedan = 0
  for (const prefijo of PREFIJOS) {
    const ids = `${prefijo}%`
    const [queda] = (await sql`
      SELECT (SELECT COUNT(*) FROM users WHERE id LIKE ${ids})::int
           + (SELECT COUNT(*) FROM teacher_programs WHERE user_id LIKE ${ids})::int
           + (SELECT COUNT(*) FROM teacher_quizzes WHERE user_id LIKE ${ids})::int
           + (SELECT COUNT(*) FROM classrooms WHERE teacher_id LIKE ${ids})::int
           + (SELECT COUNT(*) FROM quiz_attempts WHERE user_id LIKE ${ids})::int AS n
    `) as { n: number }[]
    quedan += queda.n
  }
  expect(propios, 'sin IA').toBe(0)
  expect(quedan, 'no quedan filas de prueba').toBe(0)
})

for (const ancho of ANCHOS) {
  test(`C495 · ${ancho} · sin materia: un solo principal, sin accesos, «Ver la demo» secundario y primeros pasos desplegados`, async ({ page }) => {
    const sql = await sqlPromesa
    const docente = await docenteNueva(sql, `sinmat${ancho}`)
    await preparar(page, docente, ancho)
    // Anota si los accesos llegaron a dibujarse antes de saber que no hay materia.
    await page.addInitScript(() => {
      let desde = 0
      new MutationObserver(() => {
        const estan = document.querySelector('#contenido [data-accesos-grandes]') !== null
        if (estan && !desde) desde = performance.now()
        if (!estan && desde && document.querySelector('#contenido [data-sin-materia]')) {
          sessionStorage.setItem('l35-accesos-ms', String(Math.round(performance.now() - desde)))
          desde = 0
        }
      }).observe(document, { childList: true, subtree: true })
    })
    await page.goto('/teacher')
    const hoy = contenido(page)
    await expect(hoy.locator('[data-sin-materia]')).toBeVisible({ timeout: 60_000 })
    const pasos = hoy.getByRole('button', { name: /Tus primeros pasos/ })
    await expect(pasos).toHaveAttribute('aria-expanded', 'true', { timeout: 30_000 })
    await expect(hoy.locator('[data-arranque="lista"]')).toBeVisible()
    await expect(hoy.locator('[data-accesos-grandes]')).toHaveCount(0)

    const demo = hoy.getByRole('button', { name: DEMO.oferta.ver, exact: true })
    await expect(demo).toHaveCount(1)
    await expect(demo).toBeVisible()
    await expect(demo).not.toHaveClass(/(^|\s)bg-accion(\s|$)/)

    const principales = hoy.locator(':is(a, button).bg-accion:visible')
    await expect(principales).toHaveCount(1)
    await expect(principales).toHaveText(PRIMEROS_PASOS.pasos.temario.titulo)
    await expect(principales).toHaveAttribute('href', /seccion=materias/)
    await sinDesborde(page)
    await foto(page, `c495-${ancho}`)
    const destello = await page.evaluate(() => sessionStorage.getItem('l35-accesos-ms'))
    console.log(`[L35] C495 ${ancho}: accesos a la vista antes de «sin materia» = ${destello === null ? 'no' : `${destello} ms`}`)
  })

  test(`C492 · ${ancho} · «Generar la tarea» llega con el enfoque de la materia; si se elige otro, se manda el otro`, async ({ page }) => {
    const sql = await sqlPromesa
    const docente = await docenteNueva(sql, `enf${ancho}`)
    const programa = await materia(sql, docente, `${PREFIJO}Matemática ${ancho}`, 'practico')
    await preparar(page, docente, ancho)
    const pedidos: Record<string, unknown>[] = []
    await page.route('**/api/generate-quiz', async (ruta) => {
      pedidos.push(ruta.request().postDataJSON() as Record<string, unknown>)
      await ruta.abort()
    })
    await page.goto(`/teacher?seccion=tareas&armar=1&materia=${programa}`)
    await page.getByRole('button', { name: /Unidad 1:/ }).first().click({ timeout: 60_000 })
    await page.getByRole('button', { name: /^Generar la tarea/ }).click()
    const dialogo = page.getByRole('dialog')
    const marcado = dialogo.getByRole('radio', { checked: true })
    await expect(marcado).toHaveCount(1)
    await expect(marcado).toHaveAccessibleName(MODO_PRACTICO)
    await foto(page, `c492-${ancho}`)

    // Elegir otro: lo que se manda es lo elegido.
    await dialogo.getByRole('radio').first().click()
    await expect(dialogo.getByRole('radio').first()).toHaveAttribute('aria-checked', 'true')
    await dialogo.getByRole('button', { name: /^Generar \d+ preguntas?/ }).click()
    await expect.poll(() => pedidos.length).toBeGreaterThan(0)
    const cuerpo = JSON.stringify(pedidos[0])
    expect(cuerpo).toMatch(/"(mode|modo)":"teorico"/)
  })

  test(`C496 · ${ancho} · la mandada se edita, la sin mandar sigue igual`, async ({ page }) => {
    const sql = await sqlPromesa
    const docente = await docenteNueva(sql, `mand${ancho}`)
    const nombre = `${PREFIJO}Lengua ${ancho}`
    const programa = await materia(sql, docente, nombre)
    const { grupoId } = await grupoConAlumna(sql, docente, programa, `${PREFIJO}Curso ${ancho}`)
    const mandada = await tarea(sql, docente, programa, `${PREFIJO}Tarea mandada ${ancho}`, nombre, grupoId)
    const sinMandar = await tarea(sql, docente, programa, `${PREFIJO}Tarea sin mandar ${ancho}`, nombre, null)
    await preparar(page, docente, ancho)

    // El SQL nuevo, contra la base: la mandada trae `mandadas`; la otra, no.
    const leida = async (id: number) => {
      const res = await page.request.get(`/api/teacher/quizzes/${id}`)
      expect(res.status()).toBe(200)
      return ((await res.json()) as { quiz: { mandadas?: unknown[] } }).quiz
    }
    expect((await leida(mandada.id)).mandadas).toHaveLength(1)
    expect((await leida(sinMandar.id)).mandadas ?? []).toHaveLength(0)

    await page.goto('/teacher?seccion=tareas')
    const tarjeta = (id: number) => contenido(page).locator(`li[data-tarea-id="${id}"]`)
    await expect(tarjeta(mandada.id)).toBeVisible({ timeout: 60_000 })
    const menu = page.getByRole('menu')

    await tarjeta(mandada.id).getByRole('button', { name: MIS_TAREAS.masAria(`${PREFIJO}Tarea mandada ${ancho}`), exact: true }).click()
    await expect(menu.getByRole('menuitem', { name: MIS_TAREAS.editarPreguntas, exact: true })).toBeVisible()
    await expect(menu.getByRole('menuitem', { name: MIS_TAREAS.revisar, exact: true })).toHaveCount(0)
    await foto(page, `c496-menu-${ancho}`)
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)

    await tarjeta(sinMandar.id).getByRole('button', { name: MIS_TAREAS.masAria(`${PREFIJO}Tarea sin mandar ${ancho}`), exact: true }).click()
    await expect(menu.getByRole('menuitem', { name: MIS_TAREAS.revisar, exact: true })).toBeVisible()
    await expect(menu.getByRole('menuitem', { name: MIS_TAREAS.editarPreguntas, exact: true })).toHaveCount(0)
    await page.keyboard.press('Escape')

    for (const [caso, id] of [['mandada', mandada.id], ['sin mandar', sinMandar.id]] as const) {
      await page.goto(`/teacher/tareas/${id}/revisar`)
      const rotulo = contenido(page).locator('[data-titulo-de-la-pantalla]')
      await expect(rotulo, caso).toBeVisible({ timeout: 90_000 })
      await expect(rotulo, caso).toHaveText(caso === 'mandada' ? REVISA_Y_APROBA.tituloMandada : REVISA_Y_APROBA.titulo)
      await expect(contenido(page).locator('[data-contador-revisadas]'), caso).toHaveCount(caso === 'mandada' ? 0 : 1)
      await sinDesborde(page)
      await foto(page, `c496-revisar-${caso.replace(' ', '-')}-${ancho}`)
    }
  })

  test(`El 405 · ${ancho} · el GET del grupo responde con la sesión de la docente, a mano y desde el diálogo de mandar`, async ({ page }) => {
    const sql = await sqlPromesa
    const docente = await docenteNueva(sql, `get${ancho}`)
    const nombre = `${PREFIJO}Biología ${ancho}`
    const programa = await materia(sql, docente, nombre)
    const t = await tarea(sql, docente, programa, `${PREFIJO}Tarea para mandar ${ancho}`, nombre, null)
    await preparar(page, docente, ancho)

    const delNavegador: number[] = []
    page.on('response', (r) => {
      if (r.request().method() === 'GET' && new URL(r.url()).pathname === RUTA_DEL_GRUPO) delNavegador.push(r.status())
    })
    const conId = await page.request.get(`${RUTA_DEL_GRUPO}?teacherProgramId=${programa}`)
    const sinId = await page.request.get(RUTA_DEL_GRUPO)
    const opciones = await page.request.fetch(RUTA_DEL_GRUPO, { method: 'OPTIONS' })
    console.log(`[L35] GET ${RUTA_DEL_GRUPO}: con materia ${conId.status()}; sin parámetro ${sinId.status()}; OPTIONS allow = ${opciones.headers()['allow']}`)

    // El mismo GET, como lo pide el diálogo de mandar (no se confirma nada).
    await page.goto('/teacher?seccion=tareas')
    await contenido(page).locator(`li[data-tarea-id="${t.id}"] [data-recorrido="asignar"]`).click({ timeout: 60_000 })
    await expect(page.getByRole('dialog')).toBeVisible()
    await expect.poll(() => delNavegador.length, { timeout: 60_000 }).toBeGreaterThan(0)
    console.log(`[L35] GET del diálogo de mandar (${ancho}): ${delNavegador.join(', ')}`)

    expect(conId.status()).toBe(200)
    expect(sinId.status()).toBe(400)
    expect(delNavegador.filter((s) => s !== 200)).toEqual([])
  })

  test(`C493 y C497 · ${ancho} · el contador del curso en palabras y «Esta semana» dice lo que cuenta`, async ({ page }) => {
    const sql = await sqlPromesa
    const docente = await docenteNueva(sql, `cont${ancho}`)
    const nombre = `${PREFIJO}Historia ${ancho}`
    const programa = await materia(sql, docente, nombre)
    await preparar(page, docente, ancho)

    await page.goto('/teacher')
    const contador = contenido(page).locator('p[data-lleno]')
    const patron = (n: string) => new RegExp(`^${n} en tu curso \\(entran hasta \\d+ con el link\\) · plan gratis( · .+)?$`)
    await expect(contador).toHaveText(patron('0 alumnos'), { timeout: 60_000 })

    await grupoConAlumna(sql, docente, programa, `${PREFIJO}Curso ${ancho}`)
    await page.reload()
    await expect(contador).toHaveText(patron('1 alumno'), { timeout: 60_000 })
    console.log(`[L35] C497 ${ancho}: «${await contador.innerText()}»`)

    const semana = contenido(page).locator('[data-esta-semana]')
    const detalle = vocabularioDe('curso')(ESTA_SEMANA.detalle)
    console.log(`[L35] C493: «${detalle}»`)
    expect(detalle).toMatch(/^La última tarea de cada (grupo|curso) /)
    await expect(semana.getByText(detalle, { exact: true })).toBeVisible({ timeout: 60_000 })
    await sinDesborde(page)
    await foto(page, `c497-${ancho}`)
  })

  test(`C494 · ${ancho} · un lunes, las entregas se dicen una sola vez`, async ({ page }) => {
    const lunes = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date()) === 'Mon'
    test.skip(!lunes, 'El resumen del lunes solo se dibuja los lunes (Argentina)')
    const sql = await sqlPromesa
    const docente = await docenteNueva(sql, `lun${ancho}`)
    const nombre = `${PREFIJO}Geografía ${ancho}`
    const programa = await materia(sql, docente, nombre)
    const { grupoId, alumna } = await grupoConAlumna(sql, docente, programa, `${PREFIJO}Curso ${ancho}`)
    const { asignacion } = await tarea(sql, docente, programa, `${PREFIJO}Tarea del lunes ${ancho}`, nombre, grupoId)
    await sql`
      INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
      VALUES (${alumna}, ${nombre}, 'practico', ARRAY[${TEMA}], 5, 5, 0, 10, true, NOW() - INTERVAL '1 hour', ${grupoId}, ${asignacion})
    `
    await preparar(page, docente, ancho)
    await page.goto('/teacher')
    const hoy = contenido(page)
    await expect(hoy.locator('[data-esta-semana]')).toBeVisible({ timeout: 60_000 })
    // Recién con el resumen a la vista y «Para hoy» ya sin su esqueleto se puede contar.
    await expect(hoy.locator('[data-resumen-lunes]')).toContainText(/entreg/, { timeout: 60_000 })
    await expect(hoy.locator('[data-reserva="para-hoy"]')).toHaveCount(0)
    await expect(hoy.locator('[data-urgente="entregaron"]')).toHaveCount(0)
    await foto(page, `c494-${ancho}`)
  })
}

// ---------------------------------------------------------------------------
// L36 · Lo que quedó de L35: C500 a C505 (misma tanda, sección «Tanda L36»).
// ---------------------------------------------------------------------------

const BARRA_MAS_CURSO = 'a[href="/teacher?seccion=alumnos&crear=grupo"]'
const esLunes = () => new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date()) === 'Mon'

async function docenteL36(sql: Sql, clave: string) {
  const id = `${PREFIJO_L36}${clave}-${SUFIJO}`
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${id}, ${`${id}@example.com`}, 'Docente Prueba EQA L36', 'DOCENTE', true, 'curso', NOW(), NOW())
  `
  return id
}

/** Un grupo con `cuantas` alumnas que están desde hace 5 días (antes de que venza la tarea). */
async function grupoL36(sql: Sql, docenteId: string, programaId: number, nombre: string, cuantas: number) {
  const codigo = `Q${Math.random().toString(36).slice(2, 7).toUpperCase()}`
  const [grupo] = (await sql`
    INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
    VALUES (${docenteId}, ${programaId}, ${nombre}, ${codigo}, 'open') RETURNING id
  `) as { id: number }[]
  const alumnas: string[] = []
  for (let i = 0; i < cuantas; i++) {
    const id = `${PREFIJO_L36}alu${i}-${Math.random().toString(36).slice(2, 8)}-${SUFIJO}`
    const quien = `Alumna Prueba EQA L36 ${i + 1}`
    await sql`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at) VALUES (${id}, ${`${id}@example.com`}, ${quien}, 'ALUMNO', true, NOW(), NOW())`
    await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status, joined_at) VALUES (${grupo.id}, ${id}, ${quien}, true, 'active', NOW() - INTERVAL '5 days')`
    alumnas.push(id)
  }
  return { grupoId: Number(grupo.id), alumnas }
}

/** La tarea cerrada ayer, con los intentos de `quienes`: todas erran la primera pregunta y aciertan el resto. */
async function tareaCerrada(sql: Sql, docenteId: string, programaId: number, titulo: string, materiaNombre: string, grupoId: number, quienes: readonly string[]) {
  const t = await tarea(sql, docenteId, programaId, titulo, materiaNombre, grupoId)
  await sql`UPDATE classroom_assignments SET created_at = NOW() - INTERVAL '4 days', due_at = NOW() - INTERVAL '1 day' WHERE id = ${t.asignacion}`
  for (const alumna of quienes) {
    const [intento] = (await sql`
      INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
      VALUES (${alumna}, ${materiaNombre}, 'practico', ARRAY[${TEMA}], 5, 4, 1, 8, true, NOW() - INTERVAL '2 days', ${grupoId}, ${t.asignacion})
      RETURNING id
    `) as { id: number }[]
    for (const [i, p] of PREGUNTAS.entries()) {
      const marcada = i === 0 ? 1 : 0
      await sql`
        INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, is_correct, explanation, topic_name)
        VALUES (${intento.id}, ${i}, ${p.id}, ${p.question}, 'multiple_choice', ${JSON.stringify(p.options)}::jsonb, ${marcada}, 0, ${marcada === 0}, ${p.explanation}, ${TEMA})
      `
    }
  }
  return t
}

/** Una abierta más nueva en el grupo: los lunes es la que nombra el resumen, y la cerrada queda libre para «Para hoy». */
const tareaAbierta = (sql: Sql, docenteId: string, programaId: number, titulo: string, materiaNombre: string, grupoId: number) =>
  tarea(sql, docenteId, programaId, titulo, materiaNombre, grupoId)

async function cerradasDelServidor(page: Page) {
  const res = await page.request.get('/api/teacher/esta-semana')
  expect(res.status()).toBe(200)
  return ((await res.json()) as { cerradas?: { id: number; porLaMitad: number }[] }).cerradas ?? []
}

async function hoyLeido(page: Page) {
  await page.goto('/teacher')
  const hoy = contenido(page)
  await expect(hoy.locator('[data-esta-semana]')).toBeVisible({ timeout: 90_000 })
  await expect(hoy.locator('[data-reserva="para-hoy"]')).toHaveCount(0, { timeout: 60_000 })
  return hoy
}

const medidas = (el: Element, conEnvoltorio: boolean) => {
  const bloque = conEnvoltorio ? (el.parentElement as Element) : el
  const caja = bloque.getBoundingClientRect()
  const sigue = bloque.nextElementSibling
  return { arriba: Math.round(caja.top), alto: Math.round(caja.height), sigueEn: sigue ? Math.round(sigue.getBoundingClientRect().top) : null }
}

for (const ancho of ANCHOS) {
  test(`C500 y C501 · ${ancho} · mientras se leen las materias, esqueleto sin botones; sin materia, «+ Curso» secundario`, async ({ page }) => {
    const sql = await sqlPromesa
    const docente = await docenteL36(sql, `salto${ancho}`)
    await preparar(page, docente, ancho)
    let soltar = () => {}
    const compuerta = new Promise<void>((listo) => (soltar = listo))
    let retenidos = 0
    await page.route(
      (url) => url.pathname === '/api/teacher/programs',
      async (ruta) => {
        if (ruta.request().method() === 'GET') {
          retenidos++
          await compuerta
        }
        await ruta.continue()
      },
    )
    await page.goto('/teacher')
    const hoy = contenido(page)
    const esqueleto = hoy.locator('[data-accesos-leyendo]')
    await expect(esqueleto).toBeVisible({ timeout: 90_000 })
    await expect.poll(() => retenidos).toBeGreaterThan(0)
    // Un respiro para que lo demás se acomode. Corto a propósito: si la lectura se demora demasiado, el panel la da por fallida y pone los accesos.
    await page.waitForTimeout(3_000)
    await expect(esqueleto).toHaveAttribute('aria-busy', 'true')
    await expect(esqueleto.locator('a, button')).toHaveCount(0)
    await expect(hoy.locator('[data-accesos-grandes]')).toHaveCount(0)
    await expect(hoy.locator('a[data-recorrido^="acceso-"], a[data-recorrido="alumno"]')).toHaveCount(0)
    await expect(hoy.locator('[data-sin-materia]')).toHaveCount(0)
    await sinDesborde(page)
    await foto(page, `c500-leyendo-${ancho}`)
    const antes = await esqueleto.evaluate(medidas, true)

    soltar()
    const sinMateriaBloque = hoy.locator('[data-sin-materia]')
    await expect(sinMateriaBloque).toBeVisible({ timeout: 60_000 })
    await expect(sinMateriaBloque.getByRole('link', { name: PRIMEROS_PASOS.pasos.temario.titulo, exact: true })).toBeVisible()
    await expect(sinMateriaBloque.getByRole('button', { name: DEMO.oferta.ver, exact: true })).toBeVisible({ timeout: 30_000 })
    await expect(esqueleto).toHaveCount(0)
    await page.waitForTimeout(1_500)
    const despues = await sinMateriaBloque.evaluate(medidas, false)
    console.log(`[L36] C500 ${ancho}: esqueleto ${JSON.stringify(antes)}; sin materia ${JSON.stringify(despues)}; lo de abajo sube ${antes.alto - despues.alto} px por el cambio de bloque`)
    await foto(page, `c500-sin-materia-${ancho}`)

    // C501: sin materia, el de la barra está y no es el principal.
    const masCurso = page.locator(BARRA_MAS_CURSO).filter({ visible: true })
    await expect(masCurso).toHaveCount(1)
    await expect(masCurso).not.toHaveClass(/(^|\s)bg-accion(\s|$)/)
  })

  test(`C501 · ${ancho} · con materia, «+ Curso» de la barra es principal`, async ({ page }) => {
    const sql = await sqlPromesa
    const docente = await docenteL36(sql, `conmat${ancho}`)
    await materia(sql, docente, `${PREFIJO_L36}Física ${ancho}`)
    await preparar(page, docente, ancho)
    await page.goto('/teacher')
    await expect(contenido(page).locator('[data-accesos-grandes]')).toBeVisible({ timeout: 90_000 })
    const masCurso = page.locator(BARRA_MAS_CURSO).filter({ visible: true })
    await expect(masCurso).toHaveCount(1, { timeout: 30_000 })
    await expect(masCurso).toHaveClass(/(^|\s)bg-accion(\s|$)/)
  })

  test(`C502 · ${ancho} · «Para hoy» dice que cerró y «Armar un repaso» lleva a Armar con la pregunta y el grupo`, async ({ page }) => {
    test.setTimeout(240_000)
    const sql = await sqlPromesa
    const docente = await docenteL36(sql, `cerro${ancho}`)
    const nombre = `${PREFIJO_L36}Química ${ancho}`
    const programa = await materia(sql, docente, nombre)
    // Un segundo grupo de la materia: así el diálogo de mandar no puede elegir solo.
    await grupoL36(sql, docente, programa, `${PREFIJO_L36}Otro curso ${ancho}`, 0)
    const { grupoId, alumnas } = await grupoL36(sql, docente, programa, `${PREFIJO_L36}Curso ${ancho}`, 2)
    const titulo = `${PREFIJO_L36}Tarea cerrada ${ancho}`
    const cerrada = await tareaCerrada(sql, docente, programa, titulo, nombre, grupoId, alumnas)
    await tareaAbierta(sql, docente, programa, `${PREFIJO_L36}Tarea abierta ${ancho}`, nombre, grupoId)
    await preparar(page, docente, ancho)
    let pedidosDeIa = 0
    page.on('request', (r) => {
      if (RUTAS_DE_IA.test(r.url())) pedidosDeIa++
    })

    const hoy = await hoyLeido(page)
    const fila = hoy.locator('[data-urgente="cerro"]')
    await expect(fila).toHaveCount(1)
    await expect(fila.locator('p')).toHaveText(`Cerró «${titulo}»: 1 pregunta la erró la mitad o más.`)
    const boton = fila.getByRole('link', { name: `Armar un repaso de «${titulo}»`, exact: true })
    await expect(boton).toHaveText('Armar un repaso')
    await expect(hoy.locator('[data-urgente="vencida"]')).toHaveCount(0)
    await sinDesborde(page)
    await foto(page, `c502-${ancho}`)

    await boton.click()
    await page.waitForURL(/\/teacher\?.*armar=1/, { timeout: 60_000 })
    const q = new URL(page.url()).searchParams
    expect(q.get('banco')).toBe('1')
    expect(q.get('origen')).toBe('repaso')
    expect(q.getAll('preguntas')).toEqual([`${cerrada.id}:0`])
    expect(q.get('grupo')).toBe(String(grupoId))
    await expect(contenido(page).locator('[data-armar-con-banco] [data-sumar-del-banco]')).toHaveText('Del banco: 1 pregunta', { timeout: 90_000 })
    await foto(page, `c502-armar-${ancho}`)

    // El grupo elegido solo se ve al mandar: la tarea se arma con la del Banco, sin IA, y el envío no se confirma.
    await page.getByRole('button', { name: /^Armar la tarea/ }).click()
    await expect(page.getByRole('dialog').getByText('Son las preguntas que ya cargamos: no se usa IA.')).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: 'Revisar la pregunta' }).click()
    await expect(page.getByRole('heading', { name: /^Revisá y aprobá \(1\)/ })).toBeVisible({ timeout: 120_000 })
    await page.getByRole('button', { name: 'Listo: guardar' }).click()
    const mandar = page.getByRole('button', { name: 'Mandar la tarea', exact: true })
    const igual = page.getByRole('button', { name: /^(Aprobar|Guardar).*igual|^Aprobar (la|las) / })
    await expect(mandar.or(igual).first()).toBeVisible({ timeout: 60_000 })
    if (await igual.first().isVisible()) await igual.first().click()
    await mandar.click()
    const dialogo = page.getByRole('dialog')
    const elegido = dialogo.locator('button[aria-pressed="true"]').filter({ hasText: `${PREFIJO_L36}Curso ${ancho}` })
    await expect(elegido).toHaveCount(1, { timeout: 60_000 })
    await expect(dialogo.locator('button[aria-pressed="true"]').filter({ hasText: `${PREFIJO_L36}Otro curso ${ancho}` })).toHaveCount(0)
    await foto(page, `c502-mandar-${ancho}`)
    expect(pedidosDeIa, 'nada se generó').toBe(0)
    const [mandadas] = (await sql`SELECT COUNT(*)::int AS n FROM classroom_assignments a JOIN classrooms c ON c.id = a.classroom_id WHERE c.teacher_id = ${docente}`) as { n: number }[]
    expect(mandadas.n, 'no se mandó nada nuevo').toBe(2)
  })

  test(`C503 · ${ancho} · la que sale como vencida no tiene además su fila «Cerró»`, async ({ page }) => {
    const sql = await sqlPromesa
    const docente = await docenteL36(sql, `venc${ancho}`)
    const nombre = `${PREFIJO_L36}Música ${ancho}`
    const programa = await materia(sql, docente, nombre)
    const { grupoId, alumnas } = await grupoL36(sql, docente, programa, `${PREFIJO_L36}Curso ${ancho}`, 3)
    const titulo = `${PREFIJO_L36}Tarea vencida ${ancho}`
    const cerrada = await tareaCerrada(sql, docente, programa, titulo, nombre, grupoId, alumnas.slice(0, 2))
    await tareaAbierta(sql, docente, programa, `${PREFIJO_L36}Tarea abierta ${ancho}`, nombre, grupoId)
    await preparar(page, docente, ancho)
    // El servidor la manda como cerrada con erradas: quien la calla es el inicio.
    expect((await cerradasDelServidor(page)).map((c) => c.id)).toEqual([cerrada.asignacion])

    const hoy = await hoyLeido(page)
    const vencida = hoy.locator('[data-urgente="vencida"]')
    await expect(vencida).toHaveCount(1)
    await expect(vencida).toContainText(titulo)
    await expect(hoy.locator('[data-urgente="cerro"]')).toHaveCount(0)
    await foto(page, `c503-vencida-${ancho}`)
  })

  test(`C503 · ${ancho} · el mismo título en dos grupos: cada fila dice dónde`, async ({ page }) => {
    const sql = await sqlPromesa
    const docente = await docenteL36(sql, `dos${ancho}`)
    const nombre = `${PREFIJO_L36}Plástica ${ancho}`
    const programa = await materia(sql, docente, nombre)
    const titulo = `${PREFIJO_L36}Tarea repetida ${ancho}`
    const grupos = [`${PREFIJO_L36}A ${ancho}`, `${PREFIJO_L36}B ${ancho}`]
    for (const g of grupos) {
      const { grupoId, alumnas } = await grupoL36(sql, docente, programa, g, 2)
      await tareaCerrada(sql, docente, programa, titulo, nombre, grupoId, alumnas)
      await tareaAbierta(sql, docente, programa, `${PREFIJO_L36}Abierta de ${g}`, nombre, grupoId)
    }
    await preparar(page, docente, ancho)

    const hoy = await hoyLeido(page)
    const filas = hoy.locator('[data-urgente="cerro"]')
    await expect(filas).toHaveCount(2)
    for (const g of grupos) {
      await expect(filas.getByText(`Cerró «${titulo}» en el curso ${g}: 1 pregunta la erró la mitad o más.`, { exact: true })).toBeVisible()
      await expect(filas.getByRole('link', { name: `Armar un repaso de «${titulo}» en el curso ${g}`, exact: true })).toBeVisible()
    }
    await sinDesborde(page)
    await foto(page, `c503-dos-${ancho}`)
  })

  test(`C502 · ${ancho} · un lunes, la que ya cuenta el resumen no se repite como «Cerró»`, async ({ page }) => {
    test.skip(!esLunes(), 'El resumen del lunes solo se dibuja los lunes (Argentina)')
    const sql = await sqlPromesa
    const docente = await docenteL36(sql, `lunes${ancho}`)
    const nombre = `${PREFIJO_L36}Inglés ${ancho}`
    const programa = await materia(sql, docente, nombre)
    const { grupoId, alumnas } = await grupoL36(sql, docente, programa, `${PREFIJO_L36}Curso ${ancho}`, 2)
    const cerrada = await tareaCerrada(sql, docente, programa, `${PREFIJO_L36}Única ${ancho}`, nombre, grupoId, alumnas)
    await preparar(page, docente, ancho)
    expect((await cerradasDelServidor(page)).map((c) => c.id)).toEqual([cerrada.asignacion])

    const hoy = await hoyLeido(page)
    await expect(hoy.locator('[data-resumen-lunes]')).toContainText(/entreg/, { timeout: 60_000 })
    await expect(hoy.locator('[data-urgente="cerro"]')).toHaveCount(0)
    await foto(page, `c502-lunes-${ancho}`)
  })
}

for (const ancho of ANCHOS) {
  test(`C504 · ${ancho} · un filtro de «Mis materias» que no deja ninguna no convierte «Hoy» en «sin materia»`, async ({ page }) => {
    const sql = await sqlPromesa
    const docente = await docenteL36(sql, `filtro${ancho}`)
    await materia(sql, docente, `${PREFIJO_L36}Geometría ${ancho}`)
    await preparar(page, docente, ancho)
    await page.goto('/teacher')
    const hoy = contenido(page)
    await expect(hoy.locator('[data-accesos-grandes]')).toBeVisible({ timeout: 90_000 })
    const enLaBarra = (nombre: string) => page.getByRole('link', { name: nombre, exact: true }).filter({ visible: true }).first()
    const filtro = page.getByRole('textbox', { name: ETIQUETAS_ACCESIBLES.filtrosDeMaterias.nombre })

    // Sin recargar: el filtro queda puesto en el panel al volver.
    await enLaBarra('Materias').click()
    await page.getByRole('button', { name: MIS_MATERIAS.filtros, exact: true }).click({ timeout: 60_000 })
    const filtrada = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/teacher/programs' && new URL(r.url()).searchParams.get('name') === 'zzz-ninguna')
    await filtro.fill('zzz-ninguna')
    expect(((await (await filtrada).json()) as { programs: unknown[] }).programs).toHaveLength(0)
    await expect(hoy.getByText(`${PREFIJO_L36}Geometría ${ancho}`)).toHaveCount(0)

    // Con el teclado: a 390 el indicador de `next dev` queda encima de «Hoy» en la barra de abajo.
    await enLaBarra('Hoy').press('Enter')
    await expect(hoy.locator('[data-accesos-grandes]')).toBeVisible({ timeout: 60_000 })
    await page.waitForTimeout(2_000)
    await expect(hoy.locator('[data-accesos-grandes]')).toBeVisible()
    await expect(hoy.locator('[data-sin-materia]')).toHaveCount(0)
    await expect(hoy.locator('[data-accesos-leyendo]')).toHaveCount(0)
    await expect(page.locator(BARRA_MAS_CURSO).filter({ visible: true })).toHaveClass(/(^|\s)bg-accion(\s|$)/)
    await foto(page, `c504-${ancho}`)

    // El filtro seguía puesto: el caso no pasó porque el panel se hubiera vuelto a montar.
    await enLaBarra('Materias').click()
    const botonDeFiltros = page.getByRole('button', { name: MIS_MATERIAS.filtros, exact: true })
    await expect(botonDeFiltros).toBeVisible({ timeout: 60_000 })
    if ((await botonDeFiltros.getAttribute('aria-expanded')) !== 'true') await botonDeFiltros.click()
    await expect(filtro).toHaveValue('zzz-ninguna')
  })

  test(`C505 · ${ancho} · la que sale en «Cerró» no se vuelve a nombrar en «entregaron»`, async ({ page }) => {
    const sql = await sqlPromesa
    const docente = await docenteL36(sql, `entr${ancho}`)
    const nombre = `${PREFIJO_L36}Ciencias ${ancho}`
    const programa = await materia(sql, docente, nombre)
    const { grupoId, alumnas } = await grupoL36(sql, docente, programa, `${PREFIJO_L36}Curso ${ancho}`, 2)
    // Títulos sin prefijo común: la frase de «entregaron» recorta lo que las tareas comparten al principio.
    const [cerro, otra, ultima] = ['Alfa', 'Beta', 'Gama'].map((n) => `${n} ${PREFIJO_L36}${ancho}`)
    const cerrada = await tareaCerrada(sql, docente, programa, cerro, nombre, grupoId, alumnas)
    // Otra con una entrega, que no es la última del grupo (los lunes el resumen nombra la última).
    const conEntrega = await tarea(sql, docente, programa, otra, nombre, grupoId)
    await sql`UPDATE classroom_assignments SET created_at = NOW() - INTERVAL '2 days' WHERE id = ${conEntrega.asignacion}`
    await sql`
      INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
      VALUES (${alumnas[0]}, ${nombre}, 'practico', ARRAY[${TEMA}], 5, 5, 0, 10, true, NOW() - INTERVAL '1 hour', ${grupoId}, ${conEntrega.asignacion})
    `
    await tareaAbierta(sql, docente, programa, ultima, nombre, grupoId)
    await preparar(page, docente, ancho)

    const res = await page.request.get('/api/teacher/esta-semana')
    const semana = (await res.json()) as { entregasPorTarea?: { id: number }[] }
    expect(semana.entregasPorTarea?.map((t) => t.id), 'el dato de entregas trae la cerrada').toContain(cerrada.asignacion)

    const hoy = await hoyLeido(page)
    await expect(hoy.locator('[data-urgente="cerro"] p')).toHaveText(`Cerró «${cerro}»: 1 pregunta la erró la mitad o más.`)
    const entregaron = hoy.locator('[data-urgente="entregaron"] p')
    await expect(entregaron).toContainText(otra)
    await expect(entregaron).not.toContainText(cerro)
    console.log(`[L36] C505 ${ancho}: «${await entregaron.innerText()}»`)
    await foto(page, `c505-${ancho}`)
  })
}

// ---------------------------------------------------------------------------
// C500 · La docente con un curso del instituto y sin materias propias: sin esqueleto eterno. Exige las llaves de instituciones y cursos.
// ---------------------------------------------------------------------------
for (const ancho of ANCHOS) {
  test(`C500 · ${ancho} · docente con un curso del instituto y sin materias: los accesos están, sin esqueleto`, async ({ page }) => {
    const sql = await sqlPromesa
    const docente = await docenteL36(sql, `inst${ancho}`)
    const slug = `${PREFIJO_L36}inst${ancho}-${SUFIJO}`
    const [instituto] = (await sql`INSERT INTO instituciones (nombre, slug, creada_por) VALUES (${`Instituto Prueba ${slug}`}, ${slug}, ${docente}) RETURNING id`) as { id: number }[]
    try {
      await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${instituto.id}, ${docente}, 'docente')`
      const [programa] = (await sql`
        INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el, institucion_id)
        VALUES (${`l36i${ancho}${SUFIJO}`.slice(0, 15)}, 'Programa Ficticio EQA L36', 'Carrera Ficticia', 1, 'Superior',
                ${JSON.stringify([{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: TEMA }] }])}::jsonb, 'publicado', ${docente}, NOW(), ${instituto.id}) RETURNING id
      `) as { id: number }[]
      await sql`INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre, token_hash, vence_el)
                VALUES (${instituto.id}, ${docente}, ${programa.id}, 'Curso Ficticio EQA L36', ${`${slug}-hash`.padEnd(64, '0').slice(0, 64)}, NOW() + INTERVAL '60 days')`
      await preparar(page, docente, ancho)
      await page.goto('/teacher')
      const hoy = contenido(page)
      await expect(hoy.locator('[data-accesos-grandes]')).toBeVisible({ timeout: 90_000 })
      await expect(hoy.locator('[data-acceso-cursos-del-instituto]').first()).toBeVisible()
      await page.waitForTimeout(3_000)
      await expect(hoy.locator('[data-accesos-grandes]')).toBeVisible()
      await expect(hoy.locator('[data-accesos-leyendo]')).toHaveCount(0)
      await expect(hoy.locator('[data-acceso-pendiente]')).toHaveCount(0)
      await expect(hoy.locator('[data-sin-materia]')).toHaveCount(0)
      const accesos = await hoy.locator('[data-accesos-grandes] :is(a, button)').count()
      expect(accesos, 'hay accesos para tocar').toBeGreaterThan(0)
      await sinDesborde(page)
      await foto(page, `c500-instituto-${ancho}`)
    } finally {
      await sql`DELETE FROM cursos_institucion WHERE institucion_id = ${instituto.id}`
      await sql`DELETE FROM miembros_institucion WHERE institucion_id = ${instituto.id}`
      await sql`DELETE FROM programas_compartidos WHERE institucion_id = ${instituto.id}`
      await sql`DELETE FROM instituciones WHERE id = ${instituto.id}`
    }
  })
}
