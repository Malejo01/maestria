import { createHash, randomBytes } from 'node:crypto'
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { BASE } from './base'
import { cuerpoDeBloqueo } from '../lib/planes'
import { COMPARTIR_TAREA, CURSOS_INSTITUTO, MIS_MATERIAS, PLAN } from '../lib/textos'

/**
 * L48 (la materia y el cierre de un curso del instituto) y L49 (mandar una tarea), a 390 y 1280. Sin IA: todo sembrado por
 * SQL y el 402 simulado. Datos ficticios `eqa-l48-`, un juego por ancho, borrados al final. Exige las llaves institucionales y
 * el piloto vigente (MAESTRIA_PILOTO_GRATIS_HASTA sin poner o futura).
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l48-l49.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PREFIJO = 'eqa-l48-'
const SUFIJO = Date.now().toString(36)
const ANCHOS = [390, 1280] as const
const IA = /\/api\/(generate-quiz|explain-error|curriculum\/parse-program|quiz\/grade|quiz\/pista|teacher\/programs\/extract)/
/** Más de 90 caracteres: en una materia personal ofrece «Separar en temas». */
const TEMA_LARGO = 'Límites y continuidad de funciones reales, con sus propiedades, los casos indeterminados y la regla de los tres pasos'
const UNIDADES = [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: TEMA_LARGO }] }]
const PREGUNTA = [{ id: 'p1', type: 'multiple_choice', topic: 't1', topicName: 'Tema uno', question: '¿Cuánto es 1 + 1?', options: ['2', '3', '4', '5'], correctAnswer: 0, explanation: '1 + 1 = 2.' }]

const sqlPromesa = sqlDeStaging()
type Sql = Awaited<typeof sqlPromesa>

async function limpiar(sql: Sql) {
  const ids = `${PREFIJO}%`
  const inst = ((await sql`SELECT id FROM instituciones WHERE slug LIKE ${ids}`) as { id: number }[]).map((x) => Number(x.id))
  await sql`DELETE FROM classrooms WHERE teacher_id LIKE ${ids}`
  await sql`DELETE FROM teacher_quizzes WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM teacher_programs WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM cursos_institucion WHERE institucion_id = ANY(${inst}::int[])`
  await sql`DELETE FROM miembros_institucion WHERE institucion_id = ANY(${inst}::int[])`
  await sql`DELETE FROM programas_compartidos WHERE creado_por LIKE ${ids}`
  await sql`DELETE FROM instituciones WHERE slug LIKE ${ids}`
  await sql`DELETE FROM users WHERE id LIKE ${ids}`
}

