import { createHash, randomBytes } from 'node:crypto'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion } from './az-ayudas'
import { BASE } from './base'
import { COMPARTIR_TAREA, TAREA_IMPRESA, CURSO_POR_LINK, CURSOS_INSTITUTO as C, INSTITUCION as I, vocabularioDe, PLAN, MIS_TAREAS, BANCO_EN_ARMAR } from '../lib/textos'

/**
 * L28 · Lo institucional se entiende (docs/tandas/tanda-l28-lo-institucional-se-entiende-2026-12-27.md), a 390 y 1280. Sin IA.
 *
 *   1. Coordinación sin otros docentes: «Invitar» antes de «Grupos de la institución» y sin temas (C452).
 *   2. «Generar link»: la invitación aparece en «Invitaciones sin usar» sin recargar (C452).
 *   3. «Hoy» de la coordinación: la tarjeta lleva a /teacher/institucion (C448).
 *   4. «Nuevo link» con el link vigente: confirmación con el nombre del curso; al cancelar, el foco vuelve al botón (C453).
 *   5. El link del curso sin sesión: el h1 tiene curso y materia, y el nombre de la docente no está en el HTML (C451).
 *   6. «Mandar la tarea» de una materia de curso del instituto: abrir no crea ningún grupo y aparece el aviso (C447).
 *   7. Plan gratis con otro curso que ya recibe: el aviso «sin link» se ve antes de confirmar y abrir no crea ningún grupo.
 *   8. Cupo de cursos lleno: el texto aparece al abrir, sin botón de mandar ni POST.
 *
 * Datos «eqa-l28-…» / @example.com: dos institutos ficticios (uno con la coordinación sola, otro con la docente y su curso).
 * Todo se borra en el `afterAll`. Exige las llaves de instituciones, cursos y portal en el servidor.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l28-lo-institucional.spec.ts --workers=1
 */
const SUFIJO = Date.now().toString(36)
const PREF = `eqa-l28-${SUFIJO}`
const COORD = `${PREF}-coord`
const DOCENTE = `${PREF}-docente`
const DOCENTE_NOMBRE = `Docente Prueba AE ${PREF}`
const GRATIS = `${PREF}-gratis`
const CUPO = `${PREF}-cupo`
const ALUMNA = `${PREF}-alumna`
const CURSO_QUE_RECIBE = `Grupo que recibe ${PREF}`
const SLUG_SOLA = `${PREF}-a`
const SLUG_CURSO = `${PREF}-b`
const PROGRAMA = `Programa Ficticio ${PREF}`
const CURSO = `Curso Ficticio ${PREF}`
const TAREA = `Tarea ${PREF}`
const TOKEN = randomBytes(32).toString('base64url')
const HASH = createHash('sha256').update(TOKEN, 'utf8').digest('hex')
const UNIDADES = [{ id: 'u-1', name: 'Unidad 1', topics: [{ id: 'u-1-t-1', name: 'Tema uno' }] }]
const ANCHOS = [390, 1280] as const
const IA = /\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/
const OPCIONES = { baseURL: BASE, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' }

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
const contextos: BrowserContext[] = []
let coord: Page
let docente: Page
let cursoId = 0
let materiaId = 0
let gratis: Page
let cupo: Page

async function nuevaPagina(browser: import('@playwright/test').Browser, userId?: string) {
  const contexto = await browser.newContext(OPCIONES)
  contextos.push(contexto)
  await contexto.route(IA, (ruta) => ruta.abort())
  await sinPrimeraVez(contexto)
  const page = await contexto.newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (boton) => boton.click())
  if (userId) await entrarConId(page, userId)
  return page
}

async function sinDesborde(page: Page, donde: string) {
  const { ancho, visible } = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect(ancho, `${donde}: scrollWidth ${ancho} > clientWidth ${visible}`).toBeLessThanOrEqual(visible)
}

