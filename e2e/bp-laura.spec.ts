import { expect, test, type Browser } from '@playwright/test'
import { IA_REAL, MODO_PRACTICO, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, entrarDocente, PREFIJO, simularGeneracionConStream } from './ar1-ayudas'
import { guardarMedidas, segundos, vigilar } from './bp-ayudas'
import { MENSAJES_WHATSAPP } from '../lib/textos'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'

/**
 * BP2 · Laura (1280), de curso, con IA REAL: generar la tarea del curso (1 generación de 5 preguntas, Haiku + verificador
 * Sonnet; unos USD 0,10), y de ahí el recorrido del encargo: «Esta semana» → imprimir la tarea → «Contarle cómo le fue».
 * Solo corre con `BP_IA_REAL=1`.
 *
 *   BP_IA_REAL=1 npx playwright test e2e/bp-laura.spec.ts --workers=1 --reporter=line
 *
 * El Banco → tarea de Laura lo cubre `e2e/bo5-banco-a-tarea.spec.ts` (BO5). Datos: una docente `stg-bp-laura-<sufijo>` (plan
 * pago, curso), su materia, su grupo y dos alumnos invitados; todo se borra al final. Los dos intentos se anotan por SQL (no es
 * lo que se prueba). Medidas: `docs/capturas/bp/laura/medidas.json`.
 */