async function persona(sql: Sql, id: string, nombre: string, rol: 'DOCENTE' | 'ALUMNO') {
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${id}, ${`stg-${id}@staging.invalid`}, ${nombre}, ${rol}, true, ${rol === 'DOCENTE' ? 'curso' : null}, NOW(), NOW())`
}

/** Una materia de la docente con un grupo abierto. Con `programaId`, la del curso del instituto. */
async function materiaConGrupo(sql: Sql, docente: string, nombre: string, programaId: number | null, alumnos: string[] = []) {
  const [tp] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, programa_compartido_id)
    VALUES (${docente}, ${nombre}, 'book-open', 'teal', '{}'::jsonb, ${JSON.stringify(UNIDADES)}::jsonb, 'Superior', 'manual', 'active', ${programaId})
    RETURNING id`) as { id: number }[]
  const [g] = (await sql`INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
    VALUES (${docente}, ${tp.id}, ${`Grupo de ${nombre}`}, ${randomBytes(4).toString('hex').slice(0, 6).toUpperCase()}, 'open') RETURNING id`) as { id: number }[]
  for (const alumno of alumnos) {
    await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status) VALUES (${g.id}, ${alumno}, 'Alumna Ficticia', true, 'active')`
  }
  return Number(tp.id)
}

/** Una docente de un instituto, con un curso abierto (su materia tiene 3 alumnos) y una materia personal con una tarea guardada. */
async function sembrar(sql: Sql, caso: string) {
  const p = `${PREFIJO}${SUFIJO}-${caso}`
  const docente = `${p}-doc`
  await persona(sql, docente, 'Docente Ficticia L48', 'DOCENTE')
  const [inst] = (await sql`INSERT INTO instituciones (nombre, slug, creada_por) VALUES (${`Instituto Ficticio L48 ${caso} ${SUFIJO}`}, ${p}, ${docente}) RETURNING id`) as { id: number }[]
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${inst.id}, ${docente}, 'docente')`
  const [prog] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el, institucion_id)
    VALUES (${`l48${caso}${SUFIJO}`.slice(0, 15)}, ${`Programa Ficticio ${caso} ${SUFIJO}`}, 'Carrera Ficticia', 1, 'Superior', ${JSON.stringify(UNIDADES)}::jsonb, 'publicado', ${docente}, NOW(), ${inst.id}) RETURNING id
  `) as { id: number }[]
  const token = createHash('sha256').update(randomBytes(32)).digest('hex')
  const [curso] = (await sql`INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre, token_hash, vence_el)
    VALUES (${inst.id}, ${docente}, ${prog.id}, ${`Curso Ficticio ${caso} ${SUFIJO}`}, ${token}, NOW() + INTERVAL '60 days') RETURNING id`) as { id: number }[]
  const alumnos = [1, 2, 3].map((n) => `${p}-a${n}`)
  for (const [i, id] of alumnos.entries()) await persona(sql, id, `Alumna Ficticia ${i + 1}`, 'ALUMNO')
  const delInstituto = await materiaConGrupo(sql, docente, `Materia Instituto ${caso}`, Number(prog.id), alumnos)
  const personal = await materiaConGrupo(sql, docente, `Materia Propia ${caso}`, null)
  const titulo = `Tarea Ficticia ${caso}`
  await sql`INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
    VALUES (${docente}, ${personal}, ${titulo}, ${`Materia Propia ${caso}`}, 'teorico', 'saved', '[]', 1, ${JSON.stringify(PREGUNTA)}::jsonb, NOW(), NOW())`
  return { docente, cursoId: Number(curso.id), delInstituto, personal, titulo }
}

const contextos: BrowserContext[] = []

async function entrar(browser: Browser, ancho: number, userId: string) {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: ancho === 390 ? 844 : 800 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(ctx)
  await ctx.route(IA, (r) => r.abort())
  await sinPrimeraVez(ctx)
  const page = await ctx.newPage()
  page.setDefaultTimeout(60_000)
  await entrarConId(page, userId)
  return page
}

async function ir(page: Page, ruta: string) {
  await page.goto(ruta, { timeout: 120_000 })
  await esperarHidratacion(page)
}

/** Abre «Mandar la tarea» desde Mis tareas y espera a que se pueda mandar. */
async function abrirMandar(page: Page, titulo: string) {
  await ir(page, '/teacher?seccion=tareas')
  await contenido(page).getByRole('button', { name: new RegExp(`Mandar.*${titulo}`) }).click()
  const dialogo = page.getByRole('dialog', { name: COMPARTIR_TAREA.mandar.titulo })
  await expect(dialogo.getByRole('button', { name: COMPARTIR_TAREA.mandar.boton, exact: true })).toBeEnabled()
  return dialogo
}

test.beforeAll(async () => limpiar(await sqlPromesa))
test.afterEach(async () => {
  for (const ctx of contextos.splice(0)) await ctx.close()
})
test.afterAll(async () => {
  const sql = await sqlPromesa
  await limpiar(sql)
  const ids = `${PREFIJO}%`
  const [q] = (await sql`SELECT (SELECT COUNT(*) FROM users WHERE id LIKE ${ids})::int + (SELECT COUNT(*) FROM instituciones WHERE slug LIKE ${ids})::int AS n`) as { n: number }[]
  expect(q.n).toBe(0)
})

for (const ancho of ANCHOS) {
  test(`L48-8 · ${ancho}: cerrar un curso del instituto dice cuántos alumnos pasan a contar en el plan`, async ({ browser }) => {
    test.setTimeout(300_000)
    const sql = await sqlPromesa
    const { docente, cursoId } = await sembrar(sql, `c${ancho}`)
    const page = await entrar(browser, ancho, docente)
    await ir(page, '/teacher/institucion/cursos')
    await contenido(page).locator(`[data-curso="${cursoId}"]`).getByRole('button', { name: CURSOS_INSTITUTO.docente.cerrar.boton }).click()
    const dialogo = page.getByRole('alertdialog')
    await expect(dialogo).toContainText(CURSOS_INSTITUTO.docente.cerrar.pasanAlPlan(3, `Materia Instituto c${ancho}`))
    await dialogo.getByRole('button', { name: CURSOS_INSTITUTO.docente.cerrar.cancelar }).click()
    await expect(dialogo).toBeHidden()
    const [curso] = (await sql`SELECT cerrado_el FROM cursos_institucion WHERE id = ${cursoId}`) as { cerrado_el: string | null }[]
    expect(curso.cerrado_el).toBeNull()
  })

  test(`L48-6 · ${ancho}: la materia del instituto no se edita ni se separa en temas; la propia sí`, async ({ browser }) => {
    test.setTimeout(300_000)
    const { docente, delInstituto, personal } = await sembrar(await sqlPromesa, `m${ancho}`)
    const page = await entrar(browser, ancho, docente)
    for (const [materiaId, veces] of [[personal, 1], [delInstituto, 0]]) {
      await ir(page, '/teacher?seccion=materias')
      await contenido(page).locator(`[data-materia-id="${materiaId}"]`).getByRole('button', { name: /^Ver el detalle de/ }).press('Enter')
      const detalle = page.getByRole('dialog')
      // El temario está en las dos: el detalle ya cargó. «Eliminar materia», solo en la propia (L51, J3).
      await expect(detalle.getByText(TEMA_LARGO, { exact: true })).toBeVisible()
      await expect(detalle.getByRole('button', { name: MIS_MATERIAS.eliminarMateria, exact: true })).toHaveCount(veces)
      await expect(detalle.getByRole('button', { name: MIS_MATERIAS.editarMateria, exact: true })).toHaveCount(veces)
      await expect(detalle.getByRole('button', { name: /Separar en temas/ })).toHaveCount(veces)
      await page.keyboard.press('Escape')
    }
  })

  test(`C595 y C596 · ${ancho}: las fechas al revés marcan «Desde», y «1.5» intentos dice el rango`, async ({ browser }) => {
    test.setTimeout(300_000)
    const sql = await sqlPromesa
    const { docente, titulo, personal } = await sembrar(sql, `f${ancho}`)
    const page = await entrar(browser, ancho, docente)
    const dialogo = await abrirMandar(page, titulo)
    await dialogo.getByRole('button', { name: COMPARTIR_TAREA.mandar.opciones.mostrar }).click()
    const desde = dialogo.getByLabel(COMPARTIR_TAREA.mandar.desde, { exact: true })
    const mandar = dialogo.getByRole('button', { name: COMPARTIR_TAREA.mandar.boton, exact: true })

    await dialogo.getByLabel(COMPARTIR_TAREA.mandar.hasta, { exact: true }).fill('2030-05-09T10:00')
    await desde.fill('2030-05-10T10:00')
    await mandar.click()
    await expect(desde).toBeFocused()
    await expect(desde).toHaveAttribute('aria-invalid', 'true')
    await expect(dialogo.getByText(COMPARTIR_TAREA.mandar.desdeAntesDeHasta)).toBeVisible()

    await desde.fill('2030-05-01T10:00')
    await expect(dialogo.getByText(COMPARTIR_TAREA.mandar.desdeAntesDeHasta)).toHaveCount(0)
    const intentos = dialogo.getByLabel(COMPARTIR_TAREA.mandar.intentos, { exact: true })
    await intentos.fill('1.5')
    await mandar.click()
    await expect(intentos).toBeFocused()
    await expect(dialogo.getByText(COMPARTIR_TAREA.mandar.intentosInvalidos)).toBeVisible()

    const [n] = (await sql`SELECT COUNT(*)::int AS n FROM classroom_assignments a JOIN classrooms c ON c.id = a.classroom_id WHERE c.teacher_program_id = ${personal}`) as { n: number }[]
    expect(n.n).toBe(0)
  })

  test(`C597 · ${ancho}: el 402 al mandar muestra la pantalla de límite`, async ({ browser }) => {
    test.setTimeout(300_000)
    const { docente, titulo } = await sembrar(await sqlPromesa, `p${ancho}`)
    const page = await entrar(browser, ancho, docente)
    const resumen = { estado: 'vencido', tipo: 'particular', nivel: 1, alumnos: 3, cupo: 2, cupoGratis: 2, cuestionarios: null, topeCuestionarios: 10, modalidad: 'curso' } as never
    const cuerpo = cuerpoDeBloqueo(resumen, 'vencido', {})
    await page.route('**/api/teacher/classrooms/*/assignments', (ruta) => (ruta.request().method() === 'POST' ? ruta.fulfill({ status: 402, json: cuerpo }) : ruta.continue()))
    const dialogo = await abrirMandar(page, titulo)
    await dialogo.getByRole('button', { name: COMPARTIR_TAREA.mandar.boton, exact: true }).click()

    const limite = page.getByRole('dialog', { name: PLAN.vencimiento.tituloPlan })
    await expect(limite).toBeVisible()
    await expect(limite.getByRole('button', { name: COMPARTIR_TAREA.mandar.boton, exact: true })).toHaveCount(0)
    await limite.getByRole('button', { name: PLAN.limite.volver }).click()

    const formulario = page.getByRole('dialog', { name: COMPARTIR_TAREA.mandar.titulo })
    await expect(formulario.getByRole('button', { name: COMPARTIR_TAREA.mandar.boton, exact: true })).toBeDisabled()
    await expect(formulario.getByText(cuerpo.error)).toBeVisible()
    await expect(formulario.getByText(/Después te damos el link/)).toHaveCount(0)
  })
}
