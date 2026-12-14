// Tanda BL · BL4 — Las medidas de rendimiento en celular, compartidas por
// scripts/qa/rendimiento-celular.mjs (una página) y scripts/qa/vitales.mjs (la lista de páginas).
//
// Chromium de Playwright con pantalla de celular (390 × 844), CPU 4 veces más lenta y red
// «Fast 3G» de Chrome DevTools (562,5 ms de latencia, 1,4 Mbps de bajada, 675 Kbps de subida:
// la que pide el encargo). `4g-lenta` es la de AA3/AM8 (150 ms, 1,6 Mbps = la «Slow 4G» simulada de
// Lighthouse) y queda para comparar con las mediciones anteriores.
//
// Mide LCP, CLS, TBT (bloqueo del hilo), INP y los KB de JavaScript transferidos. El INP sale de
// PerformanceObserver de `event` (durationThreshold 16): se agrupan las entradas por `interactionId`
// y vale la peor interacción (con menos de 50, el INP es la peor). Para tener interacciones se toca
// la pantalla tres veces, con la pausa de un cuadro de por medio.

export const REDES = {
  '3g-rapida': { latency: 562.5, downloadThroughput: (1.4 * 1024 * 1024) / 8, uploadThroughput: (675 * 1024) / 8 },
  '4g-lenta': { latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 },
}

export const PANTALLA = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }

export const mediana = (valores) => {
  const orden = [...valores].filter((v) => v != null).sort((a, b) => a - b)
  return orden.length ? orden[Math.floor(orden.length / 2)] : null
}

/** El INP de una lista de entradas `event`: la peor interacción (agrupada por interactionId). */
export function inpDeEntradas(entradas) {
  const porInteraccion = new Map()
  for (const e of entradas) {
    if (!e.interactionId) continue
    porInteraccion.set(e.interactionId, Math.max(porInteraccion.get(e.interactionId) ?? 0, e.duration))
  }
  const duraciones = [...porInteraccion.values()].sort((a, b) => b - a)
  if (!duraciones.length) return null
  // Con 50 o más interacciones se descarta una por cada 50 (el percentil 98); acá hay muy pocas.
  return duraciones[Math.min(duraciones.length - 1, Math.floor(duraciones.length / 50))]
}

/**
 * Una carga en frío de `url`. `cookies`: las de sesión (Playwright). `toque`: selector que se toca para
 * medir el INP (si no existe, se toca el centro de la pantalla).
 */
export async function medirPagina(navegador, url, { cookies = [], red = '3g-rapida', cpu = 4, toque = 'h1', espera = 3000 } = {}) {
  const contexto = await navegador.newContext({
    ...PANTALLA,
    userAgent: 'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36',
  })
  try {
    if (cookies.length) await contexto.addCookies(cookies)
    const pagina = await contexto.newPage()
    const cdp = await contexto.newCDPSession(pagina)
    await cdp.send('Network.enable')
    const scripts = new Set()
    let bytesJs = 0
    cdp.on('Network.responseReceived', (e) => { if (e.type === 'Script') scripts.add(e.requestId) })
    cdp.on('Network.loadingFinished', (e) => { if (scripts.has(e.requestId)) bytesJs += e.encodedDataLength })
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
    await cdp.send('Network.emulateNetworkConditions', { offline: false, ...REDES[red] })
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu })
    await pagina.addInitScript(() => {
      window.__m = { lcp: 0, cls: 0, tbt: 0, eventos: [] }
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.lcp = e.startTime }).observe({ type: 'largest-contentful-paint', buffered: true })
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__m.cls += e.value }).observe({ type: 'layout-shift', buffered: true })
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.tbt += Math.max(0, e.duration - 50) }).observe({ type: 'longtask', buffered: true })
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.eventos.push({ duration: e.duration, interactionId: e.interactionId, name: e.name }) }).observe({ type: 'event', durationThreshold: 16, buffered: true })
    })
    await pagina.goto(url, { waitUntil: 'load', timeout: 120_000 })
    await pagina.waitForTimeout(espera)
    const finalUrl = pagina.url()
    // Tres toques para tener interacciones: en el elemento pedido o, si no hay, en el centro de la pantalla.
    for (let i = 0; i < 3; i++) {
      const caja = await pagina.locator(toque).first().boundingBox({ timeout: 1000 }).catch(() => null)
      const x = caja ? caja.x + Math.min(caja.width / 2, 40) : PANTALLA.viewport.width / 2
      const y = caja ? caja.y + Math.min(caja.height / 2, 12) : PANTALLA.viewport.height / 2
      if (y > 0 && y < PANTALLA.viewport.height) await pagina.touchscreen.tap(x, y).catch(() => {})
      else await pagina.touchscreen.tap(PANTALLA.viewport.width / 2, PANTALLA.viewport.height / 2).catch(() => {})
      await pagina.waitForTimeout(600)
    }
    const m = await pagina.evaluate(() => {
      const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0
      return { fcp, lcp: window.__m.lcp, cls: window.__m.cls, tbt: window.__m.tbt, eventos: window.__m.eventos }
    })
    return { fcp: m.fcp, lcp: m.lcp, cls: m.cls, tbt: m.tbt, inp: inpDeEntradas(m.eventos), js: Math.round(bytesJs / 1024), finalUrl }
  } finally {
    await contexto.close()
  }
}
