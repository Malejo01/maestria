import { expect, test } from '@playwright/test'
import { DOCENTE, entrarComo, simularGeneracion } from './ayudas'

/**
 * AM5 · «Primero revisar, después guardar»: generar → revisar → guardar, con la
 * IA simulada en el navegador (`simularGeneracion`): USD 0.
 *
 * [BLOQUEADO EN EL CI DE GITHUB] Necesita `npm run dev:staging` (ingreso de
 * desarrollo y base de staging con la migración 058). Se corre a mano:
 *
 *   npx playwright test e2e/am5-revisar.spec.ts
 *
 * Usa a Irina (docente del seed) y borra el cuestionario que crea al final.
 */
test('el docente genera, revisa y recién después guarda', async ({ page }) => {
  test.setTimeout(180_000)
  await simularGeneracion(page)
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (boton) => {
    await boton.click()
  })
  await page.goto('/')
  await entrarComo(page, DOCENTE)

  let quizId = 0
  page.on('response', async (respuesta) => {
    if (respuesta.url().endsWith('/api/teacher/quizzes') && respuesta.request().method() === 'POST') {
      const cuerpo = (await respuesta.json().catch(() => null)) as { quiz?: { id?: number } } | null
      if (cuerpo?.quiz?.id) quizId = cuerpo.quiz.id
    }
  })

  try {
    // Generar: una materia, un tema, cinco preguntas.
    await page.goto('/teacher?seccion=materias')
    await page.getByRole('button', { name: 'Crear cuestionario' }).first().click()
    await page.getByRole('button', { name: /^Unidad 1:/ }).first().click()
    await page.getByRole('button', { name: /^Generar cuestionario/ }).click()
    await page.getByRole('spinbutton', { name: 'Cantidad de preguntas' }).fill('5')
    await page.getByRole('button', { name: /^(Teoría|Teórico|Ejercicios|Examen práctico|Práctico:)/ }).first().click()

    // Revisar: se abre la pantalla y las preguntas están a la vista, con Editar, Rehacer y Borrar.
    await expect(page.getByRole('heading', { name: 'Revisá tu cuestionario (5)' })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText('Pregunta de prueba 1', { exact: false }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Editar la pregunta 1' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Rehacer la pregunta 1' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Borrar la pregunta 1' })).toBeVisible()
    // Todavía no se puede asignar ni compartir.
    await expect(page.getByRole('button', { name: 'Asignar a un grupo' })).toHaveCount(0)

    // Se borra una y queda en cuatro.
    await page.getByRole('button', { name: 'Borrar la pregunta 5' }).click()
    await expect(page.getByRole('button', { name: 'Borrar la pregunta 5' })).toHaveCount(0)

    // Guardar: recién ahí aparecen las acciones de después.
    await page.getByRole('button', { name: 'Listo: guardar' }).click()
    await expect(page.getByRole('button', { name: 'Asignar a un grupo' })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByRole('button', { name: 'Compartir' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Probarlo yo' })).toBeVisible()
    expect(quizId, 'el cuestionario creado').toBeGreaterThan(0)

    // Ya no es un borrador: la API lo deja asignar (un borrador daría 409).
    const dato = await page.request.get(`/api/teacher/quizzes/${quizId}`)
    expect(dato.ok()).toBe(true)
    const { quiz } = (await dato.json()) as { quiz: { borrador: string | null; question_count: number } }
    expect(quiz.borrador).not.toBe('true')
    expect(quiz.question_count).toBe(4)
  } finally {
    if (quizId) await page.request.delete(`/api/teacher/quizzes/${quizId}`)
  }
})
