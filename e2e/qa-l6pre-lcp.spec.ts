import { test } from '@playwright/test'

/** QA loop6/pre · LCP a 390 px de /profes y variantes (3 corridas). En dev es pesimista. */
const RUTAS = ['/profes', '/profes?a=1', '/profes?a=2', '/profes?a=3', '/profes?utm_content=a2-test']
test('LCP /profes a 390', async ({ browser }) => {
  test.setTimeout(600_000)
  const out: Record<string, number[]> = {}
  for (const r of RUTAS) {
    out[r] = []
    for (let i = 0; i < 3; i++) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-AR' })
      const p = await ctx.newPage()
      await p.route(/facebook\.(com|net)|connect\.facebook/, (x) => x.abort())
      await p.addInitScript(() => {
        const w = window as unknown as { __lcp: number }
        w.__lcp = 0
        new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__lcp = e.startTime }).observe({ type: 'largest-contentful-paint', buffered: true })
      })
      await p.goto(r, { waitUntil: 'load' })
      await p.waitForTimeout(2500)
      await p.mouse.click(5, 5).catch(() => {}) // el LCP se fija al primer input
      out[r].push(Math.round(await p.evaluate(() => (window as unknown as { __lcp: number }).__lcp)))
      await ctx.close()
    }
  }
  console.log('LCP_RESULT ' + JSON.stringify(out))
})
