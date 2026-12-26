import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { CURSOS_INSTITUTO } from '../lib/textos'
import { contenido, sqlDeStaging } from './ayudas'
import { HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { BASE } from './base'

/**
 * DD3 (C245) · El link de curso que no sirve vuelve al portal del instituto, no a la portada pública.
 * Sin sesión, con el Instituto Demo de staging, a 390 y a 1280. Un token inventado:
 *   - se ve el h1 «Este link no sirve» (sigue siendo un 404, sin decir el motivo);
 *   - «Ir al inicio» lleva a `/i/<slug>` y muestra el h1 del instituto;
 *   - axe sin serious ni critical y sin desborde horizontal;
 *   - la IA en 0: `ai_usage_log` queda igual y ninguna ruta de IA se pide.
 * No siembra nada (no hay sesión ni filas): el prefijo `stg-dd3-` solo vale para el token inventado; nada que limpiar,
 * pero el `afterAll` deja la comprobación de que la IA no se movió.
 *
 *   E2E_BASE=http://localhost:3000 npx playwright test e2e/dd3-link-que-no-sirve.spec.ts --workers=1 --retries=0   (con `npm run dev:staging`)
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const T = CURSOS_INSTITUTO.sumarse.linkNoSirve
const SLUG = 'instituto-demo'
const TOKEN = `stg-dd3-${Date.now().toString(36)}`
const RUTA = `/i/${SLUG}/c/${TOKEN}`
const ETIQUETAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']
const RUTAS_DE_IA = /\/api\/(generate-quiz|quiz\/grade|curriculum\/|autodidacta\/|i\/[^/]+\/pedir-materia)/

let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let iaAntes = -1
const filasDeIA = async () => Number(((await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log`) as { n: number }[])[0].n)

test.beforeAll(async () => {
  sql = await sqlDeStaging()
  iaAntes = await filasDeIA()
})
test.afterAll(async () => {
  expect(await filasDeIA(), 'ai_usage_log cambió').toBe(iaAntes)
})

async function sinDesborde(p: Page, etiqueta: string) {
  const { ancho, visible } = await p.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect.soft(ancho, `${etiqueta}: scrollWidth ${ancho} > clientWidth ${visible}`).toBeLessThanOrEqual(visible)
}

async function sinGraves(p: Page, etiqueta: string) {
  const { violations } = await new AxeBuilder({ page: p }).withTags(ETIQUETAS).exclude('nextjs-portal').analyze()
  const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(graves.map((v) => `${v.id} (${v.impact}) x${v.nodes.length}`), `${etiqueta}: violaciones serias o críticas`).toEqual([])
}

for (const ancho of [390, 1280]) {
  test(`${ancho} · el link que no sirve vuelve al portal del instituto`, async ({ browser }) => {
    const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: ancho === 390 ? 844 : 800 }, reducedMotion: 'reduce' })
    const page = await contexto.newPage()
    const iaPedida: string[] = []
    await page.route(RUTAS_DE_IA, (r) => {
      iaPedida.push(`${r.request().method()} ${new URL(r.request().url()).pathname}`)
      return r.abort('blockedbyclient')
    })
    try {
      const respuesta = await page.goto(RUTA)
      expect(respuesta?.status(), 'el link inventado sigue siendo un 404').toBe(404)
      await expect(contenido(page).getByRole('heading', { level: 1, name: T.titulo })).toBeVisible()
      await expect(contenido(page).getByText(T.detalle)).toBeVisible()
      await sinGraves(page, `link que no sirve · ${ancho}`)
      await sinDesborde(page, `link que no sirve · ${ancho}`)

      const volver = contenido(page).getByRole('link', { name: T.irAlInicio })
      await expect(volver).toHaveAttribute('href', `/i/${SLUG}`)
      // DD6 · Es el botón principal (44 px de área táctil), no una línea de texto suelta.
      expect((await volver.boundingBox())?.height ?? 0, 'el área táctil de «Ir al inicio»').toBeGreaterThanOrEqual(44)
      await volver.click()
      await page.waitForURL((u) => u.pathname === `/i/${SLUG}`)
      await expect(contenido(page).getByRole('heading', { level: 1, name: 'Instituto Demo' })).toBeVisible()
      await sinDesborde(page, `portal del instituto · ${ancho}`)
      expect(iaPedida, 'una ruta de IA se pidió').toEqual([])
    } finally {
      await contexto.close()
    }
  })
}
