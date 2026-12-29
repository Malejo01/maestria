import { expect, test } from '@playwright/test'
import { contenido, elegirYGenerar, entrarConId, preguntasSimuladas, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'

/**
 * L47 · C587: no se aplica ni se guarda una pregunta sin enunciado o sin la opción correcta. La IA se intercepta con
 * `page.route` (respuesta ficticia): no gasta. Datos `eqa-l47-` / `@staging.invalid`, borrados al final.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l47-generar.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.use({ viewport: { width: 390, height: 844 }, locale: 'es-AR' })

const PREFIJO = 'eqa-l47-'
const DOCENTE = `${PREFIJO}docente-${Date.now().toString(36)}`

const sqlPromesa = sqlDeStaging()
type Sql = Awaited<typeof sqlPromesa>

async function limpiar(sql: Sql) {
  const ids = `${PREFIJO}%`
  await sql`DELETE FROM teacher_quizzes WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM teacher_programs WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM users WHERE id LIKE ${ids}`
}

test.beforeAll(async () => {
  const sql = await sqlPromesa
  await limpiar(sql)
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${DOCENTE}, ${`stg-${DOCENTE}@staging.invalid`}, 'Docente Ficticia L47', 'DOCENTE', true, 'particular', NOW(), NOW())`
  await sql`INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status)
            VALUES (${DOCENTE}, 'Materia Ficticia L47', 'book-open', 'teal', '{}'::jsonb,
                    '[{"id":"u1","name":"Unidad 1: Números","topics":[{"id":"t1","name":"Fracciones"}]}]'::jsonb, 'Secundario', 'manual', 'active')`
})
test.afterAll(async () => {
  const sql = await sqlPromesa
  await limpiar(sql)
  const [quedan] = (await sql`SELECT COUNT(*)::int AS n FROM users WHERE id LIKE ${`${PREFIJO}%`}`) as { n: number }[]
  expect(quedan.n).toBe(0)
})

test('C587 · el enunciado o la opción correcta vacíos no se aplican ni se guardan', async ({ page, context }) => {
  test.setTimeout(300_000)
  page.setDefaultTimeout(60_000)
  await sinPrimeraVez(context)
  await page.route('**/api/generate-quiz', async (ruta) => {
    const cantidad = Number((ruta.request().postDataJSON() as { questionCount?: number } | null)?.questionCount) || 5
    const lineas = [
      { tipo: 'inicio', total: cantidad },
      ...preguntasSimuladas(cantidad).map((pregunta, indice) => ({ tipo: 'pregunta', id: `q-l47-${indice + 1}`, indice, pregunta: { ...pregunta, id: `q-l47-${indice + 1}` } })),
      { tipo: 'fin', recibidas: cantidad, faltan: 0 },
    ]
    await ruta.fulfill({ status: 200, contentType: 'application/x-ndjson', body: lineas.map((l) => `${JSON.stringify(l)}\n`).join('') })
  })
  await entrarConId(page, DOCENTE)

  await page.goto('/teacher?seccion=tareas&armar=1', { timeout: 120_000 })
  await esperarHidratacion(page)
  await contenido(page).getByRole('button', { name: /Unidad 1:/ }).first().click()
  await contenido(page).getByRole('button', { name: /^Generar la tarea/ }).click()
  await elegirYGenerar(page, 5)
  await expect(page.getByRole('heading', { name: 'Revisá y aprobá (5)' })).toBeVisible({ timeout: 90_000 })
  await expect(page.getByRole('button', { name: 'Listo: guardar' })).toBeEnabled({ timeout: 90_000 })

  await page.getByRole('button', { name: 'Editar la pregunta 1' }).click()
  const editor = contenido(page).locator('[data-editor-de]')
  const enunciado = editor.locator('textarea').first()
  const original = await enunciado.inputValue()

  await enunciado.fill('   ')
  await page.getByRole('button', { name: 'Aplicar cambios' }).click()
  await expect(editor.getByRole('alert')).toHaveText('Completá el enunciado.')
  await expect(enunciado).toBeFocused()

  await enunciado.fill(original)
  const correcta = editor.locator('input[type="text"], input:not([type])').first()
  await correcta.fill('')
  await page.getByRole('button', { name: 'Aplicar cambios' }).click()
  await expect(editor.getByRole('alert')).toHaveText('Completá la opción A.')
  await expect(correcta).toBeFocused()

  // El server tampoco: «Listo: guardar» con una pregunta vacía da 400 y el borrador sigue siendo borrador.
  const sql = await sqlPromesa
  const leer = async () => (await sql`SELECT id, questions FROM teacher_quizzes WHERE user_id = ${DOCENTE} ORDER BY id DESC LIMIT 1`) as { id: number; questions: Record<string, unknown>[] }[]
  await expect.poll(async () => (await leer()).length, { timeout: 60_000 }).toBe(1)
  const [tarea] = await leer()
  const rotas = tarea.questions.map((q, i) => (i === 0 ? { ...q, question: '' } : q))
  const respuesta = await page.request.patch(`/api/teacher/quizzes/${tarea.id}`, { data: { questions: rotas, borrador: false }, headers: { origin: new URL(page.url()).origin } })
  expect(respuesta.status(), (await respuesta.text()).slice(0, 2000)).toBe(400)
  expect(((await respuesta.json()) as { error: string }).error).toBe('Pregunta 1: completá el enunciado.')
})

test('C588 · con 429 se lee el mensaje del servidor y «Reintentar» aparece recién al vencer el plazo; C591 · el foco va al título', async ({ page, context }) => {
  test.setTimeout(300_000)
  page.setDefaultTimeout(60_000)
  await sinPrimeraVez(context)
  const MENSAJE = 'Llegaste al límite por hora (ficticio). Probá en un ratito.'
  let pedidos = 0
  await page.route('**/api/generate-quiz', async (ruta) => {
    pedidos += 1
    if (pedidos === 1) {
      await ruta.fulfill({ status: 429, headers: { 'Retry-After': '8' }, contentType: 'application/json', body: JSON.stringify({ error: MENSAJE, rateLimited: true, retryAfterSeconds: 8 }) })
      return
    }
    const cantidad = Number((ruta.request().postDataJSON() as { questionCount?: number } | null)?.questionCount) || 5
    const lineas = [
      { tipo: 'inicio', total: cantidad },
      ...preguntasSimuladas(cantidad).map((pregunta, indice) => ({ tipo: 'pregunta', id: `q-l47b-${indice + 1}`, indice, pregunta: { ...pregunta, id: `q-l47b-${indice + 1}` } })),
      { tipo: 'fin', recibidas: cantidad, faltan: 0 },
    ]
    await ruta.fulfill({ status: 200, contentType: 'application/x-ndjson', body: lineas.map((l) => `${JSON.stringify(l)}\n`).join('') })
  })
  await entrarConId(page, DOCENTE)
  await page.goto('/teacher?seccion=tareas&armar=1', { timeout: 120_000 })
  await esperarHidratacion(page)
  await contenido(page).getByRole('button', { name: /Unidad 1:/ }).first().click()
  await contenido(page).getByRole('button', { name: /^Generar la tarea/ }).click()
  await elegirYGenerar(page, 5)

  await expect(page.getByText(MENSAJE)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reintentar' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Reintentar' }).click({ timeout: 30_000 })
  const titulo = page.getByRole('heading', { name: 'Revisá y aprobá (5)' })
  await expect(titulo).toBeVisible({ timeout: 90_000 })
  await expect(titulo).toBeFocused()
  expect(pedidos).toBe(2)
})
