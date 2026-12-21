import AxeBuilder from '@axe-core/playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { test, type Page } from '@playwright/test'
import { capturaCompleta, entrarConId } from './ayudas'
import { carpetaDeCapturas } from './capturas'

/**
 * QA loop6/pre · BS3: axe en claro y oscuro + capturas, SIN IA, solo lectura (GET).
 *   QA_USUARIOS: ids del seed de staging. QA_DIR: carpeta de capturas (default docs/capturas/bs3).
 *   QA_SIN_AXE=1 para solo capturar (el «antes» en :3000).
 */
const DIR = process.env.QA_DIR ?? carpetaDeCapturas('bs3')
mkdirSync(DIR, { recursive: true })
const ADMIN = process.env.BV_ADMIN_ID ?? 'stg-admin-qa'
const GRUPOS: { usuario: string | null; pantallas: [string, string][] }[] = [
  { usuario: null, pantallas: [['sign-in-dev', '/sign-in/dev'], ['profes', '/profes'], ['precios', '/precios'], ['probar', '/probar']] },
  { usuario: 'stg-demo-sofia', pantallas: [['autodidacta', '/autodidacta'], ['preparar', '/preparar'], ['history', '/history']] },
  { usuario: ADMIN, pantallas: [['admin-embudo', '/admin/embudo'], ['admin-instituciones', '/admin/instituciones']] },
  { usuario: 'stg-user-0008', pantallas: [['ficha-alumno', '/teacher/alumnos/stg-demo-sofia']] },
]
const hallazgos: unknown[] = []
const estados: string[] = []

async function modo(page: Page, m: 'claro' | 'oscuro') {
  await page.evaluate((x) => {
    try { localStorage.setItem('maestria-tema', x) } catch {}
    document.documentElement.setAttribute('data-theme', x)
  }, m)
  await page.waitForTimeout(300)
}

test('BS3 axe + capturas', async ({ browser }) => {
  test.setTimeout(900_000)
  for (const g of GRUPOS) {
    const ctx = await browser.newContext({ locale: 'es-AR' })
    const page = await ctx.newPage()
    await page.route('**/api/**', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort('blockedbyclient')))
    if (g.usuario) await entrarConId(page, g.usuario)
    for (const [nombre, ruta] of g.pantallas) {
      for (const ancho of [390, 1280]) {
        await page.setViewportSize({ width: ancho, height: ancho > 1000 ? 800 : 844 })
        const res = await page.goto(ruta, { waitUntil: 'load' }).catch((e) => { estados.push(`${nombre}: ${e.message}`); return null })
        await page.waitForTimeout(1500)
        estados.push(`${nombre} ${ancho}: ${res?.status()} → ${new URL(page.url()).pathname}`)
        for (const m of ['claro', 'oscuro'] as const) {
          await modo(page, m)
          await capturaCompleta(page, `${DIR}/${nombre}-${m}-${ancho}.png`).catch(() => {})
          if (process.env.QA_SIN_AXE) continue
          const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).exclude('nextjs-portal').analyze()
          for (const v of violations) {
            if (v.id === 'color-contrast' || v.id === 'non-text-contrast' || v.impact === 'serious' || v.impact === 'critical')
              hallazgos.push({ nombre, ancho, tema: m, id: v.id, impact: v.impact, n: v.nodes.length, ej: v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} :: ${(n.any[0]?.message ?? '').slice(0, 110)}`) })
          }
        }
      }
    }
    await ctx.close()
  }
  writeFileSync(`${DIR}/_axe.json`, JSON.stringify({ estados, hallazgos }, null, 1))
})
