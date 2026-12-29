import { createHash, randomBytes } from 'node:crypto'
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { BASE } from './base'
import { CONSENTIMIENTO_CURSO_VERSION_TOTALES } from '../lib/cursos-institucion'
import { AREA_DE_LA_MATERIA, CURSOS_INSTITUTO, INSTITUCION, MATERIA_DEL_INSTITUTO, MIS_MATERIAS } from '../lib/textos'

/**
 * L51 (L48 en el navegador): C616, C615 y C619, a 390 y 1280. Sin IA: todo sembrado por SQL y las rutas de IA cortadas. Datos
 * ficticios `eqa-l51-`, un juego por ancho, borrados al final. Exige las llaves institucionales y el piloto vigente
 * (MAESTRIA_PILOTO_GRATIS_HASTA sin poner o futura). C619 solo corre con E2E_TOTALES_LINK=1, para un servidor levantado con
 * MAESTRIA_COORDINACION_TOTALES_LINK=1.
 *
 *   E2E_BASE=http://localhost:3100 E2E_TOTALES_LINK=1 npx playwright test e2e/l51.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PREFIJO = 'eqa-l51-'
const SUFIJO = Date.now().toString(36)
const ANCHOS = [390, 1280] as const
const IA = /\/api\/(generate-quiz|explain-error|curriculum\/parse-program|autodidacta\/[^/]+\/trabajo-practico|quiz\/grade|quiz\/pista|teacher\/programs\/extract)/
const UNIDADES = [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema uno' }] }]
/** Con área guardada, el detalle de una materia ofrece «Cambiar» y el chip de cada unidad. */
const PERFIL = { area: 'matematica', areaConfianza: 1, areaOrigen: 'manual' }

const sqlPromesa = sqlDeStaging()
type Sql = Awaited<typeof sqlPromesa>

async function limpiar(sql: Sql) {
  const ids = `${PREFIJO}%`
  const inst = ((await sql`SELECT id FROM instituciones WHERE slug LIKE ${ids}`) as { id: number }[]).map((x) => Number(x.id))
  await sql`UPDATE teacher_programs SET curso_id = NULL, compartir_con_profe = FALSE WHERE user_id LIKE ${ids} AND curso_id IS NOT NULL`
  await sql`DELETE FROM autodidacta_resultados WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM classrooms WHERE teacher_id LIKE ${ids}`
  await sql`DELETE FROM cursos_institucion WHERE institucion_id = ANY(${inst}::int[])`
  await sql`DELETE FROM teacher_programs WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM miembros_institucion WHERE institucion_id = ANY(${inst}::int[])`
  await sql`DELETE FROM programas_compartidos WHERE creado_por LIKE ${ids}`
  await sql`DELETE FROM instituciones WHERE slug LIKE ${ids}`
  await sql`DELETE FROM users WHERE id LIKE ${ids}`
}

async function persona(sql: Sql, id: string, nombre: string, rol: 'DOCENTE' | 'ALUMNO') {
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${id}, ${`stg-${id}@staging.invalid`}, ${nombre}, ${rol}, true, ${rol === 'DOCENTE' ? 'curso' : null}, NOW(), NOW())`
}

/** Un instituto con coordinación, docente y un curso con link abierto. */
async function instituto(sql: Sql, caso: string) {
  const p = `${PREFIJO}${SUFIJO}-${caso}`
  const docente = `${p}-doc`
  const coord = `${p}-coord`
  await persona(sql, docente, 'Docente Ficticia L51', 'DOCENTE')
  await persona(sql, coord, 'Coordinación Ficticia L51', 'DOCENTE')
  const [inst] = (await sql`INSERT INTO instituciones (nombre, slug, creada_por) VALUES (${`Instituto Ficticio L51 ${caso} ${SUFIJO}`}, ${p}, ${coord}) RETURNING id`) as { id: number }[]
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${inst.id}, ${coord}, 'coordinacion'), (${inst.id}, ${docente}, 'docente')`
  const [prog] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el, institucion_id)
    VALUES (${`l51${caso}${SUFIJO}`.slice(0, 15)}, ${`Programa Ficticio L51 ${caso} ${SUFIJO}`}, 'Carrera Ficticia', 1, 'Superior', ${JSON.stringify(UNIDADES)}::jsonb, 'publicado', ${coord}, NOW(), ${inst.id}) RETURNING id
  `) as { id: number }[]
  const token = createHash('sha256').update(randomBytes(32)).digest('hex')
  const nombreCurso = `Curso Ficticio L51 ${caso} ${SUFIJO}`
  const [curso] = (await sql`INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre, token_hash, vence_el)
    VALUES (${inst.id}, ${docente}, ${prog.id}, ${nombreCurso}, ${token}, NOW() + INTERVAL '60 days') RETURNING id`) as { id: number }[]
  return { p, docente, coord, programaId: Number(prog.id), cursoId: Number(curso.id), nombreCurso }
}

/** La materia de la docente; con `programaId`, la del curso del instituto. */
async function materiaDeLaDocente(sql: Sql, docente: string, nombre: string, programaId: number | null) {
  const [tp] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, programa_compartido_id)
    VALUES (${docente}, ${nombre}, 'book-open', 'teal', ${JSON.stringify(PERFIL)}::jsonb, ${JSON.stringify(UNIDADES)}::jsonb, 'Superior', 'manual', 'active', ${programaId})
    RETURNING id`) as { id: number }[]
  return Number(tp.id)
}

