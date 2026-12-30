/**
 * EQF5 · En la app de verdad: la docente abre el link de su propio curso (lee que es suyo y va al curso) y prueba su tarea
 * (no queda guardada, y «Probarla de nuevo» repite sin pedirle preguntas a la IA). Con el curso cerrado, el link dice qué hacer.
 *
 * Datos «E2E AZ», creados y borrados acá. Sin IA: `generate-quiz` está cortado y se cuenta si alguien lo llama.
 *   E2E_BASE=http://localhost:3410 npx playwright test e2e/eqf5-la-docente-prueba-y-abre-su-link.spec.ts
 */
import { expect, test } from '@playwright/test'
import { contenido, sqlDeStaging } from './ayudas'
import { BASE, crearGrupoConTarea, HAY_STAGING, limpiar, MOTIVO_SIN_STAGING, saltearPrimeraVez, type Grupo } from './az-ayudas'
import { GRUPO, RESULTADOS } from '../lib/textos'

test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.use({ baseURL: BASE, trace: 'off' })

const SUFIJO = `${Date.now().toString(36)}eqf5`
let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let grupo: Grupo

test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000)
  sql = await sqlDeStaging()
  grupo = await crearGrupoConTarea(browser, sql, SUFIJO)
})
test.afterAll(async () => {
  await limpiar(sql, grupo?.docenteId ?? `stg-az-docente-${SUFIJO}`, [], grupo ? [grupo.docente] : [])
})

test('la docente abre su propio link: es suyo y va al curso', async () => {
  test.setTimeout(120_000)
  const page = await grupo.docente.newPage()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/aula/${grupo.codigo}`)
  await expect(page.getByText(/^Este es el link de tu (grupo|curso)\./)).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: /^Entrar/ })).toHaveCount(0)
  await page.getByRole('link', { name: /^Ir al (grupo|curso)$/ }).click()
  await expect(page).toHaveURL(new RegExp(`/teacher/grupos/${grupo.grupoId}`), { timeout: 60_000 })
  await page.close()
})

test('prueba su tarea: no se guarda y la repite sin IA', async () => {
  test.setTimeout(240_000)
  const page = await grupo.docente.newPage()
  let pedidosALaIA = 0
  await page.route(/\/api\/(generate-quiz|explain-error|quiz\/grade-short-answer|quiz\/revancha|quiz\/pista)/, (ruta) => {
    pedidosALaIA++
    return ruta.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"cortado por el test"}' })
  })
  await page.goto('/teacher?seccion=tareas')
  await saltearPrimeraVez(page)
  const quizId = ((await sql`SELECT teacher_quiz_id AS id FROM classroom_assignments WHERE classroom_id = ${grupo.grupoId}`) as { id: number }[])[0].id
  await contenido(page).getByRole('button', { name: /^Más acciones/ }).first().click()
  await page.getByRole('menuitem', { name: /^Probarl[oa]/ }).click()
  const capa = page.getByRole('dialog')
  const terminar = async () => {
    // Contesta cada pregunta con la primera opción hasta los resultados.
    await expect(async () => {
      if (await page.getByRole('heading', { name: RESULTADOS.prueba.titulo }).isVisible()) return
      const opcion = capa.getByRole('radio').first()
      if (await opcion.isVisible() && await opcion.isEnabled()) await opcion.click()
      const seguir = capa.getByRole('button', { name: /^(Verificar|Siguiente|Ver resultados)/ }).first()
      if (await seguir.isEnabled()) await seguir.click()
      await expect(page.getByRole('heading', { name: RESULTADOS.prueba.titulo })).toBeVisible({ timeout: 300 })
    }).toPass({ timeout: 90_000 })
  }
  await terminar()
  await expect(page.getByText(RESULTADOS.prueba.subtitulo)).toBeVisible()
  await page.getByRole('button', { name: RESULTADOS.prueba.otraVez }).click()
  await expect(page.getByRole('heading', { name: RESULTADOS.prueba.titulo })).toBeHidden()
  await terminar()
  expect(pedidosALaIA, 'probar la tarea no le pide nada a la IA').toBe(0)
  const guardados = (await sql`SELECT COUNT(*)::int AS n FROM quiz_attempts WHERE user_id = ${grupo.docenteId}`) as { n: number }[]
  expect(guardados[0].n, `no queda un intento a nombre de la docente (cuestionario ${quizId})`).toBe(0)
  await page.close()
})

test('con el curso cerrado, el link dice qué hacer', async ({ browser }) => {
  test.setTimeout(90_000)
  await sql`UPDATE classrooms SET status = 'closed' WHERE id = ${grupo.grupoId}`
  const visita = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 } })
  const page = await visita.newPage()
  await page.goto(`/aula/${grupo.codigo}`)
  await expect(page.getByText(GRUPO.cerradoQueHacer)).toBeVisible({ timeout: 60_000 })
  await visita.close()
})
