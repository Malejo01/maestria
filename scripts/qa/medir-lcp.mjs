/**
 * L60-2 · LCP de las páginas de anuncio en un celular, sin Lighthouse: Chromium con 390×844 a DPR 3, red tipo Slow 4G
 * (1,6 Mbps de bajada, 150 ms) y CPU 4× por CDP. Cada corrida es en frío (contexto nuevo, sin caché). Solo lee.
 *
 *   node scripts/qa/medir-lcp.mjs [--base=http://localhost:3100] [--corridas=5] [--rutas=/profes,/alumnos]
 *
 * Los números valen contra el build (`next start`): en `next dev` el JS pesa varias veces más. El TBT es aproximado (lo que
 * cada tarea larga pasa de 50 ms, desde el primer pintado hasta 3 s después de `load`), no el de Lighthouse.
 */
import { chromium } from '@playwright/test'

const arg = (nombre, porDefecto) => process.argv.find((a) => a.startsWith(`--${nombre}=`))?.slice(nombre.length + 3) ?? porDefecto
const BASE = arg('base', 'http://localhost:3100').replace(/\/+$/, '')
const CORRIDAS = Math.max(1, Number(arg('corridas', '5')) || 5)
const RUTAS = arg('rutas', '/profes,/alumnos,/institutos,/cursos').split(',').filter(Boolean)

const RED = { offline: false, latency: 150, downloadThroughput: 1_600_000 / 8, uploadThroughput: 750_000 / 8 }
const CPU = 4
const CELULAR = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'es-AR' }

/** Corre en la página, antes que todo. */
function observar() {
  const m = (window.__medida = { lcp: 0, elemento: '', fcp: 0, largas: [] })
  new PerformanceObserver((lista) => {
    for (const e of lista.getEntries()) {
      m.lcp = e.startTime
      const el = e.element
      const archivo = e.url ? e.url.split('/').pop() : ''
      const texto = el && !archivo ? (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40) : ''
      m.elemento = [el?.tagName.toLowerCase() ?? '(ya no está)', archivo || (texto && `«${texto}»`)].filter(Boolean).join(' ')
    }
  }).observe({ type: 'largest-contentful-paint', buffered: true })
  new PerformanceObserver((lista) => {
    for (const e of lista.getEntries()) if (e.name === 'first-contentful-paint') m.fcp = e.startTime
  }).observe({ type: 'paint', buffered: true })
  new PerformanceObserver((lista) => {
    for (const e of lista.getEntries()) m.largas.push([e.startTime, e.duration])
  }).observe({ type: 'longtask', buffered: true })
}

async function medir(navegador, ruta) {
  const contexto = await navegador.newContext(CELULAR)
  try {
    const pagina = await contexto.newPage()
    const cdp = await contexto.newCDPSession(pagina)
    let bytes = 0
    cdp.on('Network.loadingFinished', (e) => (bytes += e.encodedDataLength))
    await cdp.send('Network.enable')
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
    await cdp.send('Network.emulateNetworkConditions', RED)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU })
    await pagina.addInitScript(observar)
    const respuesta = await pagina.goto(`${BASE}${ruta}`, { waitUntil: 'load', timeout: 120_000 })
    if (!respuesta?.ok()) throw new Error(`${ruta}: HTTP ${respuesta?.status()}`)
    await pagina.waitForTimeout(3_000)
    const m = await pagina.evaluate(() => window.__medida)
    const tbt = m.largas.filter(([inicio]) => inicio >= m.fcp).reduce((suma, [, duracion]) => suma + Math.max(0, duracion - 50), 0)
    return { fcp: m.fcp, lcp: m.lcp, tbt, kb: bytes / 1024, elemento: m.elemento }
  } finally {
    await contexto.close()
  }
}

const mediana = (valores) => {
  const v = [...valores].sort((a, b) => a - b)
  const medio = Math.floor(v.length / 2)
  return v.length % 2 ? v[medio] : (v[medio - 1] + v[medio]) / 2
}
const masRepetido = (valores) => [...valores].sort((a, b) => valores.filter((x) => x === b).length - valores.filter((x) => x === a).length)[0]

const navegador = await chromium.launch()
const filas = []
try {
  for (const ruta of RUTAS) {
    // Un pedido sin medir: que el servidor ya tenga la página armada (y en dev, compilada).
    await fetch(`${BASE}${ruta}`).then((r) => r.arrayBuffer())
    const corridas = []
    for (let i = 0; i < CORRIDAS; i++) corridas.push(await medir(navegador, ruta))
    const de = (clave) => Math.round(mediana(corridas.map((c) => c[clave])))
    filas.push({
      ruta,
      'FCP ms': de('fcp'),
      'LCP ms': de('lcp'),
      'LCP min-max': `${Math.round(Math.min(...corridas.map((c) => c.lcp)))}-${Math.round(Math.max(...corridas.map((c) => c.lcp)))}`,
      'TBT ms': de('tbt'),
      'KB': de('kb'),
      'elemento del LCP': masRepetido(corridas.map((c) => c.elemento)),
    })
    console.log(`${ruta}: listo`)
  }
} finally {
  await navegador.close()
}
console.log(`\n${BASE} · mediana de ${CORRIDAS} corridas en frío · 390×844 DPR 3 · 1,6 Mbps, 150 ms · CPU ${CPU}×`)
console.table(filas)
