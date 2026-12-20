import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BANCO_GUARDADAS as G } from '../lib/textos'
import { BASE } from './base'

/**
 * CO4 · El Banco filtra «Solo con aviso de clave» (docs/tandas/tanda-co-2026-12-20.md, C102). Sin IA.
 *
 * Una docente (`stg-co4-docente-<sufijo>`, @staging.invalid) con 4 guardadas sembradas por SQL: 2 con la correcta larga (48 contra 12)
 * y 2 parejas. «Solo con aviso de clave (2)» deja 2; «Editar» en una, acortar, «Guardar» y el conteo pasa a 1 (la tarjeta sale
 * de la lista). axe sin serious ni critical, en claro y en oscuro. A 1280 y a 390 px. Las capturas van a `testInfo.outputPath`.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/co4-filtro-con-aviso.spec.ts --workers=1
 */
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-co4-docente-${SUFIJO}`
const MATERIA = `E2E CO4 Matemática ${SUFIJO}`
const GRAVES = new Set(['critical', 'serious'])

const sqlPromesa = sqlDeStaging()
let programaId = 0

const pregunta = (clave: string, n: number, larga: boolean) => ({
  id: `co4-${clave}-${n}`,
  type: 'multiple_choice',
  topic: 't',
  topicName: 'Sumas',
  question: `¿Cuánto es la ${clave} número ${n} del grupo?`,
  options: [larga ? '9'.repeat(48) : '4'.repeat(12), '1'.repeat(12), '2'.repeat(12), '3'.repeat(12)],
  correctAnswer: 0,
  explanation: 'Porque sí.',
})

test.describe.configure({ mode: 'serial' })

async function sembrar(sql: Awaited<typeof sqlPromesa>, n: number) {
  // Cada ancho arranca con su Banco: sin esto el segundo ve también las 4 del primero.
  await sql`DELETE FROM banco_guardadas WHERE teacher_id = ${DOCENTE_ID}`
  const todas = [pregunta('suma', n, true), pregunta('multiplicación', n, true), pregunta('resta', n, false), pregunta('división', n, false)]
  for (const [i, p] of todas.entries()) {
    await sql`
      INSERT INTO banco_guardadas (teacher_id, huella, pregunta, tipo, materia_id, materia, tema)
      VALUES (${DOCENTE_ID}, ${`co4-${SUFIJO}-${n}-${i}`}, ${JSON.stringify(p)}::jsonb, 'multiple_choice', ${programaId}, ${MATERIA}, 'Sumas')
    `
  }
}

test.beforeAll(async () => {
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba CO4', 'DOCENTE', true, 'particular', NOW(), NOW())
  `
  const [programa] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units)
    VALUES (${DOCENTE_ID}, ${MATERIA}, '{}'::jsonb, ${JSON.stringify([{ name: 'Unidad 1', topics: [{ id: 't', name: 'Sumas' }] }])}::jsonb)
    RETURNING id
  `) as { id: number }[]
  programaId = Number(programa.id)
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await sql`DELETE FROM banco_guardadas WHERE teacher_id = ${DOCENTE_ID}`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${DOCENTE_ID}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ${DOCENTE_ID}`.catch(() => {})
})

for (const [i, ancho] of [1280, 390].entries()) {
  test(`el filtro «con aviso» deja las 2, baja a 1 al editar y pasa axe a ${ancho} px`, async ({ browser }, testInfo) => {
    test.setTimeout(180_000)
    const n = i + 1
    const sql = await sqlPromesa
    await sembrar(sql, n)
    const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 900 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
    try {
      await sinPrimeraVez(ctx)
      const page = await ctx.newPage()
      await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (boton) => boton.click())
      await page.goto('/')
      await entrarConId(page, DOCENTE_ID)
      await page.goto('/teacher/banco')

      const tarjetas = page.locator('li[data-pregunta-del-banco]')
      const tarjeta = (clave: string) => tarjetas.filter({ hasText: `${clave} número ${n} del grupo` })
      await expect(tarjetas).toHaveCount(4, { timeout: 60_000 })

      const casilla = page.getByRole('checkbox', { name: G.soloConAviso(2) })
      await expect(casilla).toBeVisible()
      expect((await casilla.locator('xpath=ancestor::label').boundingBox())!.height).toBeGreaterThanOrEqual(44)
      await casilla.check()
      await expect(tarjetas).toHaveCount(2)
      await expect(tarjeta('suma')).toHaveCount(1)
      await expect(tarjeta('multiplicación')).toHaveCount(1)
      await expect(page.locator('[data-aviso-de-clave]')).toHaveCount(2)
      await page.screenshot({ path: testInfo.outputPath(`filtro-con-aviso-${ancho}.png`) })

      for (const tema of ['claro', 'oscuro']) {
        await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), tema)
        await page.waitForTimeout(300)
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
        expect.soft(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), `axe en ${tema}`).toEqual([])
      }
      await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'claro'))

      await tarjeta('suma').getByRole('button', { name: new RegExp(`^${G.editar}`) }).click()
      const dialogo = page.getByRole('dialog')
      await dialogo.locator('input[value^="99999"]').first().fill('9'.repeat(13))
      await dialogo.getByRole('button', { name: G.guardar2 }).click()

      await expect(page.getByText(G.editada)).toBeVisible({ timeout: 30_000 })
      await expect(page.getByRole('checkbox', { name: G.soloConAviso(1) })).toBeChecked()
      await expect(tarjetas).toHaveCount(1)
      await expect(tarjeta('multiplicación')).toHaveCount(1)
      await expect(tarjeta('suma')).toHaveCount(0)

      // Sin el filtro, el Banco sigue entero (las 4, ahora una sola con aviso).
      await page.getByRole('checkbox', { name: G.soloConAviso(1) }).uncheck()
      await expect(tarjetas).toHaveCount(4)
    } finally {
      await ctx.close()
    }
  })
}
