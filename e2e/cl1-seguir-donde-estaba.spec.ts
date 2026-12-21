import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { armarBorrador, claveDeBorrador, serializarBorrador } from '../lib/borrador-cuestionario'
import { CUESTIONARIO_EMPEZADO } from '../lib/textos'
import type { Answer, QuizConfig } from '../lib/types'
import { entrarConId, preguntasSimuladas, responderUna, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'

/**
 * CL1 · «Seguir donde estaba» en la materia de «Me preparo solo» (docs/tandas/tanda-cl-2026-12-20.md). Sin IA.
 *
 * Una materia sembrada y un borrador puesto con `addInitScript`: 5 preguntas de opción múltiple (fixture), 2 respondidas.
 * Al abrir la materia aparece la capa; «Seguir donde estaba» abre la pregunta 3; al terminar sale UN `POST /resultados`
 * y `/api/generate-quiz` no se llama nunca. Lo mismo con un invitado del portal del Instituto Demo. Datos «stg-cl1-», 390 × 844.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cl1-seguir-donde-estaba.spec.ts --workers=1
 */
const VIEWPORT = { width: 390, height: 844 }
const SUFIJO = Date.now().toString(36)
const ALUMNO_ID = `stg-cl1-alumno-${SUFIJO}`
const NOMBRE_INVITADO = `Rectora Prueba CL1 ${SUFIJO}`
const UNIDADES = [{ name: 'Unidad 1', topics: [{ name: 'Tema A' }, { name: 'Tema B' }] }]

test.use({ viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let contexto: BrowserContext
let page: Page

/** El borrador de una práctica de la materia: 5 preguntas del fixture (sin respuesta corta), 2 respondidas. */
function borradorDe(materiaId: number): string {
  const questions = preguntasSimuladas(5) as unknown as Parameters<typeof armarBorrador>[0]['questions']
  const config = {
    subject: `autodidacta-${materiaId}`,
    subjectName: 'Materia CL1',
    topics: [{ id: 't1', name: 'Tema A' }],
    mode: 'practico',
    questionCount: 5,
    autodidacta: { programId: materiaId, tipo: 'practica' },
  } as unknown as QuizConfig
  const answers = questions.slice(0, 2).map((q) => ({
    type: 'multiple_choice', questionId: q.id, questionText: q.question, isCorrect: true, topic: 'e2e', topicName: 'Tema de prueba',
    explanation: '', options: (q as { options: string[] }).options, selectedAnswer: 0, correctAnswer: 0,
  })) as unknown as Answer[]
  const b = armarBorrador({ config, questions, answers, currentIndex: 2, startedAt: new Date().toISOString() }, { ahora: new Date() })!
  return serializarBorrador(b)
}

/** Pone el borrador en el navegador antes de que cargue la página (una vez por pestaña, para que «Empezar de nuevo» no lo reponga). */
async function ponerBorrador(ctx: BrowserContext, viewerId: string, materiaId: number) {
  await ctx.addInitScript(
    ({ clave, valor }) => {
      if (!window.sessionStorage.getItem('cl1-puesto')) {
        window.localStorage.setItem(clave, valor)
        window.sessionStorage.setItem('cl1-puesto', '1')
      }
    },
    { clave: claveDeBorrador(viewerId, `materia-${materiaId}`), valor: borradorDe(materiaId) },
  )
}

function contar(p: Page) {
  const cuenta = { generar: 0, resultados: 0 }
  p.on('request', (r) => {
    const u = new URL(r.url())
    if (u.pathname === '/api/generate-quiz') cuenta.generar += 1
    if (r.method() === 'POST' && /^\/api\/autodidacta\/\d+\/resultados$/.test(u.pathname)) cuenta.resultados += 1
  })
  return cuenta
}

async function seguirYTerminar(p: Page, cuenta: { generar: number; resultados: number }) {
  const capa = p.getByRole('dialog', { name: CUESTIONARIO_EMPEZADO.titulo })
  await expect(capa).toBeVisible({ timeout: 60_000 })
  await expect(capa.getByText(CUESTIONARIO_EMPEZADO.progreso(2, 5))).toBeVisible()
  await capa.getByRole('button', { name: CUESTIONARIO_EMPEZADO.seguir }).click()
  // Abre la pregunta 3.
  await expect(p.getByText('Pregunta de prueba 3', { exact: false })).toBeVisible({ timeout: 20_000 })
  for (let i = 0; i < 3; i += 1) await responderUna(p)
  await expect.poll(() => cuenta.resultados, { timeout: 30_000 }).toBe(1)
  // Un rato más: no sale un segundo resultado ni se pide generar.
  await p.waitForTimeout(1_500)
  expect(cuenta.resultados).toBe(1)
  expect(cuenta.generar).toBe(0)
}

test.afterAll(async () => {
  const sql = await sqlPromesa
  await contexto?.close().catch(() => {})
  const invitados = (await sql`SELECT id FROM users WHERE name = ${NOMBRE_INVITADO} AND is_guest = TRUE`.catch(() => [])) as { id: string }[]
  for (const { id } of invitados) {
    await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${id}`.catch(() => {})
    await sql`DELETE FROM teacher_programs WHERE user_id = ${id} AND personal = TRUE`.catch(() => {})
    await sql`DELETE FROM users WHERE id = ${id} AND is_guest = TRUE`.catch(() => {})
  }
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ${ALUMNO_ID}`.catch(() => {})
})

test('una alumna con cuenta: la capa aparece al abrir la materia, sigue en la pregunta 3 y no genera nada', async ({ browser }) => {
  test.setTimeout(180_000)
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ALUMNO_ID}, ${`${ALUMNO_ID}@staging.invalid`}, 'Alumna Prueba CL1', 'ALUMNO', true, NOW(), NOW())
  `
  contexto = await browser.newContext({ baseURL: BASE, viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(contexto)
  page = await contexto.newPage()
  await entrarConId(page, ALUMNO_ID)
  const creada = await page.request.post('/api/autodidacta/materias', { data: { nombre: `E2E CL1 · ${SUFIJO}`, fechaExamen: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10), unidades: UNIDADES, area: 'ciencias_naturales' } })
  expect(creada.ok(), await creada.text()).toBe(true)
  const materiaId = ((await creada.json()) as { id: number }).id

  await ponerBorrador(contexto, ALUMNO_ID, materiaId)
  const cuenta = contar(page)
  await page.goto(`/autodidacta/${materiaId}`)
  await seguirYTerminar(page, cuenta)
})

test('un invitado del portal del Instituto Demo: lo mismo', async ({ browser }) => {
  test.setTimeout(180_000)
  const ctx = await browser.newContext({ baseURL: BASE, viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  try {
    const p = await ctx.newPage()
    await p.goto('/i/instituto-demo')
    await p.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
    // Entra a la primera materia publicada con el nombre de la prueba.
    // Las carreras pueden llegar abiertas o cerradas: se abren las dos si hace falta (como `abrirCarreras` de bv-portal).
    await expect(p.getByRole('button', { name: /^Profesorado de/ }).first()).toBeVisible({ timeout: 30_000 })
    for (const carrera of await p.getByRole('button', { name: /^Profesorado de/ }).all()) {
      if ((await carrera.getAttribute('aria-expanded')) === 'false') await carrera.click()
    }
    await p.getByRole('button', { name: /^Didáctica de la Matemática/ }).click()
    const dialogo = p.getByRole('dialog')
    await dialogo.getByLabel('Tu nombre', { exact: true }).fill(NOMBRE_INVITADO)
    await dialogo.getByRole('button', { name: /^Entrar a / }).click()
    await p.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
    const materiaId = Number(p.url().match(/autodidacta\/(\d+)/)?.[1])
    const { id } = (await (await p.request.get('/api/student/viewer')).json()) as { id: string | null }
    expect(id, 'el invitado tiene que tener un id').toBeTruthy()

    await ponerBorrador(ctx, id!, materiaId)
    const cuenta = contar(p)
    await p.goto(`/autodidacta/${materiaId}`)
    await seguirYTerminar(p, cuenta)
  } finally {
    await ctx.close().catch(() => {})
  }
})