/** Alumnas sumadas al curso, cada una con su materia personal. Sin decidir nada sobre la casilla. */
async function alumnasDelCurso(sql: Sql, curso: Awaited<ReturnType<typeof instituto>>, cuantas: number) {
  const alumnas: { id: string; materia: number }[] = []
  for (let n = 1; n <= cuantas; n++) {
    const id = `${curso.p}-a${n}`
    await persona(sql, id, `Alumna Ficticia ${n}`, 'ALUMNO')
    const [m] = (await sql`
      INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal, programa_compartido_id, curso_id, created_at, updated_at)
      VALUES (${id}, ${`Materia Ficticia del curso ${n}`}, 'book-open', 'teal', '{}'::jsonb, ${JSON.stringify(UNIDADES)}::jsonb, 'Superior', 'upload', 'active', TRUE, ${curso.programaId}, ${curso.cursoId}, NOW(), NOW())
      RETURNING id`) as { id: number }[]
    alumnas.push({ id, materia: Number(m.id) })
  }
  return alumnas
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

test.beforeAll(async () => limpiar(await sqlPromesa))
test.afterEach(async () => {
  for (const ctx of contextos.splice(0)) await ctx.close()
})
test.afterAll(async () => {
  const sql = await sqlPromesa
  await limpiar(sql)
  const ids = `${PREFIJO}%`
  const [q] = (await sql`
    SELECT (SELECT COUNT(*) FROM users WHERE id LIKE ${ids})::int + (SELECT COUNT(*) FROM instituciones WHERE slug LIKE ${ids})::int
         + (SELECT COUNT(*) FROM teacher_programs WHERE user_id LIKE ${ids})::int AS n`) as { n: number }[]
  expect(q.n).toBe(0)
})

for (const ancho of ANCHOS) {
  test(`C616 · ${ancho}: la materia del instituto no deja cambiar el área ni el carácter; la propia sí`, async ({ browser }) => {
    test.setTimeout(300_000)
    const sql = await sqlPromesa
    const curso = await instituto(sql, `m${ancho}`)
    const delInstituto = await materiaDeLaDocente(sql, curso.docente, `Materia Instituto ${ancho}`, curso.programaId)
    const propia = await materiaDeLaDocente(sql, curso.docente, `Materia Propia ${ancho}`, null)
    const page = await entrar(browser, ancho, curso.docente)

    for (const [materiaId, veces] of [[propia, 1], [delInstituto, 0]]) {
      await ir(page, '/teacher?seccion=materias')
      await contenido(page).locator(`[data-materia-id="${materiaId}"]`).getByRole('button', { name: /^Ver el detalle de/ }).press('Enter')
      const detalle = page.getByRole('dialog')
      // El temario está en las dos: el detalle ya cargó. «Eliminar materia», solo en la propia (L51, J3).
      await expect(detalle.getByText('Tema uno', { exact: true })).toBeVisible()
      await expect(detalle.getByRole('button', { name: MIS_MATERIAS.eliminarMateria, exact: true })).toHaveCount(veces)
      await expect(detalle.getByRole('button', { name: AREA_DE_LA_MATERIA.cambiarArea, exact: true })).toHaveCount(veces)
      await expect(detalle.locator('[data-caracter]')).toHaveCount(veces)
      await page.keyboard.press('Escape')
    }

    for (const data of [{ area: 'educacion' }, { unidadId: 'u1', caracter: 'conceptual' }]) {
      const res = await page.request.patch(`/api/teacher/programs/${delInstituto}/area`, { data })
      expect(res.status()).toBe(403)
      expect((await res.json()).error).toBe(MATERIA_DEL_INSTITUTO.noSeEdita)
    }
    const [m] = (await sql`SELECT pedagogy_profile->>'area' AS area FROM teacher_programs WHERE id = ${delInstituto}`) as { area: string }[]
    expect(m.area).toBe(PERFIL.area)
    expect((await page.request.patch(`/api/teacher/programs/${propia}/area`, { data: { area: 'educacion' } })).status()).toBe(200)
  })

  test(`C615 · ${ancho}: con la casilla marcada no dice «Todavía no compartís nada» ni ofrece ir a verla`, async ({ browser }) => {
    test.setTimeout(300_000)
    const curso = await instituto(await sqlPromesa, `c${ancho}`)
    const [alumna] = await alumnasDelCurso(await sqlPromesa, curso, 1)
    const page = await entrar(browser, ancho, alumna.id)
    await ir(page, `/autodidacta/${alumna.materia}`)
    const tarjeta = contenido(page).locator('[data-compartir-con-el-docente]')
    const { recienSumada, casilla } = CURSOS_INSTITUTO.consentimiento
    await expect(tarjeta.getByText(recienSumada.titulo(curso.nombreCurso), { exact: true })).toBeVisible()
    await expect(tarjeta.getByText(recienSumada.detalle, { exact: true })).toBeVisible()
    await expect(tarjeta.getByText(recienSumada.ancla, { exact: true })).toBeVisible()

    const marca = tarjeta.getByRole('checkbox', { name: casilla, exact: true })
    // Controlada: se marca recién cuando el servidor contesta.
    await marca.click()
    await expect(marca).toBeChecked()
    await expect(marca).toBeEnabled()
    await expect(tarjeta.getByText(recienSumada.detalle, { exact: true })).toHaveCount(0)
    await expect(tarjeta.getByText(recienSumada.ancla, { exact: true })).toHaveCount(0)
  })

  test(`C619 · ${ancho}: los rótulos de los totales con 5 que aceptaron`, async ({ browser }) => {
    test.skip(process.env.E2E_TOTALES_LINK !== '1', 'Pide un servidor con MAESTRIA_COORDINACION_TOTALES_LINK=1 y E2E_TOTALES_LINK=1.')
    test.setTimeout(300_000)
    const sql = await sqlPromesa
    const curso = await instituto(sql, `t${ancho}`)
    const alumnas = await alumnasDelCurso(sql, curso, 5)
    for (const { id, materia } of alumnas) {
      await sql`UPDATE teacher_programs SET compartir_con_profe = TRUE, compartido_en = NOW(), consentimiento_version = ${CONSENTIMIENTO_CURSO_VERSION_TOTALES} WHERE id = ${materia}`
      await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema) VALUES (${id}, ${materia}, 'practica', '[{"tema":"Tema uno","correctas":1,"total":5}]'::jsonb)`
    }
    const t = INSTITUCION.coordinacion.totalesDeLink
    const page = await entrar(browser, ancho, curso.coord)
    const totales = contenido(page).locator('[data-totales-de-link]')
    const valorDe = (rotulo: string) => totales.locator('dt', { hasText: rotulo }).locator('xpath=following-sibling::dd')

    // Sin notas todavía: el promedio dice por qué no se muestra.
    await ir(page, '/teacher/institucion')
    await expect(totales.getByRole('heading', { name: t.titulo, exact: true })).toBeVisible()
    await expect(valorDe(t.alumnos)).toHaveText('5')
    await expect(valorDe(t.practicas)).toHaveText('5')
    await expect(valorDe(t.promedio)).toHaveText(t.sinDato)

    await sql`UPDATE autodidacta_resultados SET nota = 6.8 WHERE user_id LIKE ${`${curso.p}-%`}`
    await ir(page, '/teacher/institucion')
    await expect(valorDe(t.promedio)).toHaveText(t.nota('6,8'))
  })
}
