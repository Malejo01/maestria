import { createHash, randomBytes } from 'node:crypto'
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { BASE } from './base'
import { ADMIN_INSTITUCIONES, CURSOS_INSTITUTO as C, INSTITUCION as I, PROGRAMAS_ADMIN, SEGUIMIENTO_CURSO as S } from '../lib/textos'

/**
 * L37 · La coordinación: decir la verdad y empezar por lo suyo (docs/tandas/tanda-l37-la-coordinacion-dice-la-verdad-2026-12-28.md):
 * C508 a C516, a 390 y 1280. Sin IA: todo sembrado por SQL y las rutas de IA cortadas.
 *
 * Datos ficticios `eqa-l37e2e-` / @example.com, un juego por ancho; se borran en el `afterAll` y se comprueba que no queda nada.
 * El admin es `stg-admin-qa` (ADMIN_EMAILS del servidor) y solo archiva programas sembrados acá. Exige las llaves institucionales.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l37-la-coordinacion.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PREFIJO = 'eqa-l37e2e-'
const SUFIJO = Date.now().toString(36)
const ADMIN_ID = process.env.BV_ADMIN_ID ?? 'stg-admin-qa'
const ANCHOS = [390, 1280] as const
const IA = /\/api\/(generate-quiz|explain-error|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade|quiz\/pista|teacher\/programs\/extract)/
const UNIDADES = [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema uno' }] }]
const CAPTURAS = process.env.L37_CAPTURAS
const INSTITUCION_PALABRA = /instituci[oó]n/i

const sqlPromesa = sqlDeStaging()
type Sql = Awaited<typeof sqlPromesa>

const hash = () => createHash('sha256').update(randomBytes(32)).digest('hex')

async function limpiar(sql: Sql) {
  const ids = `${PREFIJO}%`
  const inst = ((await sql`SELECT id FROM instituciones WHERE slug LIKE ${ids}`) as { id: number }[]).map((x) => x.id)
  await sql`DELETE FROM teacher_programs WHERE curso_id IN (SELECT id FROM cursos_institucion WHERE institucion_id = ANY(${inst}::int[]))`
  await sql`DELETE FROM quiz_attempts WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM teacher_quizzes WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM classrooms WHERE teacher_id LIKE ${ids}`
  await sql`DELETE FROM cursos_institucion WHERE institucion_id = ANY(${inst}::int[])`
  await sql`DELETE FROM teacher_programs WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM invitaciones_institucion WHERE institucion_id = ANY(${inst}::int[])`
  await sql`DELETE FROM miembros_institucion WHERE institucion_id = ANY(${inst}::int[])`
  await sql`DELETE FROM programas_compartidos WHERE creado_por LIKE ${ids}`
  await sql`DELETE FROM instituciones WHERE slug LIKE ${ids}`
  await sql`DELETE FROM users WHERE id LIKE ${ids}`
}

interface Mundo {
  instituto: { id: number; nombre: string; slug: string }
  coord: string
  doc1: string
  doc1Nombre: string
  doc2: string
  doc2Nombre: string
  soloInvitada: string
  ajena: string
  coordDocente: string
  programas: { id: number; slug: string; nombre: string }[]
  curso: { a: number; b: number; c: number; deDoc2: number; a_nombre: string; b_nombre: string }
}

async function persona(sql: Sql, id: string, nombre: string, rol: 'DOCENTE' | 'ALUMNO' = 'DOCENTE') {
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${id}, ${`${id}@example.com`}, ${nombre}, ${rol}, true, ${rol === 'DOCENTE' ? 'curso' : null}, NOW(), NOW())`
}

async function cursoSembrado(sql: Sql, instId: number, docenteId: string, programaId: number, nombre: string, dias = 60) {
  const [c] = (await sql`
    INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre, token_hash, vence_el)
    VALUES (${instId}, ${docenteId}, ${programaId}, ${nombre}, ${hash()}, NOW() + make_interval(days => ${dias})) RETURNING id
  `) as { id: number }[]
  return Number(c.id)
}

async function sembrar(sql: Sql, w: number): Promise<Mundo> {
  const p = `${PREFIJO}${SUFIJO}-${w}`
  const ids = { coord: `${p}-coord`, doc1: `${p}-doc1`, doc2: `${p}-doc2`, soloInvitada: `${p}-inv`, ajena: `${p}-ajena`, coordDocente: `${p}-cdoc` }
  const doc1Nombre = `Docente Prueba AE Uno ${w}`
  const doc2Nombre = `Docente Prueba AE Dos ${w}`
  await persona(sql, ids.coord, `Coordinación Prueba AE ${w}`)
  await persona(sql, ids.doc1, doc1Nombre)
  await persona(sql, ids.doc2, doc2Nombre)
  await persona(sql, ids.soloInvitada, `Docente Prueba AE Invitada ${w}`)
  await persona(sql, ids.ajena, `Docente Prueba AE Ajena ${w}`)
  await persona(sql, ids.coordDocente, `Coordinación Prueba AE Con Curso ${w}`)

  const crearInstituto = async (slug: string, nombre: string, por: string) =>
    Number(((await sql`INSERT INTO instituciones (nombre, slug, creada_por) VALUES (${nombre}, ${slug}, ${por}) RETURNING id`) as { id: number }[])[0].id)
  const nombre = `Instituto Prueba ${w} ${SUFIJO}`
  const instId = await crearInstituto(p, nombre, ids.coord)
  const inst2 = await crearInstituto(`${p}-b`, `Instituto Prueba B ${w} ${SUFIJO}`, ids.coordDocente)
  const miembro = (i: number, u: string, rol: string) => sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${i}, ${u}, ${rol})`
  await miembro(instId, ids.coord, 'coordinacion')
  await miembro(instId, ids.doc1, 'docente')
  await miembro(instId, ids.doc2, 'docente')
  await miembro(instId, ids.soloInvitada, 'docente')
  await miembro(inst2, ids.coordDocente, 'coordinacion')
  await sql`INSERT INTO invitaciones_institucion (institucion_id, token_hash, vence_el, usada_por, usada_el)
            VALUES (${instId}, ${hash()}, NOW() + INTERVAL '7 days', ${ids.soloInvitada}, NOW())`

  const programas: Mundo['programas'] = []
  for (const [n, i] of [['Uno', instId], ['Dos', instId], ['Tres', inst2]] as const) {
    const slug = `l37${w}${n[0].toLowerCase()}${SUFIJO}`.slice(0, 15)
    const prog = `Programa Ficticio ${n} ${w} ${SUFIJO}`
    const [f] = (await sql`
      INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el, institucion_id)
      VALUES (${slug}, ${prog}, 'Carrera Ficticia', 1, 'Superior', ${JSON.stringify(UNIDADES)}::jsonb, 'publicado', ${ids.coord}, NOW(), ${i}) RETURNING id
    `) as { id: number }[]
    programas.push({ id: Number(f.id), slug, nombre: prog })
  }

  // Grupos (con link a ninguna parte) de las dos docentes: alcanzan 6 alumnos para que haya números exactos.
  for (const [doc, grupo, materia] of [[ids.doc1, `Grupo Ficticio A ${w}`, `Matemática Ficticia ${w}`], [ids.doc2, `Grupo Ficticio B ${w}`, `Lengua Ficticia ${w}`]] as const) {
    const [tp] = (await sql`INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units) VALUES (${doc}, ${materia}, '{}'::jsonb, ${JSON.stringify(UNIDADES)}::jsonb) RETURNING id`) as { id: number }[]
    const [g] = (await sql`INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
      VALUES (${doc}, ${tp.id}, ${grupo}, ${randomBytes(4).toString('hex').slice(0, 6).toUpperCase()}, 'open') RETURNING id`) as { id: number }[]
    const [q] = (await sql`INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
      VALUES (${doc}, ${tp.id}, ${`Tarea Ficticia ${w}`}, ${materia}, 'teorico', 'saved', '[]', 1, '[]', NOW(), NOW()) RETURNING id`) as { id: number }[]
    await sql`INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id) VALUES (${g.id}, ${q.id})`
    for (let j = 0; j < 6; j++) {
      const al = `${p}-al${g.id}-${j}`
      await persona(sql, al, `Alumna Prueba AE ${j + 1}`, 'ALUMNO')
      await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status) VALUES (${g.id}, ${al}, ${`Alumna Prueba AE ${j + 1}`}, true, 'active')`
    }
  }

  const a_nombre = `Curso Ficticio A ${w} ${SUFIJO}`
  const b_nombre = `Curso Ficticio B ${w} ${SUFIJO}`
  const a = await cursoSembrado(sql, instId, ids.doc1, programas[0].id, a_nombre, 3)
  const b = await cursoSembrado(sql, instId, ids.doc1, programas[1].id, b_nombre)
  const deDoc2 = await cursoSembrado(sql, instId, ids.doc2, programas[1].id, `Curso Ficticio D ${w} ${SUFIJO}`)
  const c = await cursoSembrado(sql, inst2, ids.coordDocente, programas[2].id, `Curso Ficticio C ${w} ${SUFIJO}`)
  return { instituto: { id: instId, nombre, slug: p }, ...ids, doc1Nombre, doc2Nombre, programas, curso: { a, b, c, deDoc2, a_nombre, b_nombre } }
}

const contextos: BrowserContext[] = []

async function pagina(browser: Browser, ancho: number, userId?: string) {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: ancho === 390 ? 844 : 800 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(ctx)
  await ctx.route(IA, (r) => r.abort())
  await sinPrimeraVez(ctx)
  const page = await ctx.newPage()
  page.setDefaultTimeout(60_000)
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (boton) => boton.click())
  if (userId) await entrarConId(page, userId)
  return page
}

async function ir(page: Page, ruta: string) {
  const respuesta = await page.goto(ruta, { timeout: 120_000 })
  await esperarHidratacion(page)
  return respuesta?.status()
}

const sinDesborde = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'scroll horizontal').toBeLessThanOrEqual(0)

/** Lo que se lee (texto y nombres accesibles) y el título de la pestaña. */
const todoLoQueSeLee = (page: Page) =>
  page.evaluate(() =>
    [document.title, document.body.innerText, ...[...document.querySelectorAll('[aria-label], [title]')].map((e) => `${e.getAttribute('aria-label') ?? ''} ${e.getAttribute('title') ?? ''}`)].join('\n'),
  )

