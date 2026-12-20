import AxeBuilder from '@axe-core/playwright'
import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { capturaCompleta, entrarConId } from './ayudas'

/**
 * CC3 · axe en las pantallas de BS3 (claro/oscuro × 390/1280). Sin IA, solo lectura (GET), sin crear datos.
 * Usa usuarios del seed de staging (los mismos de qa-l6pre-bs3). Falla con `serious`/`critical`; las `moderate`/`minor` se listan
 * como anotación y por consola. CC3_DIR cambia la carpeta de capturas (default docs/capturas/cc3).

 * /preparar va sin sesión: con cuenta redirige a /autodidacta (BI4, a propósito). reducedMotion: 'reduce' (la app lo respeta con
 * useReducedMotion) evita medir un fundido a mitad de camino: el contraste que cuenta es el del estado final.
 *   BV_ADMIN_ID: id del admin de staging (default stg-admin-qa).
 */
const DIR = process.env.CC3_DIR ?? 'docs/capturas/cc3'
mkdirSync(DIR, { recursive: true })
const ADMIN = process.env.BV_ADMIN_ID ?? 'stg-admin-qa'
const PANTALLAS: { nombre: string; ruta: string; usuario: string | null }[] = [
  { nombre: 'sign-in-dev', ruta: '/sign-in/dev', usuario: null },
  { nombre: 'profes', ruta: '/profes', usuario: null },
  { nombre: 'precios', ruta: '/precios', usuario: null },
  { nombre: 'probar', ruta: '/probar', usuario: null },
  { nombre: 'autodidacta', ruta: '/autodidacta', usuario: 'stg-demo-sofia' },
  { nombre: 'preparar', ruta: '/preparar', usuario: null },
  { nombre: 'history', ruta: '/history', usuario: 'stg-demo-sofia' },
  { nombre: 'admin-embudo', ruta: '/admin/embudo', usuario: ADMIN },
  { nombre: 'admin-instituciones', ruta: '/admin/instituciones', usuario: ADMIN },
  { nombre: 'ficha-alumno', ruta: '/teacher/alumnos/stg-demo-sofia', usuario: 'stg-user-0008' },
]
const ANCHOS = [390, 1280]
const TEMAS = ['claro', 'oscuro'] as const

async function modo(page: Page, m: 'claro' | 'oscuro') {
  await page.evaluate((x) => {
    try { localStorage.setItem('maestria-tema', x) } catch {}
    document.documentElement.setAttribute('data-theme', x)
  }, m)
  await page.waitForTimeout(300)
}

for (const p of PANTALLAS) {
  test(`axe · ${p.nombre}`, async ({ browser }, info) => {
    test.setTimeout(240_000)
    const ctx = await browser.newContext({ locale: 'es-AR', reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    // Solo lectura: cualquier escritura se aborta.
    await page.route('**/api/**', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort('blockedbyclient')))
    if (p.usuario) await entrarConId(page, p.usuario)
    for (const ancho of ANCHOS) {
      await page.setViewportSize({ width: ancho, height: ancho > 1000 ? 800 : 844 })
      const res = await page.goto(p.ruta, { waitUntil: 'load' })
      await page.waitForTimeout(1500)
      const etiqueta0 = `${p.nombre} ${ancho}`
      expect.soft(res?.status() ?? 0, `${etiqueta0}: estado HTTP`).toBeLessThan(400)
      expect.soft(new URL(page.url()).pathname, `${etiqueta0}: no redirigió`).toBe(new URL(p.ruta, 'http://x').pathname)
      for (const tema of TEMAS) {
        await modo(page, tema)
        await capturaCompleta(page, `${DIR}/${p.nombre}-${tema}-${ancho}.png`).catch(() => {})
        const { violations } = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
          .exclude('nextjs-portal')
          .analyze()
        const etiqueta = `${p.nombre} · ${tema} · ${ancho}`
        const resumen = (v: (typeof violations)[number]) =>
          `${v.id} (${v.impact}) x${v.nodes.length}: ${v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} :: ${(n.any[0]?.message ?? n.failureSummary ?? '').slice(0, 110).replace(/\s+/g, ' ')}`).join(' | ')}`
        const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
        const resto = violations.filter((v) => !(v.impact === 'serious' || v.impact === 'critical'))
        for (const v of resto) {
          const linea = `${etiqueta}: ${resumen(v)}`
          console.log(`[axe ${v.impact}] ${linea}`)
          info.annotations.push({ type: `axe-${v.impact}`, description: linea })
        }
        for (const v of graves) console.log(`[axe ${v.impact}] ${etiqueta}: ${resumen(v)}`)
        expect.soft(graves.map(resumen), `${etiqueta}: violaciones serious/critical`).toEqual([])
      }
    }
    await ctx.close()
  })
}