async function gruposDeLaDocente(id = DOCENTE) {
  const sql = await sqlPromesa
  const [f] = (await sql`SELECT COUNT(*)::int AS n FROM classrooms WHERE teacher_id = ${id}`) as { n: number }[]
  return f.n
}

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  for (const [id, nombre] of [[COORD, `Coordinación Ficticia ${PREF}`], [DOCENTE, DOCENTE_NOMBRE]]) {
    await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
              VALUES (${id}, ${`${id}@example.com`}, ${nombre}, 'DOCENTE', true, 'curso', NOW(), NOW())`
  }
  const instituto = async (slug: string, userId: string, rol: string) => {
    const [i] = (await sql`INSERT INTO instituciones (nombre, slug, creada_por) VALUES (${`Instituto Prueba ${slug}`}, ${slug}, ${userId}) RETURNING id`) as { id: number }[]
    await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${i.id}, ${userId}, ${rol})`
    return Number(i.id)
  }
  await instituto(SLUG_SOLA, COORD, 'coordinacion')
  const conCurso = await instituto(SLUG_CURSO, DOCENTE, 'docente')
  const [programa] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el, institucion_id)
    VALUES (${`l28p${SUFIJO}`.slice(0, 15)}, ${PROGRAMA}, 'Carrera Ficticia', 1, 'Superior', ${JSON.stringify(UNIDADES)}::jsonb, 'publicado', ${DOCENTE}, NOW(), ${conCurso})
    RETURNING id
  `) as { id: number }[]
  const [curso] = (await sql`
    INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre, token_hash, vence_el)
    VALUES (${conCurso}, ${DOCENTE}, ${programa.id}, ${CURSO}, ${HASH}, NOW() + INTERVAL '60 days') RETURNING id
  `) as { id: number }[]
  cursoId = Number(curso.id)
  const [materia] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units, programa_compartido_id, personal)
    VALUES (${DOCENTE}, ${PROGRAMA}, '{}'::jsonb, ${JSON.stringify(UNIDADES)}::jsonb, ${programa.id}, FALSE) RETURNING id
  `) as { id: number }[]
  materiaId = Number(materia.id)
  const preguntas = [{ id: 'l28-q1', type: 'short_answer', topic: 'u-1-t-1', topicName: 'Tema uno', question: '¿Cuánto es 2 + 2?', acceptedAnswers: ['4'], explanation: '2 + 2 = 4.' }]
  await sql`
    INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
    VALUES (${DOCENTE}, ${materiaId}, ${TAREA}, ${PROGRAMA}, 'teorico', 'saved', ${JSON.stringify([{ id: 'u-1-t-1', name: 'Tema uno' }])}, 1, ${JSON.stringify(preguntas)}, NOW(), NOW())
  `
  // Dos docentes por fuera del instituto, cada una con un grupo en una materia y una tarea en otra sin grupo:
  // la del plan gratis (prueba terminada hace rato) y la del plan Aula con su único curso pago ya usado.
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, plan_nivel, prueba_iniciada_el, plan_tipo, created_at, updated_at)
            VALUES (${GRATIS}, ${`${GRATIS}@example.com`}, 'Docente Prueba AE Gratis', 'DOCENTE', true, 'curso', 0, NOW() - INTERVAL '400 days', 'aula', NOW(), NOW())`
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, plan_nivel, plan_vence_el, plan_tipo, aula_cursos, created_at, updated_at)
            VALUES (${CUPO}, ${`${CUPO}@example.com`}, 'Docente Prueba AE Cupo', 'DOCENTE', true, 'curso', 1, NOW() + INTERVAL '90 days', 'aula', 1, NOW(), NOW())`
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
            VALUES (${ALUMNA}, ${`${ALUMNA}@example.com`}, 'Alumna Prueba AE', 'ALUMNO', true, NOW(), NOW())`
  for (const id of [GRATIS, CUPO]) {
    const crearMateria = async (nombre: string) =>
      Number(((await sql`INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units) VALUES (${id}, ${nombre}, '{}'::jsonb, ${JSON.stringify(UNIDADES)}::jsonb) RETURNING id`) as { id: number }[])[0].id)
    const conGrupo = await crearMateria(`Materia con grupo ${PREF}`)
    const [grupo] = (await sql`INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
      VALUES (${id}, ${conGrupo}, ${CURSO_QUE_RECIBE}, ${randomBytes(4).toString('hex').slice(0, 6).toUpperCase()}, 'open') RETURNING id`) as { id: number }[]
    await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status) VALUES (${grupo.id}, ${ALUMNA}, 'Alumna Prueba AE', true, 'active')`
    const sinGrupo = await crearMateria(`Materia sin grupo ${PREF}`)
    await sql`INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
      VALUES (${id}, ${sinGrupo}, ${TAREA}, ${`Materia sin grupo ${PREF}`}, 'teorico', 'saved', ${JSON.stringify([{ id: 'u-1-t-1', name: 'Tema uno' }])}, 1, ${JSON.stringify(preguntas)}, NOW(), NOW())`
  }
  gratis = await nuevaPagina(browser, GRATIS)
  cupo = await nuevaPagina(browser, CUPO)
  coord = await nuevaPagina(browser, COORD)
  docente = await nuevaPagina(browser, DOCENTE)
})

