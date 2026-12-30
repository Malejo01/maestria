import { expect, test, type Browser, type Locator, type Page } from '@playwright/test'
import { aparece, entrarConId, IA_REAL, sqlDeStaging } from './ayudas'
import { crearDocente, entrarDocente, simularGeneracionConStream } from './ar1-ayudas'
import { BASE, HAY_STAGING, MOTIVO_SIN_STAGING, saltearPrimeraVez } from './az-ayudas'
import { limpiarEqa, PREGUNTAS, sembrarPrograma, type Sql } from './l11-datos'
import { BANCO_EN_ARMAR as T, MODO_Y_CANTIDAD, TEXTOS_SUELTOS } from '../lib/textos'

/**
 * L63 · Una tarea armada con preguntas del banco del programa se corrige, se entrega y da pista. Esas preguntas se copiaban sin id y
 * /corregir y save-result buscan por id: daban 400. Acá la tarea la arma la docente por la pantalla (solo banco, y banco + generación
 * simulada), la manda, y una alumna la hace. Sin IA (USD 0): la generación se intercepta y la pista se deja pedida de antemano, así el
 * servidor contesta «ya la pediste» (409) sin pensar ninguna; para contestar eso tiene que haber encontrado la pregunta por su id.
 *
 * Mismas variables del server que l11-banco-en-armar. Datos `eqa-`, sembrados acá y borrados al final y al principio.
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l63c-tarea-del-banco-se-entrega.spec.ts --workers=1
 */
const PREFIJOS = { guion: 'eqa-l63id-', slug: 'eqaids' }
const SUFIJO = Date.now().toString(36)
const DOCENTE = `${PREFIJOS.guion}doc-${SUFIJO}`
const ALUMNA = `${PREFIJOS.guion}alumna-${SUFIJO}`
const CURSO = `eqa- Curso ${SUFIJO}`

test.skip(IA_REAL, 'Este spec es sin IA: con BP_IA_REAL=1 no corre.')
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

let sql: Sql | undefined
let programa: Awaited<ReturnType<typeof sembrarPrograma>>
let cursoId = 0

test.beforeAll(async () => {
  sql = await sqlDeStaging()
  await limpiarEqa(sql, PREFIJOS)
  programa = await sembrarPrograma(sql, PREFIJOS, SUFIJO)
  await crearDocente(sql, { id: DOCENTE, nombre: 'Docente Prueba EQA ids', modalidad: 'curso', planPago: true, nivelPlan: 3 })
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ALUMNA}, ${`${ALUMNA}@staging.invalid`}, 'Alumna Prueba EQA', 'ALUMNO', true, NOW(), NOW())
  `
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${programa.institucionId}, ${DOCENTE}, 'docente')`
  const [curso] = (await sql`
    INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre)
    VALUES (${programa.institucionId}, ${DOCENTE}, ${programa.programaId}, ${CURSO})
    RETURNING id
  `) as { id: number }[]
  cursoId = Number(curso.id)
})

test.afterAll(async () => {
  if (sql) await limpiarEqa(sql, PREFIJOS)
})

interface PreguntaGuardada {
  type?: string
  question: string
  options?: string[]
  correctAnswer: number | boolean
}

