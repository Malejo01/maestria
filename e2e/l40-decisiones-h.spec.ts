import { createHash, randomBytes } from 'node:crypto'
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { BASE } from './base'
import { CONSENTIMIENTO_CURSO_VERSION_TOTALES } from '../lib/cursos-institucion'
import { CURSOS_INSTITUTO, INSTITUCION, PAGAR, PLAN, SALUD } from '../lib/textos'

/**
 * L40 · Las decisiones H1 a H5 (docs/tandas/tanda-l40-decisiones-h-2026-12-28.md), a 390 y 1280. Sin IA: todo sembrado por SQL
 * y las rutas de IA cortadas. H5 solo se prueba APAGADA (el servidor no tiene MAESTRIA_COORDINACION_TOTALES_LINK); con E2E_TOTALES_LINK=1 ese caso se saltea.
 *
 * Datos ficticios `eqa-l40e2e-` / `stg-eqa-…@staging.invalid`, un juego por ancho; se borran en el `afterAll` y se comprueba que
 * no queda nada. El admin es `stg-admin-qa` y solo mira. Exige las llaves institucionales.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l40-decisiones-h.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PREFIJO = 'eqa-l40e2e-'
const SUFIJO = Date.now().toString(36)
const ADMIN_ID = process.env.BV_ADMIN_ID ?? 'stg-admin-qa'
const ANCHOS = [390, 1280] as const
const IA = /\/api\/(generate-quiz|explain-error|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade|quiz\/pista|teacher\/programs\/extract)/
const UNIDADES = [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema uno' }] }]
const ENLACE_DEL_PASE = 'a[href*="plan=pase_alumno"]'

const sqlPromesa = sqlDeStaging()
type Sql = Awaited<typeof sqlPromesa>

const hash = () => createHash('sha256').update(randomBytes(32)).digest('hex')
const diaAR = (dias: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(Date.now() + dias * 86_400_000))

async function limpiar(sql: Sql) {
  const ids = `${PREFIJO}%`
  const inst = (await sql`SELECT id FROM instituciones WHERE slug LIKE ${ids}`).map((f) => Number((f as { id: number }).id))
  await sql`UPDATE teacher_programs SET curso_id = NULL, compartir_con_profe = FALSE WHERE user_id LIKE ${ids} AND curso_id IS NOT NULL`
  await sql`DELETE FROM autodidacta_resultados WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM autodidacta_usos WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM pagos WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM teacher_quizzes WHERE user_id LIKE ${ids}`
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

async function materiaPersonal(sql: Sql, userId: string, nombre: string, fecha: string) {
  const [f] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal, fecha_examen, created_at, updated_at)
    VALUES (${userId}, ${nombre}, 'book-open', 'teal', '{}'::jsonb, ${JSON.stringify(UNIDADES)}::jsonb, 'Superior', 'upload', 'active', TRUE, ${fecha}::date, NOW(), NOW())
    RETURNING id`) as { id: number }[]
  return Number(f.id)
}

/** Las dos prácticas gratis usadas y una con resultado (para que se dibuje «Para hoy»). Nunca 'diagnostico' a mano (CS2). */
async function sinCupo(sql: Sql, userId: string, materiaId: number, conResultado: boolean) {
  await sql`INSERT INTO autodidacta_usos (user_id, program_id, tipo) VALUES (${userId}, ${materiaId}, 'practica'), (${userId}, ${materiaId}, 'practica')`
  if (conResultado) {
    const por = JSON.stringify([{ tema: 'Tema uno', correctas: 1, total: 5 }])
    await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${userId}, ${materiaId}, 'practica', ${por}::jsonb, NOW() - INTERVAL '1 day')`
  }
}

async function programaDeInstituto(sql: Sql, p: string, instId: number, coord: string, w: number) {
  const nombre = `Programa Ficticio L40 ${w} ${SUFIJO}`
  const [f] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el, institucion_id)
    VALUES (${`l40${w}${p.slice(-1)}${SUFIJO}`.slice(0, 15)}, ${nombre}, 'Carrera Ficticia', 1, 'Superior', ${JSON.stringify(UNIDADES)}::jsonb, 'publicado', ${coord}, NOW(), ${instId}) RETURNING id
  `) as { id: number }[]
  return { id: Number(f.id), nombre }
}

