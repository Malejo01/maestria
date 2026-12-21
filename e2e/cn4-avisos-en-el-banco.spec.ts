import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BANCO_GUARDADAS as G } from '../lib/textos'
import { BASE } from './base'

/**
 * CN4 · Los avisos de claves en el Banco (docs/tandas/tanda-cn-2026-12-20.md, C94). Sin IA.
 *
 * Una docente (`stg-cn4-docente-<sufijo>`, @staging.invalid) con dos preguntas guardadas sembradas por SQL: una con la correcta
 * larga (48 contra 12) y otra pareja. En el Banco el aviso está solo en la primera; «Editar», acortar la opción, el aviso se va;
 * «Guardar», y la tarjeta ya no tiene aviso. axe sin serious ni critical, en claro y en oscuro. A 1280 y a 390 px.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cn4-avisos-en-el-banco.spec.ts --workers=1
 */
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-cn4-docente-${SUFIJO}`
const MATERIA = `E2E CN4 Matemática ${SUFIJO}`
const GRAVES = new Set(['critical', 'serious'])

const sqlPromesa = sqlDeStaging()
let programaId = 0

const larga = (n: number) => ({
  id: `cn4-larga-${n}`,
  type: 'multiple_choice',
  topic: 't',
  topicName: 'Sumas',
  question: `¿Cuánto es la suma número ${n} del grupo?`,
  options: ['9'.repeat(48), '1'.repeat(12), '2'.repeat(12), '3'.repeat(12)],
  correctAnswer: 0,
  explanation: 'Porque sí.',
})
const pareja = (n: number) => ({
  id: `cn4-pareja-${n}`,
  type: 'multiple_choice',
  topic: 't',
  topicName: 'Sumas',
  question: `¿Cuánto es la resta número ${n} del grupo?`,
  options: ['4'.repeat(12), '5'.repeat(12), '6'.repeat(12), '7'.repeat(12)],
  correctAnswer: 1,
  explanation: 'Porque sí.',
})

test.describe.configure({ mode: 'serial' })

async function sembrar(sql: Awaited<typeof sqlPromesa>, n: number) {
  for (const [i, p] of [larga(n), pareja(n)].entries()) {
    await sql`
      INSERT INTO banco_guardadas (teacher_id, huella, pregunta, tipo, materia_id, materia, tema)
      VALUES (${DOCENTE_ID}, ${`cn4-${SUFIJO}-${n}-${i}`}, ${JSON.stringify(p)}::jsonb, 'multiple_choice', ${programaId}, ${MATERIA}, 'Sumas')
    `
  }
}

test.beforeAll(async () => {
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba CN4', 'DOCENTE', true, 'particular', NOW(), NOW())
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
  test(`el aviso sale en el Banco a ${ancho} px, se va al editar y la tarjeta queda limpia`, async ({ browser }) => {
    test.setTimeout(180_000)
    const sql = await sqlPromesa
    await sembrar(sql, i + 1)
    const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 900 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
    try {
      await sinPrimeraVez(ctx)
      const page = await ctx.newPage()
      await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (boton) => boton.click())
      await page.goto('/')
      await entrarConId(page, DOCENTE_ID)
      await page.goto('/teacher/banco')

      const tarjetaLarga = page.locator('li[data-pregunta-del-banco]', { hasText: `suma número ${i + 1} del grupo` })
      const tarjetaPareja = page.locator('li[data-pregunta-del-banco]', { hasText: `resta número ${i + 1} del grupo` })
      await expect(tarjetaLarga).toBeVisible({ timeout: 60_000 })
      await expect(tarjetaLarga.locator('[data-aviso-de-clave]')).toHaveCount(1)
      await expect(tarjetaPareja.locator('[data-aviso-de-clave]')).toHaveCount(0)
      // CN6b · el aviso ocupa todo el ancho de la tarjeta, no la columna angosta de texto.
      const cajaAviso = await tarjetaLarga.locator('[data-aviso-de-clave]').boundingBox()
      const cajaTarjeta = await tarjetaLarga.boundingBox()
      expect(cajaAviso!.width).toBeGreaterThanOrEqual(cajaTarjeta!.width * 0.8)
      // Sin «Editar» propio: el único «Editar» de la tarjeta es el de la guardada.
      await expect(tarjetaLarga.locator('[data-aviso-de-clave]').getByRole('button')).toHaveCount(0)
      await expect(tarjetaLarga.getByRole('button', { name: new RegExp(`^${G.editar}`) })).toHaveCount(1)

      for (const tema of ['claro', 'oscuro']) {
        await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), tema)
        await page.waitForTimeout(300)
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
        expect.soft(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), `axe en ${tema}`).toEqual([])
      }
      await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'claro'))

      await tarjetaLarga.getByRole('button', { name: new RegExp(`^${G.editar}`) }).click()
      const dialogo = page.getByRole('dialog')
      await expect(dialogo.locator('[data-aviso-de-clave]')).toHaveCount(1)
      await expect(dialogo.locator('[data-aviso-de-clave]').getByRole('button')).toHaveCount(0)
      await expect(dialogo.getByRole('button', { name: G.guardar2 })).toBeEnabled()

      const campo = dialogo.locator('input[value^="99999"]').first()
      await campo.fill('9'.repeat(13))
      await expect(dialogo.locator('[data-aviso-de-clave]')).toHaveCount(0)
      await campo.fill('9'.repeat(48))
      await expect(dialogo.locator('[data-aviso-de-clave]')).toHaveCount(1)
      await campo.fill('9'.repeat(13))
      await dialogo.getByRole('button', { name: G.guardar2 }).click()

      await expect(page.getByText(G.editada)).toBeVisible({ timeout: 30_000 })
      await expect(tarjetaLarga.locator('[data-aviso-de-clave]')).toHaveCount(0)
    } finally {
      await ctx.close()
    }
  })
}