/** La docente arma la tarea de `cantidad` preguntas con el banco, la guarda y la manda a un grupo nuevo. */
async function armarYMandar(page: Page, cantidad: number, grupo: string) {
  await entrarDocente(page, DOCENTE)
  const puente = await page.request.post(`/api/teacher/institucion/cursos/${cursoId}/materia`)
  expect(puente.ok(), 'el puente necesita MAESTRIA_BANCO_EN_ARMAR=1 y las de instituciones').toBe(true)
  const { materiaId } = (await puente.json()) as { materiaId: number }
  await page.goto(`/teacher?seccion=tareas&armar=1&materia=${materiaId}`)
  await page.getByRole('button', { name: /Unidad 1:/ }).first().click({ timeout: 60_000 })
  await page.getByRole('button', { name: /^Generar la tarea/ }).click()
  const dialogo: Locator = page.getByRole('dialog', { name: TEXTOS_SUELTOS.generarLaTarea })
  await expect(dialogo.locator('[data-banco-en-armar]')).toBeVisible({ timeout: 60_000 })
  await dialogo.getByRole('button', { name: MODO_Y_CANTIDAD.cambiar, exact: true }).click()
  await dialogo.locator('[data-tipo-de-pregunta="true_false"]').click()
  await dialogo.locator('[data-tipo-de-pregunta="multiple_choice"]').click()
  await dialogo.getByRole('button', { name: MODO_Y_CANTIDAD.listoFormato, exact: true }).click()
  await dialogo.getByRole('spinbutton', { name: MODO_Y_CANTIDAD.cantidad }).fill(String(cantidad))
  const enfoque = dialogo.getByRole('radiogroup', { name: T.enfoqueDeLaIA })
  if (await aparece(enfoque, 2_000)) await enfoque.getByRole('radio').nth(1).click()
  const pie = dialogo.locator('[data-pie-del-dialogo]').getByRole('button')
  await expect(pie).not.toHaveAttribute('aria-disabled', 'true')
  await pie.click()
  await expect(page.getByRole('heading', { name: new RegExp(`^Revisá y aprobá \\(${cantidad}\\)`) })).toBeVisible({ timeout: 120_000 })
  await page.getByRole('button', { name: /^Listo: guardar/ }).first().click()

  type Fila = { id: number; questions: PreguntaGuardada[] }
  let tarea: Fila | undefined
  await expect
    .poll(async () => {
      ;[tarea] = (await sql!`SELECT id, questions FROM teacher_quizzes q WHERE user_id = ${DOCENTE} AND COALESCE((to_jsonb(q) ->> 'borrador')::boolean, false) = false ORDER BY id DESC LIMIT 1`) as Fila[]
      return tarea?.questions.length ?? 0
    }, { message: 'la tarea queda guardada', timeout: 60_000 })
    .toBe(cantidad)

  // En la materia de un curso del instituto no se crean grupos por la app: la regla deja mandar a un grupo que ya tenga miembros.
  const codigo = `EQ${Date.now().toString(36).slice(-6).toUpperCase()}`
  const [aula] = (await sql!`
    INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status, created_at, updated_at)
    VALUES (${DOCENTE}, ${materiaId}, ${grupo}, ${codigo}, 'open', NOW(), NOW())
    RETURNING id
  `) as { id: number }[]
  const grupoId = Number(aula.id)
  await sql!`INSERT INTO classroom_members (classroom_id, user_id, display_name, status) VALUES (${grupoId}, ${ALUMNA}, 'Alumna Prueba EQA', 'active')`
  const asignada = await page.request.post(`/api/teacher/classrooms/${grupoId}/assignments`, { data: { teacherQuizId: tarea!.id } })
  expect(asignada.ok(), await asignada.text()).toBe(true)
  const [asignacion] = (await sql!`SELECT id FROM classroom_assignments WHERE classroom_id = ${grupoId}`) as { id: number }[]
  return { asignacionId: Number(asignacion.id), preguntas: tarea!.questions }
}

