import { expect, test, type Page } from '@playwright/test'
import { contenido, entrarConId, MODO_PRACTICO, sqlDeStaging } from './ayudas'
import { HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { DEMO, ESTA_SEMANA, MIS_TAREAS, PRIMEROS_PASOS, REVISA_Y_APROBA, vocabularioDe } from '../lib/textos'

/**
 * L35 · La docente: un paso menos (docs/tandas/tanda-l35-la-docente-un-paso-menos-2026-12-28.md): C492 a C497, lado docente.
 * Docente nueva, modalidad curso, plan gratis, a 390 y 1280 px. Sin IA: todo sembrado por SQL y las rutas de IA cortadas.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l35-la-docente.spec.ts --workers=1
 *
 * Datos ficticios `eqa-l35e2e-`; se borran al principio y al final, y se comprueba que no queda ninguna fila.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PREFIJO = 'eqa-l35e2e-'
const SUFIJO = Date.now().toString(36)
const ANCHOS = [390, 1280] as const
const RUTAS_DE_IA = /\/api\/(generate-quiz|explain-error|quiz\/grade|quiz\/pista|curriculum\/parse-program|teacher\/programs\/extract|teacher\/quizzes\/\d+\/regenerate-question)/
const RUTA_DEL_GRUPO = '/api/teacher/onboarding/grupo'
/** Para mirar a mano; fuera del repo si se da `L35_CAPTURAS`. */
const CAPTURAS = process.env.L35_CAPTURAS

const sqlPromesa = sqlDeStaging()
type Sql = Awaited<typeof sqlPromesa>

async function limpiar(sql: Sql) {
  const ids = `${PREFIJO}%`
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
  const ids = `${PREFIJO}%`
  const [uso] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log`) as { n: number }[]
  const [usoPropio] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log a WHERE to_jsonb(a) ->> 'user_id' LIKE ${ids}`) as { n: number }[]
  console.log(`[L35] ai_usage_log: ${usoDeIaAntes} antes, ${uso.n} después; de estos datos: ${usoPropio.n}`)
  await limpiar(sql)
  const [queda] = (await sql`
    SELECT (SELECT COUNT(*) FROM users WHERE id LIKE ${ids})::int
         + (SELECT COUNT(*) FROM teacher_programs WHERE user_id LIKE ${ids})::int
         + (SELECT COUNT(*) FROM teacher_quizzes WHERE user_id LIKE ${ids})::int
         + (SELECT COUNT(*) FROM classrooms WHERE teacher_id LIKE ${ids})::int
         + (SELECT COUNT(*) FROM quiz_attempts WHERE user_id LIKE ${ids})::int AS n
  `) as { n: number }[]
  expect(usoPropio.n, 'sin IA').toBe(0)
  expect(queda.n, 'no quedan filas de prueba').toBe(0)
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
