import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { elegirYGenerar, entrarConId, preguntasSimuladas, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { AVISOS_DE_CLAVE } from '../lib/textos'
import { BASE } from './base'

/**
 * CM4 · Los avisos de claves también al armar, en la revisión en vivo (docs/tandas/tanda-cm-2026-12-20.md, C87). Sin IA.
 *
 * Una docente (`stg-cm4-docente-<sufijo>`, @staging.invalid) con una materia sembrada por SQL. `/api/generate-quiz` se ataja con
 * 3 preguntas de un fixture: la 2 con la correcta de 48 caracteres y distractores de 12.
 *   En Armar, el aviso está en esa pregunta y no en las otras · «Editar», acortar la opción y «Aplicar cambios»: el aviso se va ·
 *   no se guarda nada · axe sin serious ni critical, en claro y en oscuro. A 1280 y a 390 px.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cm4-avisos-al-armar.spec.ts --workers=1
 */
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-cm4-docente-${SUFIJO}`
const MATERIA = `E2E CM4 Matemática ${SUFIJO}`
const GRAVES = new Set(['critical', 'serious'])

const sqlPromesa = sqlDeStaging()

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba CM4', 'DOCENTE', true, 'particular', NOW(), NOW())
  `
  await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units)
    VALUES (${DOCENTE_ID}, ${MATERIA}, '{}'::jsonb, ${JSON.stringify([{ name: 'Unidad 1', topics: [{ id: 't', name: 'Sumas' }] }])}::jsonb)
  `
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await sql`DELETE FROM teacher_quizzes WHERE user_id = ${DOCENTE_ID}`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${DOCENTE_ID}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ${DOCENTE_ID}`.catch(() => {})
})

for (const ancho of [1280, 390]) {
  test(`el aviso sale al armar a ${ancho} px, se va al editar y no guarda nada`, async ({ browser }) => {
    test.setTimeout(180_000)
    const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 900 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
    try {
      await sinPrimeraVez(ctx)
      const page = await ctx.newPage()
      await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (boton) => boton.click())
      await page.route('**/api/generate-quiz', async (ruta) => {
        const preguntas = preguntasSimuladas(5)
        preguntas[1].options = ['9'.repeat(48), '1'.repeat(12), '2'.repeat(12), '3'.repeat(12)]
        await ruta.fulfill({ json: { questions: preguntas } })
      })
      await page.goto('/')
      await entrarConId(page, DOCENTE_ID)
      await page.goto('/teacher?seccion=tareas&armar=1')
      await page.getByRole('button', { name: /Unidad 1/ }).first().click()
      await page.getByRole('button', { name: /^Generar cuestionario/ }).click()
      await elegirYGenerar(page, 5)

      await expect(page.getByRole('heading', { name: 'Revisá tu cuestionario (5)' })).toBeVisible({ timeout: 60_000 })
      const avisos = page.locator('[data-aviso-de-clave]')
      await expect(avisos).toHaveCount(1)
      await expect(avisos.first()).toContainText(AVISOS_DE_CLAVE.reglas.sesgo_de_longitud)
      await expect(page.locator('[data-pregunta-id]').nth(1).locator('[data-aviso-de-clave]')).toHaveCount(1)
      await expect(page.getByRole('button', { name: 'Listo: guardar' })).toBeEnabled()

      // axe, en claro y en oscuro.
      for (const tema of ['claro', 'oscuro']) {
        await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), tema)
        // Como cc3-axe-bs3: el cambio de tema tiene transición; axe mide después de que termina (si no, a veces mide colores a medio camino).
        await page.waitForTimeout(300)
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
        expect.soft(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), `axe en ${tema}`).toEqual([])
      }
      await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'claro'))

      // «Editar» del aviso, acortar la correcta y «Aplicar cambios».
      await avisos.first().getByRole('button', { name: /Editar las opciones/ }).click()
      // CL6a: el aviso sigue a la vista, sin su «Editar», y el foco está dentro del editor.
      await expect(page.locator('[data-aviso-de-clave]')).toHaveCount(1)
      await expect(page.locator('[data-aviso-de-clave]').getByRole('button')).toHaveCount(0)
      await expect(page.locator('[data-editor-de]:focus-within')).toHaveCount(1)
      const campo = page.locator('input[value^="99999"]').first()
      await campo.fill('9'.repeat(13))
      await expect(page.locator('[data-aviso-de-clave]')).toHaveCount(0)
      await page.getByRole('button', { name: 'Aplicar cambios' }).click()
      await expect(page.locator('[data-aviso-de-clave]')).toHaveCount(0)
      // Sin guardar: sigue la revisión y el cuestionario no se guardó.
      await expect(page.getByRole('button', { name: 'Listo: guardar' })).toBeEnabled()
    } finally {
      await ctx.close()
    }
  })
}
