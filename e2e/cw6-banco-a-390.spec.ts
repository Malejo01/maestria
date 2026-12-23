import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'
import { huellaDePregunta } from '../lib/banco-huella'

/**
 * CW6 · El Banco a 390 px: el enunciado de una guardada larga ocupa todo el ancho de la tarjeta y «Editar» / «Sacar del banco»
 * quedan en una fila debajo; a 1280 siguen a la derecha. Sin IA. Datos `stg-cw6-`, con limpieza al final.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cw6-banco-a-390.spec.ts --workers=1
 */
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-cw6-docente-${SUFIJO}`
const MATERIA = `E2E CW6 Matemática ${SUFIJO}`
const GRAVES = new Set(['critical', 'serious'])
const ENUNCIADO = `¿Cuánto vale la expresión del caso cw6-${SUFIJO} si se suma, se resta y se vuelve a sumar cada uno de los términos del enunciado, en el orden en que aparecen, y después se divide el total por la cantidad de términos?`

const sqlPromesa = sqlDeStaging()

test.beforeAll(async () => {
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba CW6', 'DOCENTE', true, 'particular', NOW(), NOW())
  `
  const [programa] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units)
    VALUES (${DOCENTE_ID}, ${MATERIA}, '{}'::jsonb, ${JSON.stringify([{ name: 'Unidad 1', topics: [{ id: 't', name: 'Sumas' }] }])}::jsonb)
    RETURNING id
  `) as { id: number }[]
  const p = {
    id: 'cw6-q1',
    type: 'multiple_choice',
    topic: 't',
    topicName: 'Sumas',
    question: ENUNCIADO,
    options: ['4'.repeat(12), '5'.repeat(12), '6'.repeat(12), '7'.repeat(12)],
    correctAnswer: 1,
    explanation: 'Porque sí.',
  }
  await sql`
    INSERT INTO banco_guardadas (teacher_id, huella, pregunta, tipo, materia_id, materia, tema)
    VALUES (${DOCENTE_ID}, ${huellaDePregunta(p)}, ${JSON.stringify(p)}::jsonb, ${p.type}, ${programa.id}, ${MATERIA}, 'Sumas')
  `
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await sql`DELETE FROM banco_guardadas WHERE teacher_id = ${DOCENTE_ID}`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${DOCENTE_ID}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ${DOCENTE_ID}`.catch(() => {})
})

for (const ancho of [390, 1280]) {
  test(`el enunciado de una guardada larga y sus acciones a ${ancho} px`, async ({ browser }) => {
    test.setTimeout(180_000)
    const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 900 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
    try {
      await sinPrimeraVez(ctx)
      const page = await ctx.newPage()
      let llamadasDeIA = 0
      page.on('request', (r) => {
        if (/\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/.test(r.url())) llamadasDeIA++
      })
      await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), (boton) => boton.click())
      await page.goto('/')
      await entrarConId(page, DOCENTE_ID)
      await page.goto('/teacher/banco')

      const tarjeta = page.locator('li[data-pregunta-del-banco]', { hasText: `caso cw6-${SUFIJO}` })
      await expect(tarjeta).toBeVisible({ timeout: 60_000 })
      const enunciado = tarjeta.locator('p').first()
      const editar = tarjeta.getByRole('button', { name: /^Editar/ })
      const sacar = tarjeta.getByRole('button', { name: /^Sacar del banco/ })
      const caja = async (l: typeof enunciado) => (await l.boundingBox())!

      for (const tema of ['claro', 'oscuro']) {
        await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), tema)
        await page.waitForTimeout(300)
        const e = await caja(enunciado)
        const t = await caja(tarjeta)
        const b = await caja(editar)
        const s = await caja(sacar)
        if (ancho === 390) {
          expect(e.width, `el enunciado mide ${e.width} de ${t.width} (${tema})`).toBeGreaterThanOrEqual(t.width * 0.8)
          expect(b.y, `«Editar» debajo del enunciado (${tema})`).toBeGreaterThanOrEqual(e.y + e.height)
          expect(s.y, `«Sacar del banco» debajo del enunciado (${tema})`).toBeGreaterThanOrEqual(e.y + e.height)
        } else {
          expect(b.x, `«Editar» a la derecha del enunciado (${tema})`).toBeGreaterThanOrEqual(e.x + e.width)
          expect(s.x).toBeGreaterThanOrEqual(e.x + e.width)
          expect(Math.abs(b.y - e.y), `«Editar» arriba, a la altura de la primera línea (${tema})`).toBeLessThanOrEqual(2)
          // CW7 · P2-4: los dos botones de la columna miden lo mismo.
          expect(Math.abs(b.width - s.width), `«Editar» y «Sacar del banco» con el mismo ancho (${tema})`).toBeLessThanOrEqual(1)
        }
        const { ancho: scroll, visible } = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
        expect(scroll, `desborde horizontal (${tema})`).toBeLessThanOrEqual(visible)
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
        expect.soft(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), `axe en ${tema}`).toEqual([])
      }
      expect(llamadasDeIA).toBe(0)
    } finally {
      await ctx.close()
    }
  })
}
