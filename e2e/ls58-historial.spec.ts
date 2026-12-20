import { expect, test, type Page } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { carpetaDeCapturas } from './capturas'

/**
 * LS58 · «Ver intentos anteriores» en /history, de punta a punta, a 390 y 1280 px.
 *
 * Una alumna con cuenta y 45 intentos propios (datos ficticios «E2E LS58», borrados al final): `/api/quiz/history` trae de a 20.
 * Se prueba que el botón aparece cuando ya se ven los 20 primeros, que cada vez suma los siguientes sin repetir (20 + 20 + 5),
 * que el foco va al primero nuevo y que el botón desaparece al llegar al final. Con un filtro de materia activo, se mira qué pasa
 * cuando la página siguiente no trae filas de esa materia (no se cambia el filtro: se anota lo que se ve).
 * Sin IA: nada de esta pantalla la usa.
 *
 *   npx playwright test e2e/ls58-historial.spec.ts      (con `npm run dev:staging`)
 */
const SUFIJO = Date.now().toString(36)
const ALUMNA_ID = `stg-ls58-alumna-${SUFIJO}`
const ALGEBRA = 'E2E LS58 Álgebra'
const HISTORIA = 'E2E LS58 Historia'
const TOTAL = 45
/** Las 8 más recientes son de Historia: sólo están en la primera página. El resto, de Álgebra. */
const DE_HISTORIA = 8

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>
let sql: Sql

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  sql = await sqlDeStaging()
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ALUMNA_ID}, ${`${ALUMNA_ID}@staging.invalid`}, 'Alumna Prueba LS58', 'ALUMNO', true, NOW(), NOW())
  `
  await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at)
    SELECT ${ALUMNA_ID}, CASE WHEN i <= ${DE_HISTORIA} THEN ${HISTORIA} ELSE ${ALGEBRA} END, 'practico', ARRAY['Tema'], 4, 3, 1, 7.5, true,
           NOW() - (i * INTERVAL '1 hour')
    FROM generate_series(1, ${TOTAL}) AS i
  `
})

test.afterAll(async () => {
  await sql`DELETE FROM users WHERE id = ${ALUMNA_ID}`.catch(() => {})
})

const intentos = (page: Page) => page.locator('button[data-intento]')
const anteriores = (page: Page) => page.getByRole('button', { name: 'Ver intentos anteriores' })

async function abrirHistorial(page: Page) {
  await sinPrimeraVez(page.context())
  await page.goto('/')
  await entrarConId(page, ALUMNA_ID)
  await page.goto('/history')
  await expect(intentos(page).first()).toBeVisible({ timeout: 60_000 })
}

/** «Ver más» reparte de a 10 lo ya cargado: se aprieta hasta que sólo queda «Ver intentos anteriores». */
async function verTodoLoCargado(page: Page) {
  const verMas = page.getByRole('button', { name: 'Ver más', exact: true })
  while (await verMas.isVisible().catch(() => false)) {
    // LS207b: tras cada clic se espera a que la lista cambie (más filas o sin el botón); un `isVisible` instantáneo veía el botón viejo.
    const antes = await intentos(page).count()
    await verMas.click()
    await expect.poll(async () => (await intentos(page).count()) > antes || !(await verMas.isVisible().catch(() => false)), { timeout: 15_000 }).toBe(true)
  }
}

for (const ancho of [390, 1280]) {
  test.describe(`LS58 · ${ancho} px`, () => {
    test.use({ viewport: { width: ancho, height: 844 } })

    test('trae los anteriores de a 20, sin repetir, con el foco en el primero nuevo, y el botón desaparece al final', async ({ page }) => {
      const pedidos: string[] = []
      page.on('request', (r) => { if (r.url().includes('/api/quiz/history')) pedidos.push(new URL(r.url()).search) })
      await abrirHistorial(page)

      // Primera página: 20 en el servidor, de a 10 en pantalla. El botón de los anteriores todavía no está.
      await expect(intentos(page)).toHaveCount(10)
      await expect(anteriores(page)).toHaveCount(0)
      await verTodoLoCargado(page)
      await expect(intentos(page)).toHaveCount(20)
      await expect(anteriores(page)).toBeVisible()
      await page.screenshot({ path: carpetaDeCapturas(`ls58/boton-${ancho}.png`) })

      // Segunda página: 20 más.
      await anteriores(page).click()
      await expect(intentos(page)).toHaveCount(40)
      await expect.poll(() => page.evaluate(() => document.activeElement?.hasAttribute('data-intento'))).toBe(true)
      const enfocado = await page.evaluate(() => document.activeElement?.getAttribute('data-intento'))
      const ids = await intentos(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-intento')))
      expect(ids.indexOf(enfocado ?? null)).toBe(20)
      expect(new Set(ids).size).toBe(ids.length)
      await expect(anteriores(page)).toBeVisible()

      // Tercera y última: quedan 5; el botón se va.
      await anteriores(page).click()
      await expect(intentos(page)).toHaveCount(TOTAL)
      await expect(anteriores(page)).toHaveCount(0)
      const todos = await intentos(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-intento')))
      expect(new Set(todos).size).toBe(TOTAL)
      await page.screenshot({ path: carpetaDeCapturas(`ls58/final-${ancho}.png`) })

      // Un pedido de la primera página y dos con cursor (`antesDe=`), ni uno más.
      expect(pedidos.filter((q) => q.includes('antesDe='))).toHaveLength(2)
    })

    test('con un filtro de materia: la página siguiente puede no traer filas de esa materia; no queda un estado raro', async ({ page }) => {
      await abrirHistorial(page)
      const filtros = page.getByRole('group', { name: /filtr/i }).or(page.locator('[aria-label*="iltr"]')).first()
      await page.getByRole('button', { name: HISTORIA, exact: true }).first().click()
      await expect(intentos(page)).toHaveCount(DE_HISTORIA)
      await expect(anteriores(page)).toBeVisible()

      const antes = await intentos(page).count()
      let clics = 0
      while (await anteriores(page).isVisible().catch(() => false)) {
        const vistos = await intentos(page).count()
        await anteriores(page).click()
        clics += 1
        // Cada clic termina: o suma filas de la materia, o el botón sigue/desaparece, pero nunca queda «Buscando…» colgado.
        await expect(page.getByRole('button', { name: 'Buscando…' })).toHaveCount(0, { timeout: 15_000 })
        expect(await intentos(page).count()).toBeGreaterThanOrEqual(vistos)
        expect(clics).toBeLessThan(10)
      }
      test.info().annotations.push({ type: 'filtro de materia', description: `Historia: ${antes} filas al filtrar; ${clics} clic(s) en «Ver intentos anteriores» hasta que desaparece; ${await intentos(page).count()} filas al final.` })
      // Sin el aviso de falla de la app (el `role=alert` vacío de Next en desarrollo no cuenta).
      await expect(page.getByText('No pudimos traer los intentos anteriores')).toHaveCount(0)
      await page.screenshot({ path: carpetaDeCapturas(`ls58/filtro-${ancho}.png`) })
      void filtros
    })
  })
}