async function instituto(sql: Sql, p: string, w: number, coord: string, docente: string) {
  const [i] = (await sql`INSERT INTO instituciones (nombre, slug, creada_por) VALUES (${`Instituto Prueba L40 ${w} ${SUFIJO}`}, ${p}, ${coord}) RETURNING id`) as { id: number }[]
  const id = Number(i.id)
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${id}, ${coord}, 'coordinacion'), (${id}, ${docente}, 'docente')`
  const programa = await programaDeInstituto(sql, p, id, coord, w)
  const nombreCurso = `Curso Ficticio L40 ${w} ${SUFIJO}`
  const [c] = (await sql`
    INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre, token_hash, vence_el)
    VALUES (${id}, ${docente}, ${programa.id}, ${nombreCurso}, ${hash()}, NOW() + INTERVAL '60 days') RETURNING id
  `) as { id: number }[]
  return { id, programa, cursoId: Number(c.id), nombreCurso }
}

async function grupoConTarea(sql: Sql, docente: string, materia: { nombre: string; programaId: number | null }, grupo: string, alumnos: string[]) {
  const [tp] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units, nivel, programa_compartido_id)
    VALUES (${docente}, ${materia.nombre}, '{}'::jsonb, ${JSON.stringify(UNIDADES)}::jsonb, 'Superior', ${materia.programaId}) RETURNING id`) as { id: number }[]
  const [g] = (await sql`INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
    VALUES (${docente}, ${tp.id}, ${grupo}, ${randomBytes(4).toString('hex').slice(0, 6).toUpperCase()}, 'open') RETURNING id`) as { id: number }[]
  const titulo = `Tarea Ficticia de ${grupo}`
  const [q] = (await sql`INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
    VALUES (${docente}, ${tp.id}, ${titulo}, ${materia.nombre}, 'teorico', 'saved', '[]', 1, '[]', NOW(), NOW()) RETURNING id`) as { id: number }[]
  await sql`INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id) VALUES (${g.id}, ${q.id})`
  for (const al of alumnos) {
    await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status) VALUES (${g.id}, ${al}, 'Alumna Prueba AE', true, 'active')`
  }
  return { materiaId: Number(tp.id), grupoId: Number(g.id), titulo }
}

const contextos: BrowserContext[] = []

async function pagina(browser: Browser, ancho: number, userId: string) {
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
  const respuesta = await page.goto(ruta, { timeout: 120_000 })
  await esperarHidratacion(page)
  return respuesta?.status()
}

const sinDesborde = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'scroll horizontal').toBeLessThanOrEqual(0)

let ultimoUsoDeIa = 0

test.beforeAll(async () => {
  const sql = await sqlPromesa
  await limpiar(sql)
  const [u] = (await sql`SELECT COALESCE(MAX(id), 0)::int AS max FROM ai_usage_log`) as { max: number }[]
  ultimoUsoDeIa = u.max
})

test.afterAll(async () => {
  for (const c of contextos) await c.close().catch(() => {})
  const sql = await sqlPromesa
  const ids = `${PREFIJO}%`
  const [ia] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE id > ${ultimoUsoDeIa} AND user_id LIKE ${ids}`) as { n: number }[]
  await limpiar(sql)
  const [q] = (await sql`
    SELECT (SELECT COUNT(*) FROM users WHERE id LIKE ${ids})::int
         + (SELECT COUNT(*) FROM instituciones WHERE slug LIKE ${ids})::int
         + (SELECT COUNT(*) FROM programas_compartidos WHERE creado_por LIKE ${ids})::int
         + (SELECT COUNT(*) FROM teacher_programs WHERE user_id LIKE ${ids})::int
         + (SELECT COUNT(*) FROM classrooms WHERE teacher_id LIKE ${ids})::int
         + (SELECT COUNT(*) FROM pagos WHERE user_id LIKE ${ids})::int AS n
  `) as { n: number }[]
  console.log(`[L40] filas ${PREFIJO} que quedan: ${q.n}; usos de IA de estos datos: ${ia.n}`)
  expect(q.n, 'no quedan filas de prueba').toBe(0)
  expect(ia.n, 'sin IA').toBe(0)
})