const foto = async (page: Page, nombre: string) => {
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/l37qa-${nombre}.png`, fullPage: true })
}

const romperPortapapeles = (page: Page) =>
  page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('sin portapapeles')) } }))

const focoEnElBody = (page: Page) => page.evaluate(() => !document.activeElement || document.activeElement === document.body)

async function abiertos(sql: Sql, id: number) {
  const [f] = (await sql`SELECT cerrado_el FROM cursos_institucion WHERE id = ${id}`) as { cerrado_el: string | null }[]
  return f.cerrado_el === null
}

let usoDeIaAntes = { n: 0, max: 0 }
const usoDeIa = async (sql: Sql) => ((await sql`SELECT COUNT(*)::int AS n, COALESCE(MAX(id), 0)::int AS max FROM ai_usage_log`) as { n: number; max: number }[])[0]

test.beforeAll(async () => {
  const sql = await sqlPromesa
  await limpiar(sql)
  usoDeIaAntes = await usoDeIa(sql)
})

test.afterAll(async () => {
  for (const c of contextos) await c.close().catch(() => {})
  const sql = await sqlPromesa
  const despues = await usoDeIa(sql)
  const [propios] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id LIKE ${`${PREFIJO}%`}`) as { n: number }[]
  console.log(`[L37] ai_usage_log: ${usoDeIaAntes.n} (max ${usoDeIaAntes.max}) antes, ${despues.n} (max ${despues.max}) después; de estos datos: ${propios.n}`)
  await limpiar(sql)
  const ids = `${PREFIJO}%`
  const [q] = (await sql`
    SELECT (SELECT COUNT(*) FROM users WHERE id LIKE ${ids})::int
         + (SELECT COUNT(*) FROM instituciones WHERE slug LIKE ${ids})::int
         + (SELECT COUNT(*) FROM programas_compartidos WHERE creado_por LIKE ${ids})::int
         + (SELECT COUNT(*) FROM teacher_programs WHERE user_id LIKE ${ids})::int
         + (SELECT COUNT(*) FROM classrooms WHERE teacher_id LIKE ${ids})::int
         + (SELECT COUNT(*) FROM cursos_institucion WHERE docente_id LIKE ${ids})::int
         + (SELECT COUNT(*) FROM miembros_institucion WHERE user_id LIKE ${ids})::int AS n
  `) as { n: number }[]
  console.log(`[L37] filas ${PREFIJO} que quedan: ${q.n}`)
  expect(q.n, 'no quedan filas de prueba').toBe(0)
  expect(propios.n, 'sin IA').toBe(0)
})

