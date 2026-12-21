import { expect, test } from '@playwright/test'
import { preguntasSimuladas, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, entrarDocente } from './ar1-ayudas'

/**
 * AS2 · Mandar una tarea guardada a UN alumno de un grupo de varios: el elegido la ve,
 * otro alumno del mismo grupo no.
 *
 * [Necesita `npm run dev:staging` en la dirección de E2E_BASE, con la migración 052]
 *
 *   npx playwright test e2e/as2-elegir-alumnos.spec.ts
 *
 * Docente nuevo en cada corrida (`stg-as2-…`, @staging.invalid, plan Particular pago), con
 * datos «Prueba AS2»; se borra con todo lo que creó. La IA no interviene (la tarea se
 * inserta ya guardada).
 */
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-as2-${SUFIJO}`
const MATERIA = `E2E AS2 Física ${SUFIJO}`
const TAREA = `E2E AS2 Tarea ${SUFIJO}`
const ELEGIDA = 'Ana Prueba AS2'
const OTRAS = ['Beto Prueba AS2', 'Cleo Prueba AS2']

test.use({ viewport: { width: 1280, height: 800 } })

test('AS2 · una tarea para un solo alumno: la ve ese alumno y no los otros del grupo', async ({ page, browser }) => {
  test.setTimeout(240_000)
  const sql = await sqlDeStaging()
  const invitados: string[] = []
  const contextos: Awaited<ReturnType<typeof browser.newContext>>[] = []

  try {
    await crearDocente(sql, { id: DOCENTE_ID, nombre: 'Docente Prueba AS2', modalidad: 'particular', planPago: true, nivelPlan: 3 })
    await entrarDocente(page, DOCENTE_ID)

    const materia = await page.request.post('/api/teacher/programs', {
      data: {
        subjectName: MATERIA,
        units: [{ id: 'u1', name: 'Unidad 1: Cinemática', topics: [{ id: 't1', name: 'Velocidad' }] }],
        pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '3er Año', complexity: 'media', assessmentStyle: 'Problemas.', methodology: 'Clases con ejemplos.' },
        nivel: 'Secundario',
        grado: '3er Año',
        createdFrom: 'manual',
      },
    })
    expect(materia.ok(), await materia.text()).toBe(true)
    const programaId = ((await materia.json()) as { program: { id: number } }).program.id
    const aula = await page.request.post('/api/teacher/classrooms', { data: { teacherProgramId: programaId, name: `E2E AS2 Grupo ${SUFIJO}` } })
    expect(aula.ok(), await aula.text()).toBe(true)
    const { id: grupoId, join_code: codigo } = ((await aula.json()) as { classroom: { id: number; join_code: string } }).classroom

    // Tres alumnos entran por el código, cada uno en su propio contexto (su cookie de invitado).
    const alumnos: Record<string, Awaited<ReturnType<typeof browser.newContext>>> = {}
    for (const nombre of [ELEGIDA, ...OTRAS]) {
      const contexto = await browser.newContext()
      contextos.push(contexto)
      const res = await contexto.request.post('/api/classrooms/join', { data: { code: codigo, displayName: nombre } })
      expect(res.ok(), `${nombre}: ${res.status()} ${await res.text()}`).toBe(true)
      invitados.push(((await (await contexto.request.get('/api/student/viewer')).json()) as { id: string }).id)
      alumnos[nombre] = contexto
    }

    // Una tarea ya guardada de esa materia.
    await sql`
      INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
      VALUES (${DOCENTE_ID}, ${programaId}, ${TAREA}, ${MATERIA}, 'practico', 'saved', ${JSON.stringify([{ id: 't1', name: 'Velocidad' }])},
              2, ${JSON.stringify(preguntasSimuladas(2))}, NOW(), NOW())
    `

    // La docente la manda eligiendo sólo a Ana.
    await page.goto('/teacher?seccion=tareas')
    const fila = page.getByRole('listitem').filter({ hasText: TAREA }).first()
    await fila.getByRole('button', { name: /^Mandar a mi/ }).click({ timeout: 60_000 })
    const mandar = page.getByRole('dialog', { name: 'Mandar la tarea' })
    await expect(mandar).toBeVisible({ timeout: 30_000 })
    await mandar.getByLabel('Elegir alumnos', { exact: true }).check()
    await mandar.getByRole('searchbox', { name: 'Buscar por nombre' }).fill('ana')
    await mandar.getByRole('checkbox', { name: `Mandarle la tarea a ${ELEGIDA}` }).check()
    await expect(mandar.getByText('1 elegido')).toBeVisible()
    await mandar.getByRole('button', { name: 'Mandar la tarea a 1 alumno' }).click()
    await expect(page.getByRole('dialog', { name: 'La tarea ya está en la cuenta de Ana Prueba AS2.' })).toBeVisible({ timeout: 60_000 })

    // En la base: la tarea es para varios y tiene un solo destinatario.
    const filas = (await sql`
      SELECT a.para_varios, (SELECT COUNT(*) FROM classroom_assignment_alumnos x WHERE x.assignment_id = a.id)::int AS n
      FROM classroom_assignments a JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
      WHERE a.classroom_id = ${grupoId} AND q.title = ${TAREA}
    `) as { para_varios: boolean; n: number }[]
    expect(filas).toHaveLength(1)
    expect(filas[0].para_varios).toBe(true)
    expect(filas[0].n).toBe(1)

    // Ana la ve; los otros dos del grupo, no.
    const veTarea = async (nombre: string) => JSON.stringify(await (await alumnos[nombre].request.get('/api/student/classrooms')).json()).includes(TAREA)
    expect(await veTarea(ELEGIDA), 'la destinataria la ve').toBe(true)
    for (const otro of OTRAS) expect(await veTarea(otro), `${otro} no debería verla`).toBe(false)

    // Y tampoco en su pantalla de tareas.
    const paginaOtro = await alumnos[OTRAS[0]].newPage()
    await paginaOtro.goto('/aulas')
    await expect(paginaOtro.getByText(MATERIA).first()).toBeVisible({ timeout: 30_000 })
    await expect(paginaOtro.getByText(TAREA)).toHaveCount(0)
  } finally {
    for (const c of contextos) await c.close().catch(() => {})
    await sql`DELETE FROM teacher_quizzes WHERE user_id = ${DOCENTE_ID}`.catch(() => {})
    await borrarTodo(sql, DOCENTE_ID, invitados)
  }
})
