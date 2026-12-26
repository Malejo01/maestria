/**
 * EQC6.5 · Una compu, dos cuentas: los temas para reforzar que quedaron en el navegador entran solo en la cuenta de quien los practicó.
 * Beto abre Mi progreso primero (lo de Ana no es suyo y no se pierde) y después Ana, en el mismo navegador.
 *
 * No usa IA: el almacén del navegador se siembra. Datos `eqc65-`; el afterAll borra lo que creó.
 *
 *   E2E_BASE=http://localhost:3400 npx playwright test e2e/eqc65-a-reforzar-de-quien-es.spec.ts
 */
import { expect, test, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'

const suf = Date.now().toString(36)
const ANA = `eqc65-ana-${suf}`
const BETO = `eqc65-beto-${suf}`
const TEMA_ANA = `eqc65 Fracciones ${suf}`
const TEMA_BETO = `eqc65 Potencias ${suf}`
const TEMA_SIN_DUENIO = `eqc65 Raíces ${suf}`

test.beforeAll(async () => {
  const sql = await sqlDeStaging()
  for (const [id, nombre] of [[ANA, 'eqc65 Ana Prueba'], [BETO, 'eqc65 Beto Prueba']]) {
    await sql`
      INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
      VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, 'ALUMNO', true, NOW(), NOW())
    `
  }
})

test.afterAll(async () => {
  const sql = await sqlDeStaging()
  await sql`DELETE FROM student_misconceptions WHERE user_id IN (${ANA}, ${BETO})`
  await sql`DELETE FROM users WHERE id IN (${ANA}, ${BETO})`
})

const temasEnLaBase = async (userId: string) => {
  const sql = await sqlDeStaging()
  const filas = (await sql`SELECT topic_name FROM student_misconceptions WHERE user_id = ${userId} ORDER BY topic_name`) as { topic_name: string }[]
  return filas.map((f) => f.topic_name)
}

/** Abre Mi progreso y espera a que el servidor conteste qué temas aceptó. */
async function abrirMiProgreso(page: Page) {
  const subida = page.waitForResponse((r) => r.url().includes('/api/student/a-reforzar') && r.request().method() === 'POST', { timeout: 90_000 })
  await page.goto('/history', { timeout: 90_000 })
  expect((await subida).ok()).toBe(true)
}

test('lo que practicó Ana no entra en la cuenta de Beto, y la espera', async ({ browser }) => {
  test.setTimeout(240_000)
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 800 }, locale: 'es-AR' })
  try {
    await sinPrimeraVez(contexto)
    const page = await contexto.newPage()
    await entrarConId(page, BETO)
    // Se siembra donde la app no corre: una página abierta escribe su propio estado al terminar de cargar y pisaría lo sembrado.
    await page.goto('/robots.txt', { timeout: 90_000 })
    const tema = (topicName: string, duenio?: string) => ({ topic: topicName, topicName, subject: 'Matemática', count: 1, ...(duenio ? { duenio } : {}) })
    await page.evaluate((weakPoints) => {
      const userProgress = { streak: 0, lastAttemptDate: null, weakPoints, subjectProgress: {}, subjectAverages: {}, subjectAttemptCounts: {}, usedQuestionIds: [] }
      localStorage.setItem('maestria-storage', JSON.stringify({ state: { userProgress }, version: 0 }))
    }, [tema(TEMA_ANA, ANA), tema(TEMA_BETO, BETO), tema(TEMA_SIN_DUENIO)])

    await abrirMiProgreso(page)
    await page.getByRole('tab', { name: 'Errores que se repiten (1)' }).click({ timeout: 60_000 })
    await contenido(page).getByRole('button', { name: /^Ver/ }).click()
    await expect(page.getByRole('dialog')).toContainText(TEMA_BETO)
    await expect(page.locator('body')).not.toContainText(TEMA_ANA) // fuera de #contenido: también se mira la barra.
    expect(await temasEnLaBase(BETO)).toEqual([TEMA_BETO])
    expect(await temasEnLaBase(ANA)).toEqual([])

    await contexto.clearCookies()
    await entrarConId(page, ANA)
    await abrirMiProgreso(page)
    await page.getByRole('tab', { name: 'Errores que se repiten (1)' }).click({ timeout: 60_000 })
    await contenido(page).getByRole('button', { name: /^Ver/ }).click()
    await expect(page.getByRole('dialog')).toContainText(TEMA_ANA)
    expect(await temasEnLaBase(ANA)).toEqual([TEMA_ANA])
    expect(await temasEnLaBase(BETO)).toEqual([TEMA_BETO])
  } finally {
    await contexto.close()
  }
})
