import { expect, test } from '@playwright/test'
import { elegirYGenerar, entrarConId, marca, preguntasSimuladas, sqlDeStaging } from './ayudas'

/**
 * Tanda AS · AS1 y AS5 — Si la generación falla, hay salida; y después de guardar, qué sigue.
 *
 * La IA simulada falla la primera vez (se corta la conexión, sin ninguna pregunta) y responde la
 * segunda. Se espera: mensaje «No pudimos armar las preguntas. Se cortó la conexión con la IA. Tocá Reintentar…», botón principal
 * «Reintentar» (nunca un «Listo: guardar» apagado), sin borrador vacío; al reintentar llegan las
 * preguntas, «Listo: guardar» y, ya guardado, «Mandar la tarea» con el foco.
 *
 * Necesita un docente en staging (`npm run dev:staging`):
 *   $env:AS1_DOCENTE_ID="aa4-docente-…"; npx playwright test e2e/as1-reintentar.spec.ts
 * Sin AS1_DOCENTE_ID se salta. La materia se crea por la API (sin IA) y la generación está simulada: no gasta.
 */
const ID = process.env.AS1_DOCENTE_ID ?? ''
test.skip(!ID, 'Falta AS1_DOCENTE_ID (un docente en staging)')
test.use({ viewport: { width: 390, height: 844 } })

test('AS1 · la generación falla, «Reintentar» la vuelve a pedir, y AS5 · queda «Mandar la tarea»', async ({ page }) => {
  test.setTimeout(180_000)
  // Una sola materia en el docente: con varias, «Armar» pide elegir una. Se limpia antes y después.
  const sql = await sqlDeStaging()
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ID}`
  try {
  await entrarConId(page, ID)

  const materia = await page.request.post('/api/teacher/programs', {
    data: {
      subjectName: `AS1 · Reintentar ${marca()}`,
      units: [{ id: 'u1', name: 'Unidad 1: Números', topics: [{ id: 't1', name: 'Fracciones' }] }],
      pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Clases con ejemplos.' },
      nivel: 'Secundario',
      grado: '1er Año',
      createdFrom: 'manual',
    },
  })
  expect(materia.ok(), await materia.text()).toBe(true)

  let pedidos = 0
  const borradoresCreados: string[] = []
  page.on('request', (r) => {
    if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/teacher/quizzes') borradoresCreados.push(r.url())
  })
  await page.route('**/api/generate-quiz', async (ruta) => {
    pedidos += 1
    const cantidad = Number((ruta.request().postDataJSON() as { questionCount?: number } | null)?.questionCount) || 5
    if (pedidos === 1) {
      // Se corta antes de la primera pregunta.
      await ruta.abort('connectionreset')
      return
    }
    const preguntas = preguntasSimuladas(cantidad)
    const lineas = [
      { tipo: 'inicio', total: cantidad },
      ...preguntas.map((pregunta, indice) => ({ tipo: 'pregunta', id: `q-as1-${indice + 1}`, indice, pregunta: { ...pregunta, id: `q-as1-${indice + 1}` } })),
      { tipo: 'fin', recibidas: cantidad, faltan: 0 },
    ]
    await ruta.fulfill({ status: 200, contentType: 'application/x-ndjson', body: lineas.map((l) => `${JSON.stringify(l)}\n`).join('') })
  })

  await page.goto('/teacher?seccion=tareas&armar=1')
  await page.getByRole('button', { name: /Unidad 1:/ }).first().click()
  await page.getByRole('button', { name: /^Generar cuestionario/ }).click()
  await elegirYGenerar(page, 5)

  // Falló sin ninguna pregunta: mensaje simple, «Reintentar» como principal, sin «guardar» apagado ni borrador.
  await expect(page.getByText('Se cortó la conexión con la IA. Tocá Reintentar y lo pedimos de nuevo.')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText(/borrador/i)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Listo: guardar' })).toHaveCount(0)
  expect(borradoresCreados).toHaveLength(0)

  await page.getByRole('button', { name: 'Reintentar' }).click()
  await expect(page.getByRole('heading', { name: 'Revisá tu cuestionario (5)' })).toBeVisible({ timeout: 60_000 })
  expect(pedidos).toBe(2)

  const guardar = page.getByRole('button', { name: 'Listo: guardar' })
  await expect(guardar).toBeEnabled({ timeout: 60_000 })
  await guardar.click()

  // AS5: un solo «Mandar la tarea» (con el foco) y «Probarlo yo».
  const mandar = page.getByRole('button', { name: 'Mandar la tarea', exact: true })
  await expect(mandar).toBeVisible({ timeout: 60_000 })
  await expect(mandar).toBeFocused()
  await expect(page.getByRole('button', { name: 'Probarlo yo', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Compartir', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Asignar a un grupo', exact: true })).toHaveCount(0)
  } finally {
    await sql`DELETE FROM teacher_programs WHERE user_id = ${ID}`.catch(() => {})
  }
})
