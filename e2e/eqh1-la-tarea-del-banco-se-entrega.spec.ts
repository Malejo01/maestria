/**
 * EQH1 · Una tarea armada con preguntas del banco («Armarle un repaso con estas») se corrige y se entrega. Esas preguntas se copian
 * sin id, y la entrega daba 400: el alumno leía «Tu tarea no se entregó».
 *
 * Dos casos: la que ya quedó guardada sin ids (por SQL, como las de antes) y una nueva (el servidor le pone los ids).
 * Datos «E2E AZ», creados y borrados acá. Sin IA.
 *   E2E_BASE=http://localhost:3410 npx playwright test e2e/eqh1-la-tarea-del-banco-se-entrega.spec.ts
 */
import { expect, test } from '@playwright/test'
import { contenido, sqlDeStaging } from './ayudas'
import { BASE, crearGrupoConTarea, esperarHidratacion, HAY_STAGING, invitadoEnElGrupo, limpiar, MOTIVO_SIN_STAGING, saltearPrimeraVez, type Grupo } from './az-ayudas'

test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })
test.use({ baseURL: BASE, trace: 'off' })

const SUFIJO = `${Date.now().toString(36)}eqh1`
let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let grupo: Grupo
let alumno: Awaited<ReturnType<typeof invitadoEnElGrupo>>
let sinIds: Record<string, unknown>[]

test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000)
  sql = await sqlDeStaging()
  grupo = await crearGrupoConTarea(browser, sql, SUFIJO)
  const [quiz] = (await sql`SELECT id, questions FROM teacher_quizzes WHERE user_id = ${grupo.docenteId}`) as { id: number; questions: Record<string, unknown>[] }[]
  sinIds = quiz.questions.slice(0, 3).map((q) => ({ ...q, id: undefined }))
  await sql`UPDATE teacher_quizzes SET questions = ${JSON.stringify(sinIds)}::jsonb, question_count = 3 WHERE id = ${quiz.id}`
  alumno = await invitadoEnElGrupo(browser, grupo.codigo, 'Lucía Prueba AZ')
})
test.afterAll(async () => {
  await limpiar(sql, grupo?.docenteId ?? `stg-az-docente-${SUFIJO}`, alumno ? [alumno.id] : [], [grupo?.docente, alumno?.contexto].filter((c) => c !== undefined))
})

test('la que ya estaba guardada sin ids se corrige y se entrega', async () => {
  test.setTimeout(240_000)
  const page = await alumno.contexto.newPage()
  await page.goto('/aulas')
  await saltearPrimeraVez(page)
  await page.getByRole('button', { name: 'Empezar tarea' }).first().click()
  for (let i = 1; i <= 3; i++) {
    await expect(page.getByText(new RegExp(`^${i}/3$`))).toBeVisible({ timeout: 60_000 })
    await page.getByRole('radio').filter({ hasText: /acertada/ }).first().click()
    const corregida = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/corregir'), { timeout: 90_000 })
    await page.getByRole('button', { name: /^Verificar/ }).click()
    expect((await corregida).status()).toBe(200)
    const entrega = i === 3 ? page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/api/quiz/save-result'), { timeout: 90_000 }) : null
    await page.getByRole('button', { name: /^(Siguiente|Ver resultados|Terminar)/ }).first().click()
    if (entrega) expect((await entrega).status()).toBe(200)
  }
  await expect(page.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 30_000 })
  const [intento] = (await sql`SELECT correct_answers, total_questions FROM quiz_attempts WHERE user_id = ${alumno.id}`) as Record<string, number>[]
  expect([Number(intento.correct_answers), Number(intento.total_questions)]).toEqual([3, 3])
  await page.close()
})

test('una nueva se guarda con un id por pregunta', async () => {
  const [{ programa }] = (await sql`SELECT id AS programa FROM teacher_programs WHERE user_id = ${grupo.docenteId}`) as { programa: number }[]
  const page = await grupo.docente.newPage()
  const creada = await page.request.post('/api/teacher/quizzes', {
    data: { teacherProgramId: programa, title: `E2E AZ Repaso ${SUFIJO}`, subjectName: grupo.materia, mode: 'practico', status: 'saved', selectedTopics: [{ id: 't1', name: 'Tema del banco' }], questionCount: 3, questions: sinIds },
  })
  expect(creada.ok(), await creada.text()).toBe(true)
  const { quiz } = (await creada.json()) as { quiz: { questions: { id?: string }[] } }
  expect(new Set(quiz.questions.map((q) => q.id)).size).toBe(3)
  expect(quiz.questions.every((q) => Boolean(q.id))).toBe(true)
  await page.close()
})

for (const ancho of [390, 1280]) {
  test(`EQH3 a EQH6 · con pocas respuestas, la docente llega a la ficha y ve los temas (${ancho} px)`, async ({ browser }, info) => {
    test.setTimeout(240_000)
    // La lista de alumnos en «Esta semana» es de la docente particular; con cursos va por curso.
    await sql`UPDATE users SET modalidad = 'particular' WHERE id = ${grupo.docenteId}`
    const page = await grupo.docente.newPage()
    await page.setViewportSize({ width: ancho, height: 844 })
    await page.goto('/teacher')
    const semana = contenido(page).locator('[data-fila-semana]').filter({ hasText: 'Lucía Prueba AZ' })
    await expect(semana).toBeAttached({ timeout: 60_000 })
    if (ancho === 390) {
      await esperarHidratacion(page)
      await page.locator('button[aria-controls="esta-semana-detalle"]').click()
    }
    await expect(semana).toBeVisible()
    await page.screenshot({ path: info.outputPath(`semana-${ancho}.png`), fullPage: true })
    await semana.getByRole('link', { name: 'Lucía Prueba AZ', exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`/teacher/alumnos/${alumno.id}`), { timeout: 60_000 })
    // Tres respuestas no alcanzan para decir cómo viene: el tema se ve igual, sin tener que abrirlo.
    await expect(contenido(page).locator('[data-temas-sin-datos] > li').first()).toBeVisible({ timeout: 60_000 })
    await page.screenshot({ path: info.outputPath(`ficha-${ancho}.png`), fullPage: true })

    const creado = await page.request.post(`/api/teacher/alumnos/${alumno.id}/informes`, { data: { proximosPasos: '' } })
    expect(creado.ok(), await creado.text()).toBe(true)
    const token = JSON.stringify(await creado.json()).match(/\/informe\/([A-Za-z0-9_-]{43})/)?.[1]
    expect(token).toBeTruthy()
    const familia = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 844 } })
    const otra = await familia.newPage()
    await otra.goto(`/informe/${token}`)
    const informe = contenido(otra).locator('[data-informe-familia]')
    await expect(informe.getByRole('heading', { name: 'Lo que está trabajando' })).toBeVisible({ timeout: 60_000 })
    await expect(informe).not.toContainText('Todavía sin datos')
    await otra.screenshot({ path: info.outputPath(`informe-${ancho}.png`), fullPage: true })
    await familia.close()
    await page.close()
  })
}