test.afterAll(async () => {
  for (const c of contextos) await c.close().catch(() => {})
  const sql = await sqlPromesa
  const log = (que: string) => (e: unknown) => console.log(`[l28] limpieza de ${que}:`, String(e).slice(0, 200))
  const personas = [COORD, DOCENTE, GRATIS, CUPO, ALUMNA]
  await sql`DELETE FROM cursos_institucion WHERE docente_id = ANY(${personas})`.catch(log('cursos'))
  await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${personas})`.catch(log('materias'))
  await sql`DELETE FROM miembros_institucion WHERE user_id = ANY(${personas})`.catch(log('membresías'))
  await sql`DELETE FROM programas_compartidos WHERE creado_por = ${DOCENTE}`.catch(log('programa'))
  await sql`DELETE FROM instituciones WHERE slug = ANY(${[SLUG_SOLA, SLUG_CURSO]})`.catch(log('institutos'))
  await sql`DELETE FROM users WHERE id = ANY(${personas})`.catch(log('usuarios'))
  const [q] = (await sql`
    SELECT (SELECT COUNT(*) FROM users WHERE id LIKE ${`${PREF}%`})::int AS usuarios,
           (SELECT COUNT(*) FROM instituciones WHERE slug LIKE ${`${PREF}%`})::int AS institutos
  `) as { usuarios: number; institutos: number }[]
  console.log(`[l28] quedan ${q.usuarios} usuarios y ${q.institutos} institutos ${PREF}`)
})

/** Abre el diálogo de la tarea sembrada y anota los POST a la API de la docente desde antes de abrirlo. */
async function abrirMandar(page: Page, ancho: number) {
  await page.setViewportSize({ width: ancho, height: 844 })
  const posts: string[] = []
  await page.goto('/teacher?seccion=tareas')
  await esperarHidratacion(page)
  const tarjeta = contenido(page).getByRole('listitem').filter({ has: page.getByRole('heading', { name: TAREA }) })
  await expect(tarjeta).toBeVisible({ timeout: 60_000 })
  page.on('request', (r) => {
    if (r.method() === 'POST' && /\/api\/teacher\//.test(r.url())) posts.push(r.url())
  })
  await tarjeta.getByRole('button', { name: /^Mandar/ }).click()
  return { dialogo: page.getByRole('dialog', { name: COMPARTIR_TAREA.mandar.titulo }), posts }
}

for (const ancho of ANCHOS) {
  test(`1 · ${ancho} · coordinación sin otros docentes: invitar va antes que los grupos y no hay temas`, async () => {
    await coord.setViewportSize({ width: ancho, height: 844 })
    await coord.goto('/teacher/institucion')
    const pantalla = contenido(coord).locator('[data-coordinacion]')
    const invitar = pantalla.locator('[data-invitar-docente]')
    const grupos = pantalla.getByRole('heading', { name: I.coordinacion.cursosTitulo, level: 2 })
    await expect(grupos).toBeVisible({ timeout: 60_000 })
    await expect(invitar).toHaveCount(1)
    await expect(pantalla.getByText(I.coordinacion.empezaPorInvitar)).toBeVisible()
    const arriba = (await invitar.boundingBox())!
    const abajo = (await grupos.boundingBox())!
    expect(arriba.y + arriba.height, '«Invitar» arriba de «Grupos de la institución»').toBeLessThanOrEqual(abajo.y)
    // El detalle cambia con la llave de totales (MAESTRIA_COORDINACION_TOTALES_LINK) del servidor que se esté probando.
  await expect(pantalla.getByText(I.coordinacion.cursosVacio.detalle).or(pantalla.getByText(I.coordinacion.cursosVacioConTotales))).toBeVisible()
    await expect(pantalla.getByRole('heading', { name: I.coordinacion.temasTitulo })).toHaveCount(0)
    await sinDesborde(coord, `coordinación ${ancho}`)
  })

  test(`2 · ${ancho} · generar un link lo suma a «Invitaciones sin usar» sin recargar`, async () => {
    await coord.setViewportSize({ width: ancho, height: 844 })
    await coord.goto('/teacher/institucion')
    await esperarHidratacion(coord)
    const pantalla = contenido(coord).locator('[data-coordinacion]')
    const filas = pantalla.locator('[data-invitaciones-pendientes] [data-invitacion]')
    await expect(pantalla.locator('[data-invitaciones-pendientes]')).toBeVisible({ timeout: 60_000 })
    const antes = await filas.count()
    // Una marca en `window`: una recarga de la página la borraría.
    await coord.evaluate(() => Object.assign(window, { sinRecargar: true }))
    await pantalla.getByRole('button', { name: I.invitar.boton }).click()
    await expect(filas).toHaveCount(antes + 1, { timeout: 30_000 })
    await expect(pantalla.getByRole('textbox', { name: I.invitar.copiar }), 'el link recién generado sigue a la vista').toHaveValue(/\/teacher\/institucion\/unirse\//)
    expect(await coord.evaluate(() => (window as unknown as { sinRecargar?: boolean }).sinRecargar)).toBe(true)
    await sinDesborde(coord, `invitación ${ancho}`)
  })

  test(`3 · ${ancho} · «Hoy» de la coordinación lleva a /teacher/institucion`, async () => {
    await coord.setViewportSize({ width: ancho, height: 844 })
    await coord.goto('/teacher')
    await esperarHidratacion(coord)
    const tarjeta = contenido(coord).locator('[data-acceso-coordinacion]')
    await expect(tarjeta).toBeVisible({ timeout: 60_000 })
    await expect(tarjeta).toContainText(I.enHoy.titulo)
    // La tarjeta cambia de lugar (y se vuelve a montar) si la cuenta de materias llega del navegador: se mide hasta que la haya.
    await expect.poll(async () => (await tarjeta.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44)
    await sinDesborde(coord, `hoy ${ancho}`)
    await tarjeta.click()
    await coord.waitForURL(/\/teacher\/institucion$/, { timeout: 60_000 })
    await expect(contenido(coord).locator('[data-coordinacion]')).toBeVisible({ timeout: 60_000 })
  })

  test(`4 · ${ancho} · «Nuevo link» vigente pide confirmación y al cancelar el foco vuelve`, async () => {
    await docente.setViewportSize({ width: ancho, height: 844 })
    const cambios: string[] = []
    const anotar = (r: import('@playwright/test').Request) => {
      if (r.method() === 'PATCH') cambios.push(r.url())
    }
    docente.on('request', anotar)
    await docente.goto('/teacher/institucion/cursos')
    await esperarHidratacion(docente)
    // ux79: sin un grupo con miembros, la tarjeta dice que las tareas no llegan solas.
    await expect(docente.getByText(BANCO_EN_ARMAR.curso.seImprimen).first()).toBeVisible({ timeout: 60_000 })
    const boton = contenido(docente).locator(`[data-curso="${cursoId}"] [data-nuevo-link]`)
    await expect(boton).toBeVisible({ timeout: 60_000 })
    await boton.click()
    const dialogo = docente.getByRole('alertdialog', { name: C.docente.link.confirmar.titulo(CURSO) })
    await expect(dialogo).toBeVisible()
    await expect(dialogo).toContainText(C.docente.link.confirmar.detalle)
    await sinDesborde(docente, `confirmación ${ancho}`)
    await dialogo.getByRole('button', { name: C.docente.link.confirmar.no }).click()
    await expect(dialogo).toHaveCount(0)
    await expect(boton).toBeFocused()
    // Con Escape, igual.
    await docente.keyboard.press('Enter')
    await expect(dialogo).toBeVisible()
    await docente.keyboard.press('Escape')
    await expect(dialogo).toHaveCount(0)
    await expect(boton).toBeFocused()
    docente.off('request', anotar)
    expect(cambios, 'cancelar no renueva').toEqual([])
    const sql = await sqlPromesa
    const [f] = (await sql`SELECT token_hash FROM cursos_institucion WHERE id = ${cursoId}`) as { token_hash: string }[]
    expect(f.token_hash).toBe(HASH)
  })

  test(`5 · ${ancho} · el link del curso sin sesión nombra curso y materia, no a la docente`, async ({ browser }) => {
    const visita = await nuevaPagina(browser)
    await visita.setViewportSize({ width: ancho, height: 844 })
    const respuesta = await visita.goto(`/i/${SLUG_CURSO}/c/${TOKEN}`)
    expect(respuesta?.status()).toBe(200)
    const h1 = visita.getByRole('heading', { level: 1 })
    await expect(h1).toHaveText(C.sumarse.invitadoTitulo(CURSO, PROGRAMA), { timeout: 60_000 })
    await expect(visita.getByText(C.sumarse.invitadoDetalle)).toBeVisible()
    expect(await respuesta!.text(), 'el nombre de la docente no viaja en el HTML').not.toContain(DOCENTE_NOMBRE)
    expect(await visita.content()).not.toContain(DOCENTE_NOMBRE)
    await sinDesborde(visita, `link del curso ${ancho}`)
    await visita.context().close()
  })

  test(`6 · ${ancho} · abrir «Mandar la tarea» no crea ningún grupo y avisa que no llega al curso`, async () => {
    await docente.setViewportSize({ width: ancho, height: 844 })
    expect(await gruposDeLaDocente()).toBe(0)
    const posts: string[] = []
    const anotar = (r: import('@playwright/test').Request) => {
      if (r.method() === 'POST' && /\/api\/teacher\//.test(r.url())) posts.push(r.url())
    }
    await docente.goto('/teacher?seccion=tareas')
    await esperarHidratacion(docente)
    const tarjeta = contenido(docente).getByRole('listitem').filter({ has: docente.getByRole('heading', { name: TAREA }) })
    await expect(tarjeta).toBeVisible({ timeout: 60_000 })
    docente.on('request', anotar)
    await tarjeta.getByRole('button', { name: /^Imprimir o exportar/ }).click()
    const dialogo = docente.getByRole('dialog', { name: MIS_TAREAS.imprimirOExportar })
    await expect(dialogo.getByText(COMPARTIR_TAREA.mandar.cursoDelInstituto)).toBeVisible({ timeout: 60_000 })
    // ux74 (L63): no se ofrece mandar; quedan imprimir y Moodle.
    await expect(dialogo.getByRole('link', { name: TAREA_IMPRESA.abrir, exact: true })).toBeVisible()
    await expect(dialogo.getByRole('button', { name: COMPARTIR_TAREA.mandar.boton, exact: true })).toHaveCount(0)
    await sinDesborde(docente, `mandar ${ancho}`)
    await docente.keyboard.press('Escape')
    await expect(dialogo).toHaveCount(0)
    docente.off('request', anotar)
    expect(posts, 'abrir y cerrar no hace ningún POST').toEqual([])
    expect(await gruposDeLaDocente()).toBe(0)
  })

  test(`7 · ${ancho} · plan gratis con otro curso que ya recibe: el aviso se ve antes de mandar y abrir no crea grupo`, async () => {
    const { dialogo, posts } = await abrirMandar(gratis, ancho)
    await expect(dialogo.locator('[data-sin-link]')).toContainText(CURSO_POR_LINK.noRecibe(CURSO_QUE_RECIBE, vocabularioDe('curso')), { timeout: 60_000 })
    await expect(dialogo.getByRole('button', { name: COMPARTIR_TAREA.mandar.boton, exact: true })).toBeEnabled()
    await expect(dialogo.locator('input[readonly]'), 'no se muestra ningún link').toHaveCount(0)
    await sinDesborde(gratis, `gratis ${ancho}`)
    await gratis.keyboard.press('Escape')
    await expect(dialogo).toHaveCount(0)
    expect(posts).toEqual([])
    expect(await gruposDeLaDocente(GRATIS), 'sigue solo el grupo sembrado').toBe(1)
  })

  test(`8 · ${ancho} · cupo de cursos lleno: al abrir sale la pantalla de límite y no hay botón de mandar`, async () => {
    const lectura = cupo.waitForResponse((r) => r.url().includes('/api/teacher/onboarding/grupo?') && r.request().method() === 'GET')
    const { posts } = await abrirMandar(cupo, ancho)
    const { bloqueo } = (await (await lectura).json()) as { bloqueo?: string }
    expect(bloqueo, 'el GET trae el texto del cupo').toBeTruthy()
    // C597: la pantalla de límite reemplaza al diálogo de mandar y toma su título.
    const limite = cupo.getByRole('dialog', { name: PLAN.limite.tituloSinCursos })
    await expect(limite.getByText(bloqueo!)).toBeVisible({ timeout: 60_000 })
    await expect(limite.getByRole('button', { name: COMPARTIR_TAREA.mandar.boton, exact: true })).toHaveCount(0)
    await sinDesborde(cupo, `cupo ${ancho}`)
    await cupo.keyboard.press('Escape')
    await expect(limite).toHaveCount(0)
    expect(posts).toEqual([])
    expect(await gruposDeLaDocente(CUPO)).toBe(1)
  })
}

test('9 · ux74: en la materia de un curso del instituto no hay cómo crear un grupo', async () => {
  await docente.setViewportSize({ width: 1280, height: 844 })
  await docente.goto('/teacher?seccion=tareas')
  await esperarHidratacion(docente)
  const tarjeta = contenido(docente).getByRole('listitem').filter({ has: docente.getByRole('heading', { name: TAREA }) })
  await tarjeta.getByRole('button', { name: /^Imprimir o exportar/ }).click()
  const dialogo = docente.getByRole('dialog', { name: MIS_TAREAS.imprimirOExportar })
  await expect(dialogo.getByText(COMPARTIR_TAREA.mandar.cursoDelInstituto)).toBeVisible({ timeout: 60_000 })
  await expect(dialogo.getByRole('button', { name: COMPARTIR_TAREA.mandar.boton, exact: true })).toHaveCount(0)
  expect(await gruposDeLaDocente()).toBe(0)
})