const VIEWPORT = { width: 1280, height: 800 }
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-bp-laura-${SUFIJO}`
const MATERIA = `${PREFIJO} BP Matemática 3.º B ${SUFIJO}`
const CURSO = `${PREFIJO} BP 3.º B ${SUFIJO}`
const CANTIDAD = 5

test.use({ viewport: VIEWPORT, video: { mode: 'on', size: VIEWPORT } })
test.skip(!IA_REAL, 'Con IA real: correr con BP_IA_REAL=1')

async function alumnoInvitado(browser: Browser, codigo: string, nombre: string) {
  const contexto = await browser.newContext({ viewport: { width: 390, height: 844 }, baseURL: BASE })
  try {
    const unido = await contexto.request.post('/api/classrooms/join', { data: { code: codigo, displayName: nombre } })
    expect(unido.ok(), `${nombre}: ${await unido.text()}`).toBe(true)
    return ((await (await contexto.request.get('/api/student/viewer')).json()) as { id: string }).id
  } finally {
    await contexto.close()
  }
}

test('BP · Laura (1280): curso → «Esta semana» → imprimir → «Contarle cómo le fue» (IA real)', async ({ page, browser }) => {
  test.setTimeout(900_000)
  const sql = await sqlDeStaging()
  const invitados: string[] = []
  const { consola, cincoXX } = vigilar(page)
  const medidas: Record<string, unknown> = { persona: 'Laura', ancho: VIEWPORT.width, iaReal: true }
  const foto = (nombre: string) => page.screenshot({ path: carpetaDeCapturas(`bp/laura/${nombre}-1280.png`) })
  const t0 = Date.now()

  try {
    await crearDocente(sql, { id: DOCENTE_ID, nombre: 'Docente Prueba BP Laura', modalidad: 'curso', planPago: true, nivelPlan: 5 })
    await simularGeneracionConStream(page) // con BP_IA_REAL=1 no hace nada: la generación es real
    await entrarDocente(page, DOCENTE_ID)

    // Datos: materia, curso y dos alumnos (por la API: no es lo que se prueba).
    const materia = await page.request.post('/api/teacher/programs', {
      data: {
        subjectName: MATERIA,
        units: [{ id: 'u1', name: 'Unidad 1: Fracciones', topics: [{ id: 't1', name: 'Fracciones equivalentes' }, { id: 't2', name: 'Suma de fracciones' }] }],
        pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '3er Año', complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Clases con ejemplos y práctica guiada.' },
        nivel: 'Secundario',
        grado: '3er Año',
        createdFrom: 'manual',
      },
    })
    expect(materia.ok(), await materia.text()).toBe(true)
    const programaId = ((await materia.json()) as { program: { id: number } }).program.id
    const aula = await page.request.post('/api/teacher/classrooms', { data: { teacherProgramId: programaId, name: CURSO } })
    expect(aula.ok(), await aula.text()).toBe(true)
    const { id: grupoId, join_code: codigo } = ((await aula.json()) as { classroom: { id: number; join_code: string } }).classroom
    for (const nombre of ['Ana Prueba BP', 'Beto Prueba BP']) invitados.push(await alumnoInvitado(browser, codigo, nombre))

    // Una tarea para el curso: se genera con la IA real (la única llamada de pago del spec) y se guarda.
    await page.goto('/teacher?seccion=materias')
    const tarjeta = page
      .locator('div')
      .filter({ has: page.getByText(MATERIA, { exact: true }) })
      .filter({ has: page.getByRole('button', { name: 'Crear cuestionario' }) })
      .last()
    await tarjeta.getByRole('button', { name: 'Crear cuestionario' }).click()
    await page.getByRole('button', { name: /Unidad 1:/ }).first().click()
    await page.getByRole('button', { name: /^Generar cuestionario/ }).click()
    await page.getByRole('radio', { name: MODO_PRACTICO }).click()
    await page.getByRole('spinbutton', { name: 'Cantidad de preguntas' }).fill(String(CANTIDAD))
    let t = Date.now()
    await page.getByRole('button', { name: new RegExp(`^Generar ${CANTIDAD} preguntas`) }).click()
    await expect(page.getByRole('heading', { name: new RegExp(`^Revisá tu cuestionario`) })).toBeVisible({ timeout: 300_000 })
    const guardar = page.getByRole('button', { name: 'Listo: guardar' })
    await expect(guardar).toBeEnabled({ timeout: 300_000 })
    medidas.segundosDeLaGeneracion = segundos(t)
    await guardar.click()
    await page.getByRole('button', { name: 'Probarlo yo', exact: true }).or(page.getByRole('button', { name: 'Mandar la tarea', exact: true })).first().waitFor({ timeout: 60_000 })
    await page.keyboard.press('Escape')

    const [quiz] = (await sql`SELECT id, title FROM teacher_quizzes WHERE user_id = ${DOCENTE_ID} ORDER BY id DESC LIMIT 1`) as { id: number; title: string }[]
    expect(quiz, 'la tarea quedó guardada').toBeTruthy()
    const asignada = await page.request.post(`/api/teacher/classrooms/${grupoId}/assignments`, { data: { teacherQuizId: quiz.id } })
    expect(asignada.ok(), await asignada.text()).toBe(true)
    const asignacionId = ((await asignada.json()) as { assignment: { id: number } }).assignment.id
    // Ana hizo la tarea (3 de 5) y Beto, otra (4 de 5): lo que anotaría el servidor.
    for (const [alumno, bien] of [[invitados[0], 3], [invitados[1], 4]] as const) {
      await sql`
        INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
        VALUES (${alumno}, ${MATERIA}, 'practico', ARRAY['Fracciones equivalentes'], ${CANTIDAD}, ${bien}, ${CANTIDAD - bien}, ${bien}, false, NOW() - INTERVAL '1 hour', ${grupoId}, ${asignacionId})
      `
    }

    // ── 1 · «Esta semana» en el panel ───────────────────────────────────────
    t = Date.now()
    await page.goto('/teacher')
    const semana = page.locator('[data-esta-semana]')
    await expect(semana).toBeVisible({ timeout: 60_000 })
    medidas.segundosHastaEstaSemana = segundos(t)
    await expect(semana.locator('[data-frase]')).not.toHaveText('')
    await semana.scrollIntoViewIfNeeded()
    await foto('01-esta-semana')

    // ── 2 · Imprimir la tarea ───────────────────────────────────────────────
    await page.goto(`/teacher/tareas/${quiz.id}/imprimir`)
    await expect(page.getByRole('button', { name: 'Imprimir' })).toBeVisible({ timeout: 60_000 })
    await expect(page.getByText(/^1[.)]?\s/).first().or(page.locator('ol > li').first())).toBeVisible()
    await foto('02-imprimir')
    await page.emulateMedia({ media: 'print' })
    await expect(page.getByRole('button', { name: 'Imprimir' })).toBeHidden()
    await foto('03-hoja-impresa')
    await page.emulateMedia({ media: 'screen' })

    // ── 3 · «Contarle cómo le fue» ──────────────────────────────────────────
    await page.goto(`/teacher/grupos/${grupoId}?pestaña=tareas`)
    await page.locator('li').filter({ hasText: quiz.title }).getByRole('button', { name: /Ver cómo van/ }).first().click()
    await page.getByRole('button', { name: new RegExp(MENSAJES_WHATSAPP.botones.contarComoLeFue) }).first().click()
    const dialogo = page.getByRole('dialog')
    await expect(dialogo.getByRole('heading', { name: MENSAJES_WHATSAPP.dialogo.titulo })).toBeVisible({ timeout: 30_000 })
    const mensaje = await dialogo.getByRole('textbox').first().inputValue()
    expect(mensaje, 'el mensaje saluda y cuenta cómo le fue').toMatch(/^Hola/)
    medidas.mensajeDeComoLeFue = mensaje
    await foto('04-contarle-como-le-fue')
    await expect(dialogo.getByRole('button', { name: MENSAJES_WHATSAPP.dialogo.abrir }).or(dialogo.getByRole('link', { name: MENSAJES_WHATSAPP.dialogo.abrir }))).toBeVisible()

    medidas.segundosTotales = segundos(t0)
    medidas.erroresDeConsola = consola
    medidas.respuestas5xx = cincoXX
    guardarMedidas('laura', medidas)
    expect(cincoXX, 'respuestas 5xx').toEqual([])
  } finally {
    await borrarTodo(sql, DOCENTE_ID, invitados)
  }
})