for (const ancho of ANCHOS) {
  test.describe(`L40 a ${ancho}`, () => {
    const p = `${PREFIJO}${SUFIJO}-${ancho}`

    test(`H1 y H2 · ${ancho} · el pase se ofrece el día del examen y no al día siguiente`, async ({ browser }) => {
      test.setTimeout(240_000)
      const sql = await sqlPromesa
      const alu = `${p}-pase`
      await persona(sql, alu, `Alumna Prueba AE Pase ${ancho}`, 'ALUMNO')
      const casos = [] as { id: number; nombre: string; hoy: boolean; conResultado: boolean }[]
      for (const [dias, hoy] of [[0, true], [-1, false]] as const) {
        for (const conResultado of [false, true]) {
          const nombre = `${PREFIJO}Examen ${hoy ? 'hoy' : 'ayer'} ${conResultado ? 'con' : 'sin'} resultados ${ancho}`
          const id = await materiaPersonal(sql, alu, nombre, diaAR(dias))
          await sinCupo(sql, alu, id, conResultado)
          casos.push({ id, nombre, hoy, conResultado })
        }
      }
      const page = await pagina(browser, ancho, alu)
      const fallas: string[] = []
      for (const c of casos) {
        await ir(page, `/autodidacta/${c.id}`)
        const hoja = contenido(page).locator('[data-materia-autodidacta]')
        await expect(hoja.getByRole('heading', { name: c.nombre, level: 1 })).toBeVisible()
        if (c.hoy) {
          await expect.soft(hoja.locator(ENLACE_DEL_PASE).first(), `${c.nombre}: se ofrece el pase`).toBeVisible()
        } else {
          await page.waitForTimeout(1_500) // que termine de dibujarse todo antes de afirmar una ausencia
          const enlaces = await hoja.locator(ENLACE_DEL_PASE).count()
          const texto = await hoja.innerText()
          if (enlaces > 0 || /sacar el pase/i.test(texto)) fallas.push(`${c.nombre}: ${enlaces} enlaces al pase`)
        }
        console.log(`[L40] H1/H2 ${ancho} ${c.nombre}: enlaces=${await hoja.locator(ENLACE_DEL_PASE).count()}, para-hoy=${await hoja.locator('[data-para-hoy]').count()}`)
        await sinDesborde(page)
      }
      // La lista: nunca ofrece el pase de una materia con el examen pasado.
      await ir(page, '/autodidacta')
      await expect(contenido(page).getByText(casos[0].nombre).first()).toBeVisible()
      for (const c of casos.filter((x) => !x.hoy)) {
        await expect(contenido(page).locator(`a[href*="plan=pase_alumno"][href*="materia=${c.id}"]`)).toHaveCount(0)
      }
      expect(fallas).toEqual([])
    })

    test(`H4 · ${ancho} · la docente vencida usa su curso del instituto y en lo suyo ve el plan`, async ({ browser }) => {
      test.setTimeout(240_000)
      const sql = await sqlPromesa
      const q = `${p}-h4`
      const docente = `${q}-doc`
      const coord = `${q}-coord`
      await persona(sql, docente, `Docente Prueba AE L40 ${ancho}`, 'DOCENTE')
      await persona(sql, coord, `Coordinación Prueba AE L40 ${ancho}`, 'DOCENTE')
      const inst = await instituto(sql, q, ancho, coord, docente)
      const alumnas = [1, 2, 3].map((n) => `${q}-al${n}`)
      for (const [n, al] of alumnas.entries()) await persona(sql, al, `Alumna Prueba AE ${n + 1}`, 'ALUMNO')
      const delCurso = await grupoConTarea(sql, docente, { nombre: inst.programa.nombre, programaId: inst.programa.id }, `Grupo del curso ${ancho}`, [alumnas[0]])
      // Dos cursos propios con alumnos: pasan el gratis (uno solo) y con la prueba terminada queda vencida.
      const propioA = await grupoConTarea(sql, docente, { nombre: `Materia Propia A ${ancho}`, programaId: null }, `Grupo propio A ${ancho}`, [alumnas[1]])
      await grupoConTarea(sql, docente, { nombre: `Materia Propia B ${ancho}`, programaId: null }, `Grupo propio B ${ancho}`, [alumnas[2]])
      await sql`UPDATE users SET plan_nivel = 0, prueba_iniciada_el = NOW() - INTERVAL '60 days', plan_vence_el = NOW() - INTERVAL '30 days' WHERE id = ${docente}`

      const page = await pagina(browser, ancho, docente)

      // En lo suyo, sí: el panel dice que terminó la prueba y aclara lo del instituto.
      await ir(page, '/teacher')
      await expect(contenido(page).getByRole('heading', { name: PLAN.vencimiento.tituloPrueba, exact: true })).toBeVisible()
      await expect(contenido(page).getByText(PLAN.vencimiento.cursosDelInstituto)).toBeVisible()

      // En el grupo del curso, no.
      expect(await ir(page, `/teacher/grupos/${delCurso.grupoId}`)).toBe(200)
      await expect(contenido(page).getByRole('heading', { level: 1 }).first()).toBeVisible()
      // La primera pestaña y la de las tareas (lo del curso se abre), sin el bloqueo.
      for (const pestana of ['', 'tareas']) {
        if (pestana) await ir(page, `/teacher/grupos/${delCurso.grupoId}?pestaña=${pestana}`)
        if (pestana) await expect(contenido(page).getByText(delCurso.titulo).first()).toBeVisible()
        await expect(contenido(page).getByRole('button', { name: 'Mandar tarea', exact: true })).toBeEnabled()
        await page.waitForTimeout(1_500) // el plan llega después de la pantalla
        await expect(contenido(page).getByText(PLAN.vencimiento.tituloPrueba)).toHaveCount(0)
        await expect(contenido(page).getByText(PLAN.vencimiento.tituloPlan)).toHaveCount(0)
        await sinDesborde(page)
      }

      // Los guardas del servidor (sin IA): el diagnóstico del grupo y guardar una tarea.
      const diag = async (grupo: number) => (await page.request.post('/api/teacher/diagnosticos', { data: { grupo, modo: 'integral' } })).status()
      const guardar = async (materiaId: number) =>
        (
          await page.request.post('/api/teacher/quizzes', {
            data: {
              teacherProgramId: materiaId,
              title: `Tarea nueva ${PREFIJO}`,
              subjectName: 'Materia',
              selectedTopics: [{ id: 't1', name: 'Tema uno' }],
              questions: [{ id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Tema uno', question: '¿Cuánto es 2 + 2?', options: ['4', '5', '6', '7'], correctAnswer: 0, explanation: '2 + 2 = 4.' }],
            },
          })
        ).status()
      expect(await diag(propioA.grupoId), 'diagnóstico en un grupo propio').toBe(402)
      expect(await guardar(propioA.materiaId), 'guardar en una materia propia').toBe(402)
      expect(await diag(delCurso.grupoId), 'diagnóstico en el grupo del curso').toBe(200)
      expect(await guardar(delCurso.materiaId), 'guardar en la materia del curso').toBe(200)
    })

    test(`H5 apagada · ${ancho} · la casilla dice lo de hoy y la coordinación no ve totales`, async ({ browser }) => {
      test.skip(process.env.E2E_TOTALES_LINK === '1', 'El servidor tiene MAESTRIA_COORDINACION_TOTALES_LINK=1: lo prendido se prueba en l51.spec.ts.')
      test.setTimeout(240_000)
      const sql = await sqlPromesa
      const q = `${p}-h5`
      const docente = `${q}-doc`
      const coord = `${q}-coord`
      const docenteNombre = `Docente Prueba AE Cinco ${ancho}`
      await persona(sql, docente, docenteNombre, 'DOCENTE')
      await persona(sql, coord, `Coordinación Prueba AE Cinco ${ancho}`, 'DOCENTE')
      const inst = await instituto(sql, q, ancho, coord, docente)
      // Cinco que comparten sobre el texto con totales y con práctica: con la variable prendida habría algo que mostrar.
      const alumnas: { id: string; materia: number }[] = []
      for (let n = 1; n <= 5; n++) {
        const id = `${q}-al${n}`
        await persona(sql, id, `Alumna Prueba AE ${n}`, 'ALUMNO')
        const materia = await materiaPersonal(sql, id, `${PREFIJO}Materia del curso ${ancho}`, diaAR(20))
        await sql`UPDATE teacher_programs SET programa_compartido_id = ${inst.programa.id}, curso_id = ${inst.cursoId} WHERE id = ${materia}`
        await sql`UPDATE teacher_programs SET compartir_con_profe = TRUE, compartido_en = NOW(), consentimiento_version = ${CONSENTIMIENTO_CURSO_VERSION_TOTALES} WHERE id = ${materia}`
        await sinCupo(sql, id, materia, true)
        alumnas.push({ id, materia })
      }

      const page = await pagina(browser, ancho, alumnas[0].id)
      await ir(page, `/autodidacta/${alumnas[0].materia}`)
      const tarjeta = contenido(page).locator('[data-compartir-con-el-docente]')
      await expect(tarjeta.getByRole('heading', { name: CURSOS_INSTITUTO.consentimiento.titulo(inst.nombreCurso), exact: true })).toBeVisible()
      await expect(tarjeta).toContainText('La coordinación del instituto no ve nada.')
      await expect(tarjeta).not.toContainText('solo totales')

      const coordinacion = await pagina(browser, ancho, coord)
      expect(await ir(coordinacion, '/teacher/institucion')).toBe(200)
      const hoja = contenido(coordinacion).locator('[data-coordinacion]')
      await expect(hoja.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(hoja.getByText(INSTITUCION.coordinacion.cursosVacio.detalle)).toBeVisible()
      await expect(hoja.locator('[data-totales-de-link]')).toHaveCount(0)
      await expect(hoja.getByText(INSTITUCION.coordinacion.totalesDeLink.titulo)).toHaveCount(0)
      await sinDesborde(coordinacion)
    })

    test(`H3 · ${ancho} · un pago pendiente de 8 días se ve vencido y el de 6 no`, async ({ browser }) => {
      test.setTimeout(240_000)
      const sql = await sqlPromesa
      const alu = `${p}-pago`
      await persona(sql, alu, `Alumna Prueba AE Pago ${ancho}`, 'ALUMNO')
      const pago = async (dias: number, monto: number) => {
        const [f] = (await sql`
          INSERT INTO pagos (user_id, plan, forma, monto_lista, monto, estado, detalle, mp_payment_id, creado_el, actualizado_el)
          VALUES (${alu}, 'particular', 'mensual', ${monto}, ${monto}, 'pendiente', ${JSON.stringify({ descripcion: `${PREFIJO}pago ficticio` })}::jsonb,
                  ${`${alu}-${dias}`}, NOW() - make_interval(days => ${dias}), NOW()) RETURNING id`) as { id: number }[]
        return Number(f.id)
      }
      const viejo = await pago(8, 70_000 + ancho)
      const nuevo = await pago(6, 60_000 + ancho)

      const page = await pagina(browser, ancho, alu)
      await ir(page, `/precios/gracias?pago=${viejo}`)
      await expect(contenido(page).locator('[data-estado-del-pago="vencido"]')).toBeVisible()
      await expect(contenido(page).getByRole('heading', { name: PAGAR.gracias.vencido, exact: true })).toBeVisible()
      await sinDesborde(page)
      await ir(page, `/precios/gracias?pago=${nuevo}`)
      await expect(contenido(page).locator('[data-estado-del-pago="pendiente"]')).toBeVisible()

      const admin = await pagina(browser, ancho, ADMIN_ID)
      await ir(admin, '/admin/salud')
      const lista = admin.locator('[data-pagos-a-revisar]')
      await expect(lista).toBeVisible()
      const fila = (monto: number) => lista.locator('li').filter({ hasText: monto.toLocaleString('es-AR') })
      await expect(fila(70_000 + ancho)).toContainText(SALUD.pagos.motivo.vencido)
      await expect(fila(60_000 + ancho)).toContainText(SALUD.pagos.motivo.pendienteEnMercadoPago)

      await ir(admin, '/admin/planes')
      const enPlanes = admin.locator('li, tr').filter({ hasText: (70_000 + ancho).toLocaleString('es-AR') })
      if ((await enPlanes.count()) > 0) await expect(enPlanes.first()).toContainText(PAGAR.admin.vencido)
      else console.log(`[L40] H3 ${ancho}: el pago de 8 días no entra en los últimos pagos de /admin/planes`)
    })
  })
}