for (const ancho of ANCHOS) {
  test.describe(`L37 a ${ancho}`, () => {
    test.describe.configure({ mode: 'default' })
    let m: Mundo

    test.beforeAll(async () => {
      m = await sembrar(await sqlPromesa, ancho)
    })

    test(`C511 a C513 · ${ancho} · en «Hoy» la coordinación sin materias empieza por lo suyo`, async ({ browser }) => {
      const page = await pagina(browser, ancho, m.coord)
      // Anota lo que se llegó a dibujar antes de saber que no tiene materias (C512: ni contador ni accesos).
      await page.addInitScript(() => {
        const visto = new Set<string>()
        new MutationObserver(() => {
          if (document.querySelector('#contenido p[data-lleno]')) visto.add('contador')
          if (document.querySelector('#contenido [data-accesos-grandes]')) visto.add('accesos')
          if (document.querySelector('#contenido [data-accesos-leyendo]')) visto.add('esqueleto')
          sessionStorage.setItem('l37-visto', [...visto].join(','))
        }).observe(document, { childList: true, subtree: true })
      })
      await ir(page, '/teacher')
      const hoy = contenido(page)
      const tarjeta = hoy.locator('[data-acceso-coordinacion]')
      const darClases = hoy.getByRole('link', { name: I.enHoy.darClases, exact: true })
      await expect(darClases).toBeVisible({ timeout: 90_000 })
      await expect(tarjeta).toBeVisible()
      await page.waitForTimeout(2_000)
      await expect(hoy.locator('p[data-lleno]'), 'contador del plan').toHaveCount(0)
      await expect(hoy.getByRole('button', { name: /Tus primeros pasos/ })).toHaveCount(0)
      await expect(hoy.locator('[data-arranque], [data-accesos-grandes], [data-accesos-leyendo], [data-sin-materia]')).toHaveCount(0)
      expect(await hoy.innerText()).not.toMatch(/0 de 5|primeros pasos/i)
      // Primera: nada visible del panel por encima de la tarjeta (salvo la tarjeta misma).
      const enOrden = await tarjeta.evaluate((t) => {
        const antes = [...document.querySelectorAll('#contenido a, #contenido button')].filter((e) => e !== t && !t.contains(e) && (e as HTMLElement).offsetParent !== null && e.getBoundingClientRect().height > 1)
        return antes.filter((e) => e.getBoundingClientRect().top < t.getBoundingClientRect().top).map((e) => e.textContent?.trim())
      })
      console.log(`[L37] C512 ${ancho}: por encima de la tarjeta: ${JSON.stringify(enOrden)}; antes de saber las materias se dibujó: «${await page.evaluate(() => sessionStorage.getItem('l37-visto'))}»`)
      expect(await page.evaluate(() => sessionStorage.getItem('l37-visto') ?? ''), 'en ningún momento: contador ni accesos (C518)').toBe('')
      await expect(darClases).toHaveAttribute('href', /seccion=materias/)
      expect((await todoLoQueSeLee(page)).match(INSTITUCION_PALABRA)).toBeNull()
      await sinDesborde(page)
      await foto(page, `c512-${ancho}`)
    })

    test(`C518 · ${ancho} · la tarjeta de coordinación está primera desde el primer pintado, con las materias todavía sin llegar`, async ({ browser }) => {
      const page = await pagina(browser, ancho, m.coord)
      await page.addInitScript(() => {
        const visto = new Set<string>()
        new MutationObserver(() => {
          if (document.querySelector('#contenido p[data-lleno]')) visto.add('contador')
          if (document.querySelector('#contenido [data-accesos-grandes]')) visto.add('accesos')
          if (document.querySelector('#contenido [data-accesos-leyendo]')) visto.add('esqueleto')
          sessionStorage.setItem('l37-c518', [...visto].join(','))
        }).observe(document, { childList: true, subtree: true })
      })
      // La respuesta del servidor, sin navegador: ya trae la tarjeta y no trae el contador ni los accesos.
      const html = await (await page.request.get('/teacher', { timeout: 120_000 })).text()
      expect(html).toContain('data-acceso-coordinacion')
      for (const marca of ['data-lleno=', 'data-accesos-leyendo', 'data-accesos-grandes', 'data-arranque=']) expect(html, marca).not.toContain(marca)

      let soltar = () => {}
      const compuerta = new Promise<void>((listo) => (soltar = listo))
      let retenidos = 0
      await page.route(
        (url) => url.pathname === '/api/teacher/programs',
        async (r) => {
          retenidos++
          await compuerta
          await r.continue()
        },
      )
      await page.goto('/teacher', { timeout: 120_000 })
      const hoy = contenido(page)
      const tarjeta = hoy.locator('[data-acceso-coordinacion]')
      await expect(tarjeta).toBeVisible({ timeout: 90_000 })
      await expect.poll(() => retenidos).toBeGreaterThan(0)
      await page.waitForTimeout(2_000)
      await expect(hoy.getByRole('link', { name: I.enHoy.darClases, exact: true })).toBeVisible()
      await expect(hoy.locator('p[data-lleno], [data-accesos-grandes], [data-accesos-leyendo]')).toHaveCount(0)
      const antes = (await tarjeta.boundingBox())!.y
      await foto(page, `c518-sin-materias-todavia-${ancho}`)
      const leidas = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/teacher/programs')
      soltar()
      await leidas
      await page.waitForTimeout(2_000)
      expect((await tarjeta.boundingBox())!.y, 'la tarjeta no salta').toBe(antes)
      expect(await page.evaluate(() => sessionStorage.getItem('l37-c518') ?? '')).toBe('')
    })

    test(`C518 · ${ancho} · la coordinación con materia propia sigue viendo sus accesos`, async ({ browser }) => {
      const sql = await sqlPromesa
      await sql`INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units) VALUES (${m.coordDocente}, 'Materia Ficticia de Coordinación', '{}'::jsonb, ${JSON.stringify(UNIDADES)}::jsonb)`
      const page = await pagina(browser, ancho, m.coordDocente)
      await ir(page, '/teacher')
      const hoy = contenido(page)
      await expect(hoy.locator('[data-accesos-grandes]')).toBeVisible({ timeout: 90_000 })
      await expect(hoy.locator('[data-acceso-coordinacion]')).toBeVisible()
      await expect(hoy.getByRole('link', { name: I.enHoy.darClases })).toHaveCount(0)
    })

    test(`C511, C513 y C515 · ${ancho} · la pantalla de la coordinación`, async ({ browser }) => {
      const page = await pagina(browser, ancho, m.coord)
      expect(await ir(page, '/teacher/institucion')).toBe(200)
      const pantalla = contenido(page).locator('[data-coordinacion]')
      await expect(pantalla).toBeVisible({ timeout: 90_000 })
      await expect(pantalla.getByRole('link', { name: /seguimiento de ejemplo/i })).toHaveCount(0)
      await expect(pantalla.getByText(/seguimiento de ejemplo/i)).toHaveCount(0)
      await expect(pantalla.getByRole('heading', { name: 'Grupos del instituto', level: 2 })).toBeVisible()
      await expect(pantalla.getByText(I.coordinacion.quienHaceQue)).toBeVisible()
      await expect(pantalla.getByRole('link', { name: I.coordinacion.misCursos }), 'sin cursos propios no hay enlace').toHaveCount(0)
      expect((await todoLoQueSeLee(page)).match(INSTITUCION_PALABRA), '«institución» en la coordinación').toBeNull()

      const tabla = pantalla.getByRole('table')
      await expect(tabla.getByRole('columnheader', { name: 'Alumnos', exact: true })).toBeVisible()
      await expect(tabla.getByRole('columnheader', { name: 'Tareas', exact: true })).toBeVisible()
      await expect(tabla.getByText('Alumnos activos')).toHaveCount(0)
      const fila = tabla.getByRole('row').filter({ hasText: `Grupo Ficticio A ${ancho}` })
      await expect(fila.getByRole('cell', { name: '1', exact: true }), 'una tarea').toBeVisible()
      await expect(fila.getByRole('cell', { name: '6', exact: true }), 'seis alumnos').toBeVisible()
      const subtitulo = fila.getByText(`Matemática Ficticia ${ancho} · ${m.doc1Nombre}`, { exact: true })
      if (ancho === 390) await expect(subtitulo).toBeVisible()
      else await expect(subtitulo).toBeHidden()

      const invitar = pantalla.getByRole('link', { name: I.invitar.titulo, exact: true })
      await expect(invitar).toBeVisible()
      const bloque = pantalla.locator('[data-invitar-docente]')
      await expect(bloque).not.toBeInViewport()
      await invitar.click()
      await expect(bloque).toBeInViewport()
      await sinDesborde(page)
      await foto(page, `c515-${ancho}`)

      await ir(page, '/cuenta')
      await expect(contenido(page).getByText(I.enCuenta.titulo, { exact: true })).toBeVisible({ timeout: 90_000 })
      expect((await todoLoQueSeLee(page)).match(INSTITUCION_PALABRA), '«institución» en /cuenta').toBeNull()
    })

    test(`C515 · ${ancho} · la coordinación que da clases ve «Mis cursos del instituto» y, sola, no el enlace de invitar`, async ({ browser }) => {
      const page = await pagina(browser, ancho, m.coordDocente)
      await ir(page, '/teacher/institucion')
      const pantalla = contenido(page).locator('[data-coordinacion]')
      const enlace = pantalla.getByRole('link', { name: I.coordinacion.misCursos, exact: true })
      await expect(enlace).toBeVisible({ timeout: 90_000 })
      await expect(pantalla.getByRole('link', { name: I.invitar.titulo, exact: true })).toHaveCount(0)
      await sinDesborde(page)
      await enlace.click()
      await expect(contenido(page).locator('[data-cursos-del-instituto]')).toBeVisible({ timeout: 90_000 })
      expect((await todoLoQueSeLee(page)).match(INSTITUCION_PALABRA), '«institución» en sus cursos').toBeNull()
    })

    test(`C514 · ${ancho} · generar, copiar y revocar una invitación: avisos, hora y foco`, async ({ browser }) => {
      const page = await pagina(browser, ancho, m.coord)
      await ir(page, '/teacher/institucion')
      const pantalla = contenido(page).locator('[data-coordinacion]')
      const generar = pantalla.getByRole('button', { name: I.invitar.boton, exact: true })
      await expect(generar).toBeVisible({ timeout: 90_000 })

      // Falla «Generar link»: el aviso y el foco no queda en body.
      await page.route('**/api/teacher/institucion/invitaciones', (r) => r.fulfill({ status: 500, json: {} }))
      await generar.click()
      await expect(pantalla.getByRole('alert').filter({ hasText: I.invitar.error })).toBeVisible()
      await expect(generar).toBeFocused()
      await page.unroute('**/api/teacher/institucion/invitaciones')

      await generar.click()
      const campo = pantalla.getByLabel(I.invitar.copiar, { exact: true }).and(pantalla.locator('input'))
      await expect(campo).toHaveValue(/\/teacher\/institucion\/unirse\//)
      await romperPortapapeles(page)
      await pantalla.getByRole('button', { name: I.invitar.copiar, exact: true }).click()
      await expect(pantalla.getByText(I.noPudimosCopiar, { exact: true })).toBeVisible()
      await expect(campo).toBeFocused()
      await sinDesborde(page)
      await foto(page, `c514-copiar-${ancho}`)

      const pendientes = pantalla.locator('[data-invitaciones-pendientes]')
      const fila = pendientes.locator('[data-invitacion]')
      await expect(fila).toHaveCount(1)
      await expect(fila).toContainText(/Creada el .+ a las \d{1,2}:\d{2}.*, vence el .+ a las \d{1,2}:\d{2}/)
      console.log(`[L37] C514 ${ancho}: «${(await fila.innerText()).replaceAll('\n', ' | ')}»`)
      await fila.getByRole('button', { name: I.gestion.pendientes.revocar, exact: true }).click()
      const dialogo = page.getByRole('alertdialog')
      await expect(dialogo).toContainText(/creada el .+ a las \d{1,2}:\d{2}/)
      console.log(`[L37] C514 ${ancho} diálogo: «${(await dialogo.getByRole('heading').innerText())}»`)
      await dialogo.getByRole('button', { name: I.gestion.pendientes.revocarDialogo.si, exact: true }).click()
      await expect(dialogo).toHaveCount(0)
      await expect(fila).toHaveCount(0)
      await expect(pendientes.getByRole('heading', { name: I.gestion.pendientes.titulo })).toBeFocused()
      await expect(pendientes.getByText(I.gestion.pendientes.revocarDialogo.listo, { exact: true })).toBeVisible()
      await foto(page, `c514-revocada-${ancho}`)
    })

    test(`C508 y C516 · ${ancho} · quitar a una docente dice lo que pasa, y ella ve por qué en lugar del 404`, async ({ browser }) => {
      const sql = await sqlPromesa
      const page = await pagina(browser, ancho, m.coord)
      await ir(page, '/teacher/institucion')
      const gestion = contenido(page).locator('[data-docentes-de-la-institucion]')
      await expect(gestion).toBeVisible({ timeout: 90_000 })
      await expect(gestion.getByText('Si quitás a un docente, sus grupos siguen siendo suyos; sus cursos del instituto se cierran.', { exact: true })).toBeVisible()
      const quitar = gestion.getByRole('button', { name: I.gestion.docentes.quitarA(m.doc2Nombre), exact: true })
      await quitar.click()
      const dialogo = page.getByRole('alertdialog', { name: `¿Quitar a ${m.doc2Nombre} del instituto?` })
      await expect(dialogo).toContainText('Conserva sus grupos y sus alumnos. Sus cursos del instituto (los que tienen link) se cierran para siempre: los alumnos salen del curso, dejan de compartir su avance y el link deja de servir.')
      await expect(dialogo).not.toContainText('no se borra nada')
      await foto(page, `c508-dialogo-${ancho}`)
      await dialogo.getByRole('button', { name: I.gestion.confirmar.cancelar, exact: true }).click()
      await expect(quitar).toBeFocused()
      expect(await abiertos(sql, m.curso.deDoc2)).toBe(true)
      await quitar.click()
      await dialogo.getByRole('button', { name: I.gestion.confirmar.confirmar, exact: true }).click()
      await expect(quitar).toHaveCount(0)
      await expect.poll(() => abiertos(sql, m.curso.deDoc2)).toBe(false)
      // Sus grupos siguen.
      const [g] = (await sql`SELECT COUNT(*)::int AS n FROM classrooms WHERE teacher_id = ${m.doc2} AND status = 'open'`) as { n: number }[]
      expect(g.n).toBe(1)
      // Y a la que nunca armó un curso, también (solo queda su invitación usada).
      await gestion.getByRole('button', { name: I.gestion.docentes.quitarA(`Docente Prueba AE Invitada ${ancho}`), exact: true }).click()
      await page.getByRole('alertdialog').getByRole('button', { name: I.gestion.confirmar.confirmar, exact: true }).click()
      await expect.poll(async () => ((await sql`SELECT COUNT(*)::int AS n FROM miembros_institucion WHERE user_id = ${m.soloInvitada}`) as { n: number }[])[0].n).toBe(0)

      for (const [quien, userId] of [['con curso', m.doc2], ['solo invitada', m.soloInvitada]] as const) {
        const quitada = await pagina(browser, ancho, userId)
        for (const [ruta, titulo] of [
          ['/teacher/institucion/cursos', C.docente.titulo],
          ['/teacher/institucion/seguimiento', S.titulo],
          [`/teacher/institucion/seguimiento?curso=${m.curso.deDoc2}`, S.titulo],
        ] as const) {
          const estado = await ir(quitada, ruta)
          const donde = `${quien} · ${ruta}`
          expect(estado, donde).toBe(200)
          const c = contenido(quitada)
          await expect(c.getByRole('heading', { level: 1, name: titulo, exact: true }), donde).toBeVisible({ timeout: 90_000 })
          await expect(c.getByText(I.yaNoEsDocente.detalle(m.instituto.nombre), { exact: true }), donde).toBeVisible()
          await expect(quitada, donde).toHaveTitle(new RegExp(titulo))
          expect(await c.innerText(), donde).not.toContain(`Curso Ficticio D ${ancho}`)
          await sinDesborde(quitada)
        }
        await foto(quitada, `c516-quitada-${ancho}`)
        await contenido(quitada).getByRole('link', { name: I.yaNoEsDocente.irACursos, exact: true }).click()
        await quitada.waitForURL(/seccion=alumnos/, { timeout: 60_000 })
      }
      // Quien nunca integró un instituto sigue viendo el 404.
      const ajena = await pagina(browser, ancho, m.ajena)
      // El estado HTTP es 200 igual: el segmento tiene `loading.tsx` y el 404 llega con la respuesta ya empezada.
      for (const ruta of ['/teacher/institucion/cursos', '/teacher/institucion/seguimiento']) {
        await ir(ajena, ruta)
        await expect(ajena.getByText(/no encontr|no existe/i).first(), ruta).toBeVisible({ timeout: 90_000 })
        await expect(ajena.getByText(/Ya no sos docente/), ruta).toHaveCount(0)
        await expect(contenido(ajena).locator('[data-cursos-del-instituto]'), ruta).toHaveCount(0)
      }
    })

    test(`C510, C514 y C516 · ${ancho} · la docente: volver desde el seguimiento, copiar que falla y sus cursos cerrados`, async ({ browser }) => {
      test.setTimeout(240_000)
      const sql = await sqlPromesa
      const page = await pagina(browser, ancho, m.doc1)

      // Seguimiento (el curso A tiene el link por vencer: el «Nuevo link» está en el encabezado).
      await ir(page, `/teacher/institucion/seguimiento?curso=${m.curso.a}`)
      const seg = contenido(page).locator('[data-seguimiento-real]')
      await expect(contenido(page).locator(`[data-seguimiento-del-curso="${m.curso.a}"]`)).toBeVisible({ timeout: 90_000 })
      const volver = seg.getByRole('link', { name: C.docente.titulo, exact: true })
      await expect(volver).toBeVisible()
      expect((await volver.boundingBox())!.y, 'arriba del título').toBeLessThan((await seg.getByRole('heading', { level: 1 }).boundingBox())!.y)
      await seg.locator('[data-nuevo-link]').click()
      await page.getByRole('alertdialog').getByRole('button', { name: C.docente.link.confirmar.si, exact: true }).click()
      await expect(seg.locator('[data-link-nuevo]')).toBeVisible()
      await romperPortapapeles(page)
      await seg.locator('[data-link-nuevo]').getByRole('button', { name: 'Copiar link', exact: true }).click()
      await expect(seg.getByText(I.noPudimosCopiar, { exact: true })).toBeVisible()
      await sinDesborde(page)
      await foto(page, `c516-seguimiento-${ancho}`)
      await volver.click()
      await page.waitForURL(/\/teacher\/institucion\/cursos$/, { timeout: 60_000 })

      // Los cursos.
      await ir(page, '/teacher/institucion/cursos')
      const cursos = contenido(page).locator('[data-cursos-del-instituto]')
      const tarjetaA = cursos.locator(`[data-curso="${m.curso.a}"]`)
      const tarjetaB = cursos.locator(`[data-curso="${m.curso.b}"]`)
      await expect(tarjetaA).toBeVisible({ timeout: 90_000 })
      await expect(cursos.locator('[data-cursos-cerrados]')).toHaveCount(0)
      await tarjetaB.getByRole('button', { name: C.docente.link.nuevo, exact: true }).click()
      await page.getByRole('alertdialog').getByRole('button', { name: C.docente.link.confirmar.si, exact: true }).click()
      await expect(tarjetaB.locator('input[readonly]')).toBeVisible()
      await romperPortapapeles(page)
      await tarjetaB.getByRole('button', { name: C.docente.link.copiar, exact: true }).click()
      await expect(tarjetaB.getByText(I.noPudimosCopiar, { exact: true })).toBeVisible()
      await expect(tarjetaB.locator('input[readonly]')).toBeFocused()
      await sinDesborde(page)
      await foto(page, `c514-curso-${ancho}`)

      const cerrar = async (tarjeta: typeof tarjetaA) => {
        await tarjeta.getByRole('button', { name: C.docente.cerrar.boton, exact: true }).click()
        const d = page.getByRole('alertdialog')
        await d.getByRole('button', { name: C.docente.cerrar.confirmar, exact: true }).click()
        await expect(d).toHaveCount(0)
        await expect(tarjeta).toHaveCount(0)
      }
      await cerrar(tarjetaA)
      expect(await focoEnElBody(page), 'foco en body').toBe(false)
      await expect(cursos.getByRole('heading', { name: m.curso.b_nombre, exact: true })).toBeFocused()
      const plegada = cursos.locator('[data-cursos-cerrados]')
      await expect(plegada.locator('summary')).toHaveText('Cerrados (1)')
      await expect(plegada).not.toHaveAttribute('open', '')
      await expect(plegada.locator('[data-curso-cerrado]')).toBeHidden()
      await plegada.locator('summary').click()
      await expect(plegada.locator(`[data-curso-cerrado="${m.curso.a}"]`)).toContainText('lo cerraste vos.')
      await foto(page, `c510-vos-${ancho}`)
      await cerrar(tarjetaB)
      await expect(cursos.getByRole('heading', { name: C.docente.crear.titulo, exact: true })).toBeFocused()
      await expect(cursos.getByText(C.docente.cerrados.sinAbiertos.titulo, { exact: true })).toBeVisible()
      await expect(cursos.getByText(C.docente.vacio.titulo)).toHaveCount(0)
      await expect(plegada.locator('summary')).toHaveText('Cerrados (2)')

      // Al volver a entrar: siguen ahí y, sin motivo seguro, solo la fecha.
      await page.reload()
      await expect(plegada.locator('summary')).toHaveText('Cerrados (2)', { timeout: 90_000 })
      await expect(cursos.getByText(C.docente.vacio.titulo)).toHaveCount(0)
      await plegada.locator('summary').click()
      const fila = plegada.locator(`[data-curso-cerrado="${m.curso.a}"]`)
      await expect(fila).toContainText(/Cerrado el \d{1,2} de \p{L}+( de \d{4})?\./u)
      await expect(fila).not.toContainText('cerraste')
      await sinDesborde(page)
      await foto(page, `c510-recargado-${ancho}`)
      expect(await abiertos(sql, m.curso.a)).toBe(false)
    })

    test(`C453 · ${ancho} · tras confirmar «Nuevo link» con el servidor lento, el foco llega al link`, async ({ browser }) => {
      const sql = await sqlPromesa
      const id = await cursoSembrado(sql, m.instituto.id, m.doc1, m.programas[1].id, `Curso Ficticio F ${ancho} ${SUFIJO}`)
      const page = await pagina(browser, ancho, m.doc1)
      // Fijo, para que no dependa de la red: la respuesta llega después de que el diálogo se desmontó.
      await page.route(`**/api/teacher/institucion/cursos/${id}`, async (r) => {
        await new Promise((listo) => setTimeout(listo, 800))
        await r.continue()
      })
      await ir(page, '/teacher/institucion/cursos')
      const tarjeta = contenido(page).locator(`[data-curso="${id}"]`)
      await tarjeta.getByRole('button', { name: C.docente.link.nuevo, exact: true }).click({ timeout: 90_000 })
      await page.getByRole('alertdialog').getByRole('button', { name: C.docente.link.confirmar.si, exact: true }).click()
      await expect(tarjeta.locator('input[readonly]')).toBeVisible()
      await expect(tarjeta.locator('input[readonly]')).toBeFocused({ timeout: 5_000 })
    })

    test(`C509 y C510 · ${ancho} · el admin ve cuántos cursos se cierran al desasignar y al archivar; la docente ve el motivo`, async ({ browser }) => {
      test.setTimeout(240_000)
      const sql = await sqlPromesa
      // Dos cursos abiertos nuevos sobre el programa Uno (propio de esta corrida); la cuenta no depende de los casos anteriores.
      await sql`UPDATE cursos_institucion SET cerrado_el = NOW() - INTERVAL '1 hour' WHERE programa_compartido_id = ${m.programas[0].id} AND cerrado_el IS NULL`
      const x = await cursoSembrado(sql, m.instituto.id, m.doc1, m.programas[0].id, `Curso Ficticio X ${ancho} ${SUFIJO}`)
      const y = await cursoSembrado(sql, m.instituto.id, m.doc1, m.programas[0].id, `Curso Ficticio Y ${ancho} ${SUFIJO}`)
      const admin = await pagina(browser, ancho, ADMIN_ID)

      expect(await ir(admin, `/admin/instituciones/${m.instituto.id}`), 'el admin de staging entra (ADMIN_EMAILS)').toBe(200)
      const casilla = admin.locator('label').filter({ hasText: m.programas[0].nombre }).getByRole('checkbox')
      await expect(casilla).toBeChecked({ timeout: 90_000 })
      await casilla.uncheck()
      await admin.getByRole('button', { name: ADMIN_INSTITUCIONES.asignar.guardar, exact: true }).click()
      const dialogo = admin.getByRole('alertdialog')
      await expect(dialogo).toContainText('Los 2 cursos del instituto armados sobre este programa se cierran para siempre: sus alumnos salen y dejan de compartir. Volver a asignarlo no los reabre.')
      await foto(admin, `c509-desasignar-${ancho}`)
      await dialogo.getByRole('button', { name: ADMIN_INSTITUCIONES.confirmar.cancelar, exact: true }).click()
      expect(await abiertos(sql, x)).toBe(true)

      await ir(admin, `/admin/programas/${m.programas[0].slug}`)
      const archivar = admin.getByRole('button', { name: PROGRAMAS_ADMIN.estado.archivar, exact: true })
      await expect(archivar).toBeVisible({ timeout: 90_000 })
      await archivar.click()
      await expect(dialogo).toContainText('Los 2 cursos del instituto armados sobre este programa se cierran para siempre: sus alumnos salen y dejan de compartir. Publicarlo de nuevo no los reabre.')
      await sinDesborde(admin)
      await foto(admin, `c509-archivar-${ancho}`)
      await dialogo.getByRole('button', { name: PROGRAMAS_ADMIN.estado.archivarConfirmar, exact: true }).click()
      await expect.poll(async () => [await abiertos(sql, x), await abiertos(sql, y)], { timeout: 60_000 }).toEqual([false, false])

      const docente = await pagina(browser, ancho, m.doc1)
      await ir(docente, '/teacher/institucion/cursos')
      const plegada = contenido(docente).locator('[data-cursos-cerrados]')
      await expect(plegada).toBeVisible({ timeout: 90_000 })
      await plegada.locator('summary').click()
      for (const id of [x, y]) await expect(plegada.locator(`[data-curso-cerrado="${id}"]`)).toContainText('se archivó el programa.')
      await foto(docente, `c510-archivo-${ancho}`)
    })

    test(`C516 · ${ancho} · la invitación sin sesión dice qué es`, async ({ browser }) => {
      const page = await pagina(browser, ancho)
      await ir(page, '/sign-in?callbackUrl=/teacher/institucion/unirse/x')
      await expect(page.getByText(I.unirse.sinSesion, { exact: true })).toBeVisible({ timeout: 90_000 })
      expect((await todoLoQueSeLee(page)).match(INSTITUCION_PALABRA)).toBeNull()
      await sinDesborde(page)
      await foto(page, `c516-sin-sesion-${ancho}`)
      // Desde el link de invitación mismo.
      await ir(page, `/teacher/institucion/unirse/${randomBytes(32).toString('base64url')}`)
      console.log(`[L37] C516 ${ancho}: el link sin sesión termina en ${new URL(page.url()).pathname}${new URL(page.url()).search.slice(0, 40)}`)
      await expect(page.getByText(I.unirse.sinSesion, { exact: true })).toBeVisible({ timeout: 90_000 })
      // Otro destino no lo muestra.
      await ir(page, '/sign-in?callbackUrl=/teacher')
      await expect(page.getByText(I.unirse.sinSesion, { exact: true })).toHaveCount(0)
    })
  })
}