const escapar = (texto: string) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** La alumna acierta todas y entrega; corregir, save-result y la pista tienen que encontrar cada pregunta. */
async function hacerYEntregar(browser: Browser, t: Awaited<ReturnType<typeof armarYMandar>>) {
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 } })
  try {
    const page = await contexto.newPage()
    await page.goto('/')
    await entrarConId(page, ALUMNA)

    // Lo que no encuentra la pregunta en el seguimiento en vivo contesta 404.
    const sinEncontrar: string[] = []
    page.on('response', (r) => {
      if (r.url().includes('/api/student/en-vivo') && r.status() >= 400 && r.status() !== 429) sinEncontrar.push(`${r.status()} ${r.url()}`)
    })

    await page.goto('/aulas')
    await saltearPrimeraVez(page)
    await page.getByRole('button', { name: 'Empezar tarea' }).first().click()
    const total = t.preguntas.length
    let pista: { status: number; cuerpo: string } | null = null
    for (let i = 1; i <= total; i++) {
      await expect(page.getByText(new RegExp(`^${i}/${total}$`))).toBeVisible({ timeout: 60_000 })
      let actual: PreguntaGuardada | undefined
      for (const p of t.preguntas) {
        if (await page.getByText(p.question, { exact: false }).first().isVisible()) actual = p
      }
      expect(actual, `la pregunta ${i} en pantalla es una de la tarea`).toBeTruthy()
      const correcta = typeof actual!.correctAnswer === 'boolean' ? (actual!.correctAnswer ? 'Verdadero' : 'Falso') : actual!.options![actual!.correctAnswer]
      await page.getByRole('radio').filter({ hasText: new RegExp(`(^|[^0-9])${escapar(correcta)}$`) }).first().click()
      const corregida = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/corregir'), { timeout: 90_000 })
      await page.getByRole('button', { name: /^Verificar/ }).click()
      const respuesta = await corregida
      expect(respuesta.status(), `corregir la pregunta ${i} («${actual!.question}»)`).toBe(200)

      if (i === 1) {
        // La pista: se deja pedida (así no llama a la IA) y el servidor tiene que encontrar la pregunta para contestar 409.
        const abierta = await page.request.get(`/api/student/assignments/${t.asignacionId}`)
        const { assignment } = (await abierta.json()) as { assignment: { questions: { id?: string; question: string }[] } }
        const suya = assignment.questions.find((q) => q.question === actual!.question)
        expect(suya?.id, 'la pregunta le llega a la alumna con id').toBeTruthy()
        await sql!`
          INSERT INTO pistas_en_tareas (user_id, assignment_id, intento_clave, question_id)
          VALUES (${ALUMNA}, ${t.asignacionId}, 1, ${suya!.id})
          ON CONFLICT DO NOTHING
        `
        const res = await page.request.post('/api/quiz/pista', { data: { question: suya, contexto: { assignmentId: t.asignacionId } } })
        pista = { status: res.status(), cuerpo: await res.text() }
      }

      const entrega = i === total ? page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/api/quiz/save-result'), { timeout: 90_000 }) : null
      await page.getByRole('button', { name: /^(Siguiente|Ver resultados|Terminar)/ }).first().click()
      if (entrega) expect((await entrega).status(), 'save-result').toBe(200)
    }
    await expect(page.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 30_000 })
    expect(pista?.status, pista?.cuerpo).toBe(409)
    expect(sinEncontrar).toEqual([])
    const [intento] = (await sql!`SELECT correct_answers, total_questions FROM quiz_attempts WHERE user_id = ${ALUMNA} AND assignment_id = ${t.asignacionId}`) as Record<string, number>[]
    expect([Number(intento.correct_answers), Number(intento.total_questions)]).toEqual([total, total])
  } finally {
    await contexto.close()
  }
}

const usoDeIA = async () => Number(((await sql!`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id IN (${DOCENTE}, ${ALUMNA})`) as { n: number }[])[0].n)

test('una tarea solo con preguntas del banco del programa se entrega y se corrige', async ({ page, browser }) => {
  test.setTimeout(420_000)
  await page.route('**/api/generate-quiz', (ruta) => ruta.abort())
  const tarea = await armarYMandar(page, 5, `eqa- Banco ${SUFIJO}`)
  const delBanco = new Set(PREGUNTAS.map((p) => p.pregunta.question))
  expect(tarea.preguntas.filter((p) => delBanco.has(p.question))).toHaveLength(5)
  await hacerYEntregar(browser, tarea)
  expect(await usoDeIA()).toBe(0)
})

test('una tarea que mezcla banco y generación (simulada) se entrega y se corrige', async ({ page, browser }) => {
  test.setTimeout(420_000)
  // Con dos en el banco y cinco pedidas (el mínimo), las otras tres las «genera» la IA simulada.
  await sql!`DELETE FROM teacher_quizzes WHERE user_id = ${DOCENTE}`
  await sql!`
    DELETE FROM banco_programa_preguntas WHERE programa_id = ${programa.programaId} AND id NOT IN (
      SELECT MIN(id) FROM banco_programa_preguntas WHERE programa_id = ${programa.programaId} AND tipo = 'multiple_choice' GROUP BY tema_clave
    )
  `
  await simularGeneracionConStream(page)
  const tarea = await armarYMandar(page, 5, `eqa- Mezcla ${SUFIJO}`)
  const delBanco = new Set(PREGUNTAS.map((p) => p.pregunta.question))
  expect(tarea.preguntas.filter((p) => delBanco.has(p.question))).toHaveLength(2)
  expect(tarea.preguntas).toHaveLength(5)
  await hacerYEntregar(browser, tarea)
  expect(await usoDeIA()).toBe(0)
})
