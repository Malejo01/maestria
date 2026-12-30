import { expect, test } from '@playwright/test'
import { DOCENTE, entrarComo, GRUPO_LENGUA, marca, preguntasSimuladas, sqlDeStaging } from './ayudas'

/**
 * BS0b · El mismo alumno invitado entra dos veces. NO se corrió al escribirlo (hace falta `npm run dev:staging` con la migración 075
 * corrida en staging y `MAESTRIA_…` nada: no usa IA).
 *
 *   1. Un invitado entra al grupo Lengua de Irina en un contexto de navegador; se le asigna una tarea (por SQL, sin IA).
 *   2. La docente abre su ficha y copia «Copiar link para {nombre}»; el link se abre en OTRO contexto (el navegador de WhatsApp) y
 *      es el mismo invitado: ve la tarea.
 *   3. Alguien entra DE NUEVO con el mismo nombre en un tercer contexto: ve «¿Ya entraste antes a este grupo?», dice «Soy otra
 *      persona»; la docente ve «entró de nuevo» en «Hoy», toca Unir y ese tercer contexto ve la tarea.
 *
 * Correr:  npx playwright test e2e/bs0b-invitado.spec.ts --project=escritorio
 * Deja en staging un invitado «E2E · BS0b …» (el nombre lleva la marca de la corrida).
 */
test.describe.configure({ mode: 'serial' })

const NOMBRE = `E2E · BS0b ${marca()}`
let guestId = ''
let linkPersonal = ''
let tareaTitulo = ''

// El grupo de staging tiene cupo: al terminar, las entradas de esta corrida se dan de baja (como las «E2E ·» anteriores).
test.afterAll(async () => {
  const sql = await sqlDeStaging()
  await sql`UPDATE classroom_members SET status = 'removed' WHERE classroom_id = ${GRUPO_LENGUA.id} AND status = 'active' AND display_name LIKE 'E2E · BS0b %'`
})

async function entrarAlGrupo(page: import('@playwright/test').Page, nombre: string) {
  await page.goto(`/aula/${GRUPO_LENGUA.codigo}`)
  await page.getByRole('textbox', { name: /llam/i }).fill(nombre)
  await page.getByRole('button', { name: /^Entrar( al (grupo|curso))?$/ }).click()
}

test('1 · un invitado entra y la docente le asigna una tarea', async ({ browser }) => {
  const alumno = await browser.newContext()
  const page = await alumno.newPage()
  await entrarAlGrupo(page, NOMBRE)
  await page.waitForURL('**/aulas')
  await alumno.close()

  const sql = await sqlDeStaging()
  const [m] = (await sql`SELECT user_id FROM classroom_members WHERE classroom_id = ${GRUPO_LENGUA.id} AND display_name = ${NOMBRE}`) as { user_id: string }[]
  expect(m, 'el invitado quedó en el grupo').toBeTruthy()
  guestId = m.user_id
  // Una tarea propia de la corrida (como `pista.spec.ts`), asignada solo a este invitado.
  const [grupo] = (await sql`SELECT c.teacher_program_id, c.teacher_id, p.subject_name FROM classrooms c JOIN teacher_programs p ON p.id = c.teacher_program_id WHERE c.id = ${GRUPO_LENGUA.id}`) as {
    teacher_program_id: number
    teacher_id: string
    subject_name: string
  }[]
  tareaTitulo = `E2E · BS0b tarea ${marca()}`
  const [q] = (await sql`
    INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, created_at, updated_at)
    VALUES (${grupo.teacher_id}, ${grupo.teacher_program_id}, ${tareaTitulo}, ${grupo.subject_name}, 'practico', 'saved', ${JSON.stringify([{ id: 'e2e', name: 'Tema' }])},
            2, ${JSON.stringify(preguntasSimuladas(2))}, NOW(), NOW())
    RETURNING id
  `) as { id: number }[]
  await sql`
    INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id, solo_user_id) VALUES (${GRUPO_LENGUA.id}, ${q.id}, ${guestId})
  `
})

test('2 · «Copiar link para…» y abrirlo en otro navegador reconoce al MISMO invitado, con su tarea', async ({ browser }) => {
  const docente = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })
  const d = await docente.newPage()
  await entrarComo(d, DOCENTE)
  await d.goto(`/teacher/alumnos/${encodeURIComponent(guestId)}`)
  await d.getByRole('button', { name: `Copiar link para ${NOMBRE}` }).click()
  await expect(d.getByText(/Link copiado/)).toBeVisible()
  linkPersonal = await d.evaluate(() => navigator.clipboard.readText())
  expect(linkPersonal).toMatch(/\/aula\/p\/[A-Za-z0-9_-]{43}$/)
  await docente.close()

  // Otro «navegador»: ningún dato del primero.
  const whatsapp = await browser.newContext()
  const w = await whatsapp.newPage()
  await w.goto(linkPersonal)
  await w.waitForURL('**/aulas')
  await expect(w.getByText(tareaTitulo).first()).toBeVisible()
  await whatsapp.close()

  // No se creó otro alumno con el mismo nombre.
  const sql = await sqlDeStaging()
  const filas = (await sql`SELECT 1 FROM classroom_members WHERE classroom_id = ${GRUPO_LENGUA.id} AND display_name = ${NOMBRE}`) as unknown[]
  expect(filas).toHaveLength(1)
})

test('3 · el mismo nombre otra vez: se pregunta, la docente ve «entró de nuevo» y Unir pasa la tarea', async ({ browser }) => {
  const otro = await browser.newContext()
  const p = await otro.newPage()
  await entrarAlGrupo(p, NOMBRE)
  await expect(p.getByRole('heading', { name: '¿Ya entraste antes a este grupo?' })).toBeVisible()
  // «Soy yo» manda a pedir el link personal, sin crear nada.
  await p.getByRole('button', { name: 'Soy yo' }).click()
  await expect(p.getByText(/Pedile a tu profe tu link personal/)).toBeVisible()
  // «Volver» deja el nombre escrito en el formulario: entrar otra vez vuelve a preguntar.
  await p.getByRole('button', { name: 'Volver' }).click()
  await p.getByRole('button', { name: /^Entrar( al (grupo|curso))?$/ }).click()
  await p.getByRole('button', { name: 'Soy otra persona' }).click()
  await p.waitForURL('**/aulas')
  // El grupo de staging tiene tareas para todos: lo que importa es que la tarea personal todavía no le aparece a la entrada nueva.
  await expect(p.getByText(tareaTitulo)).toHaveCount(0)

  const docente = await browser.newContext()
  const d = await docente.newPage()
  await entrarComo(d, DOCENTE)
  await d.goto('/teacher')
  await expect(d.getByText(`${NOMBRE} entró de nuevo: ¿es la misma persona?`)).toBeVisible()
  await d.getByRole('button', { name: `Unir a ${NOMBRE}` }).click()
  await expect(d.getByText('Listo: quedaron unidos.')).toBeVisible()
  await docente.close()

  // El navegador de la segunda entrada sigue andando y ahora ve la tarea del alumno de siempre.
  await p.goto('/aulas')
  await expect(p.getByText(tareaTitulo).first()).toBeVisible()
  await otro.close()

  const sql = await sqlDeStaging()
  const filas = (await sql`SELECT 1 FROM classroom_members WHERE classroom_id = ${GRUPO_LENGUA.id} AND display_name = ${NOMBRE}`) as unknown[]
  expect(filas, 'una sola entrada en el grupo después de unir').toHaveLength(1)
})
