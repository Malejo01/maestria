/**
 * EQC6.1 · Un celular, dos alumnos (390 px, el mismo contexto): Ana rinde y se va; Beto abre el mismo link, toca «¿No sos
 * Ana?», entra con su nombre y no ve nada de ella; la docente ve a los dos con sus respuestas.
 *
 * No usa IA: la tarea es de opción múltiple y la explicación está cortada. Datos `eqc6-`; el afterAll borra lo que creó.
 *
 *   E2E_BASE=http://localhost:3400 npx playwright test e2e/eqc6-otra-persona.spec.ts
 */
import { expect, test } from '@playwright/test'
import { contenido, entrarConId, responderUna, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'

const suf = Date.now().toString(36)
const docenteId = `eqc6-doc-${suf}`
const ANA = `eqc6 Ana ${suf}`
const BETO = `eqc6 Beto ${suf}`
let codigo = ''
let grupoId = 0

const PREGUNTAS = [1, 2].map((n) => ({
  id: `eqc6-q${n}-${suf}`,
  topic: 't1',
  topicName: 'Sumas',
  type: 'multiple_choice',
  question: `¿Cuánto es ${n} + ${n}?`,
  options: [`${n * 2}`, `${n * 2 + 1}`, `${n * 2 + 2}`, `${n * 2 + 3}`],
  correctAnswer: 0,
  explanation: 'Se suman.',
}))

test.beforeAll(async ({ browser }) => {
  const sql = await sqlDeStaging()
  await crearDocente(sql, { id: docenteId, nombre: 'eqc6 Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 3 })
  const contexto = await browser.newContext({ baseURL: BASE })
  const page = await contexto.newPage()
  await entrarConId(page, docenteId)
  const temas = [{ id: 't1', name: 'Sumas' }]
  const pedir = async (ruta: string, data: object) => {
    const r = await page.request.post(ruta, { data, timeout: 90_000 })
    expect(r.ok(), `${ruta}: ${await r.text()}`).toBe(true)
    return r.json()
  }
  const { program } = await pedir('/api/teacher/programs', {
    subjectName: `eqc6 Matemática ${suf}`,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })
  const { classroom } = await pedir('/api/teacher/classrooms', { teacherProgramId: program.id, name: `eqc6 Grupo ${suf}` })
  grupoId = classroom.id
  codigo = classroom.joinCode ?? classroom.join_code
  const { quiz } = await pedir('/api/teacher/quizzes', {
    teacherProgramId: program.id, title: `eqc6 Tarea ${suf}`, subjectName: `eqc6 Matemática ${suf}`, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: PREGUNTAS.length, questions: PREGUNTAS,
  })
  await pedir(`/api/teacher/classrooms/${grupoId}/assignments`, { teacherQuizId: quiz.id, maxAttempts: null })
  await contexto.close()
})

test.afterAll(async () => {
  await borrarTodo(await sqlDeStaging(), docenteId)
})

test('dos invitados en el mismo celular', async ({ browser }) => {
  test.setTimeout(240_000)
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR' })
  try {
    await sinPrimeraVez(contexto)
    const page = await contexto.newPage()
    await page.route('**/api/explain-error', (ruta) => ruta.abort())

    const entrar = async (nombre: string) => {
      await contenido(page).getByLabel('¿Cómo te llamás?', { exact: true }).fill(nombre)
      await contenido(page).getByRole('button', { name: 'Entrar al curso' }).click()
      await page.waitForURL(/\/aulas/, { timeout: 60_000 })
    }
    const rendir = async () => {
      await contenido(page).getByRole('button', { name: 'Empezar tarea' }).click()
      for (let i = 0; i < PREGUNTAS.length; i++) await responderUna(page)
      await expect(page.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 60_000 })
    }

    await page.goto(`/aula/${codigo}`, { timeout: 90_000 })
    await entrar(ANA)
    await rendir()

    await page.goto(`/aula/${codigo}`)
    await contenido(page).getByRole('button', { name: `¿No sos ${ANA}? Entrar con otro nombre` }).click()
    const aviso = page.getByRole('alertdialog')
    await expect(aviso).toContainText('link personal')
    await aviso.getByRole('button', { name: `Soy ${ANA}` }).click()
    await expect(aviso).toBeHidden()
    await contenido(page).getByRole('button', { name: `¿No sos ${ANA}? Entrar con otro nombre` }).click()
    await aviso.getByRole('button', { name: 'Entrar con otro nombre', exact: true }).click()

    await entrar(BETO)
    await expect(contenido(page).getByRole('button', { name: 'Empezar tarea' })).toBeVisible({ timeout: 60_000 })
    await expect(contenido(page).getByText('Ver cómo me fue')).toHaveCount(0)
    await expect(page.locator('body')).not.toContainText(ANA)

    // «Atrás» después del cambio no vuelve a mostrar a Ana.
    await page.goBack()
    await page.waitForLoadState('networkidle')
    await expect(page.locator('body')).not.toContainText(ANA)
    await page.goto('/aulas')
    await rendir()

    const sql = await sqlDeStaging()
    const filas = (await sql`
      SELECT u.name, COUNT(a.id)::int AS respuestas
      FROM quiz_attempts q
      JOIN users u ON u.id = q.user_id
      JOIN quiz_answers a ON a.quiz_attempt_id = q.id
      WHERE q.classroom_id = ${grupoId}
      GROUP BY u.name ORDER BY u.name
    `) as { name: string; respuestas: number }[]
    expect(filas).toEqual([
      { name: ANA, respuestas: PREGUNTAS.length },
      { name: BETO, respuestas: PREGUNTAS.length },
    ])

    const docente = await (await browser.newContext({ baseURL: BASE })).newPage()
    await entrarConId(docente, docenteId)
    await docente.goto(`/teacher/grupos/${grupoId}`)
    await expect(docente.getByText(ANA).first()).toBeVisible({ timeout: 60_000 })
    await expect(docente.getByText(BETO).first()).toBeVisible()
    await docente.context().close()
  } finally {
    await contexto.close()
  }
})

test('la pestaña vieja de quien ya no está no escribe a nombre de quien entró después', async ({ browser }) => {
  test.setTimeout(240_000)
  const VIEJA = `eqc6 Vieja ${suf}`
  const NUEVA = `eqc6 Nueva ${suf}`
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR' })
  try {
    await sinPrimeraVez(contexto)
    const vieja = await contexto.newPage()
    const entrar = async (page: typeof vieja, nombre: string) => {
      await contenido(page).getByLabel('¿Cómo te llamás?', { exact: true }).fill(nombre)
      await contenido(page).getByRole('button', { name: 'Entrar al curso' }).click()
      await page.waitForURL(/\/aulas/, { timeout: 60_000 })
    }
    await vieja.goto(`/aula/${codigo}`, { timeout: 90_000 })
    await entrar(vieja, VIEJA)
    await contenido(vieja).getByRole('button', { name: 'Empezar tarea' }).click()
    // La tarea a medias: elegida la opción, sin verificar.
    await vieja.getByRole('radio').first().click()

    const otra = await contexto.newPage()
    await otra.goto(`/aula/${codigo}`)
    await contenido(otra).getByRole('button', { name: `¿No sos ${VIEJA}? Entrar con otro nombre` }).click()
    await otra.getByRole('alertdialog').getByRole('button', { name: 'Entrar con otro nombre', exact: true }).click()
    await entrar(otra, NUEVA)

    const rechazo = vieja.waitForResponse((r) => r.url().includes('/corregir'))
    await vieja.getByRole('button', { name: 'Verificar' }).click()
    expect((await rechazo).status()).toBe(409)
    await expect(vieja.getByText('Esta pantalla quedó de antes', { exact: false }).first()).toBeVisible()
    await expect(vieja.locator('body')).not.toContainText('Sin conexión')

    const sql = await sqlDeStaging()
    const fijadas = (await sql`
      SELECT COUNT(*)::int AS n FROM respuestas_reveladas r JOIN users u ON u.id = r.user_id WHERE u.name = ${NUEVA}
    `) as { n: number }[]
    expect(fijadas[0].n).toBe(0)
  } finally {
    await contexto.close()
  }
})

test('la lista que quedó en pantalla es de otra persona: no abre la tarea y muestra la de quien está', async ({ browser }) => {
  test.setTimeout(240_000)
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR' })
  try {
    await sinPrimeraVez(contexto)
    const vieja = await contexto.newPage()
    const entrar = async (page: typeof vieja, nombre: string) => {
      await contenido(page).getByLabel('¿Cómo te llamás?', { exact: true }).fill(nombre)
      await contenido(page).getByRole('button', { name: 'Entrar al curso' }).click()
      await page.waitForURL(/\/aulas/, { timeout: 60_000 })
    }
    const deLaLista = `eqc6 Lista ${suf}`
    await vieja.goto(`/aula/${codigo}`, { timeout: 90_000 })
    await entrar(vieja, deLaLista)
    await expect(contenido(vieja).getByRole('button', { name: 'Empezar tarea' })).toBeVisible({ timeout: 60_000 })

    const otra = await contexto.newPage()
    await otra.goto(`/aula/${codigo}`)
    await contenido(otra).getByRole('button', { name: `¿No sos ${deLaLista}? Entrar con otro nombre` }).click()
    await otra.getByRole('alertdialog').getByRole('button', { name: 'Entrar con otro nombre', exact: true }).click()
    await entrar(otra, `eqc6 Despues ${suf}`)

    const recarga = vieja.waitForEvent('load', { timeout: 60_000 })
    await contenido(vieja).getByRole('button', { name: 'Empezar tarea' }).click()
    await recarga
    await expect(vieja.getByRole('radio')).toHaveCount(0)

    // Recargada, la lista ya es de quien está: abre, sin recargar otra vez.
    await contenido(vieja).getByRole('button', { name: 'Empezar tarea' }).click()
    await expect(vieja.getByRole('radio').first()).toBeVisible({ timeout: 60_000 })
  } finally {
    await contexto.close()
  }
})
