/**
 * L65-3 · Rendimiento de las páginas de anuncio, sin sesión y en frío, con Playwright (no hay Lighthouse instalado).
 * A 390 px (DPR 3, 4G lenta: 1,6 Mbps y 150 ms, CPU 4×, como medir-lcp) y a 1280 px sin limitar. Escribe una tabla en markdown.
 *
 *   npm run build
 *   MAESTRIA_RAIZ_ENV="C:/ruta/al/repo" node scripts/qa/prod-contra-staging.mjs --puerto=3200 --sin-ia
 *   node scripts/qa/medir-anuncios.mjs [--base=http://localhost:3200] [--corridas=5] [--portal=<slug>] [--rutas=/profes,/alumnos] [--salida=docs/anuncios/rendimiento-anuncios.md]
 *
 * NUNCA `next start` a secas: toma .env.local, que es producción. Los pedidos a Meta se cortan y se cuentan: nada sale.
 * El CLS es la suma de toda la carga y el TBT es aproximado; no son los de Lighthouse.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { chromium } from '@playwright/test'
import { REDES } from './lib/vitales.mjs'
import { resumir, rutasDelAnuncio, soloLocal, tablaMarkdown, UTM } from './lib/anuncios.mjs'

const arg = (nombre, porDefecto) => process.argv.find((a) => a.startsWith(`--${nombre}=`))?.slice(nombre.length + 3) ?? porDefecto
const BASE = soloLocal(arg('base', 'http://localhost:3200'))
const CORRIDAS = Math.max(1, Number(arg('corridas', '5')) || 5)
const SALIDA = arg('salida', 'docs/anuncios/rendimiento-anuncios.md')
const pedidas = arg('rutas', '').split(',').filter(Boolean)
const RUTAS = pedidas.length ? pedidas.map((r) => `${r}?${UTM}`) : rutasDelAnuncio(arg('portal', ''))
const A_META = /^https?:\/\/([^/]+\.)?(facebook\.com|facebook\.net)(\/|$)/

const PERFILES = [
  { titulo: '390 px, 4G lenta (1,6 Mbps, 150 ms), CPU 4×', pantalla: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, red: REDES['4g-lenta'], cpu: 4 },
  { titulo: '1280 px, sin limitar', pantalla: { viewport: { width: 1280, height: 800 } }, red: null, cpu: 1 },
]

/** Corre en la página, antes que todo. */
function observar() {
  const m = (window.__medida = { lcp: 0, cls: 0, elemento: '', largas: [] })
  new PerformanceObserver((lista) => {
    for (const e of lista.getEntries()) {
      m.lcp = e.startTime
      const archivo = e.url ? e.url.split('?')[0].split('/').pop() : ''
      const texto = e.element && !archivo ? (e.element.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40) : ''
      m.elemento = [e.element?.tagName.toLowerCase() ?? '(ya no está)', archivo || (texto && `«${texto}»`)].filter(Boolean).join(' ')
    }
  }).observe({ type: 'largest-contentful-paint', buffered: true })
  new PerformanceObserver((lista) => {
    for (const e of lista.getEntries()) if (!e.hadRecentInput) m.cls += e.value
  }).observe({ type: 'layout-shift', buffered: true })
  new PerformanceObserver((lista) => {
    for (const e of lista.getEntries()) m.largas.push([e.startTime, e.duration])
  }).observe({ type: 'longtask', buffered: true })
}

async function medir(navegador, ruta, perfil) {
  const contexto = await navegador.newContext({ ...perfil.pantalla, locale: 'es-AR' })
  try {
    // Con el consentimiento dado es el peor caso: si el píxel se cargara fuera de C16, se vería acá.
    await contexto.addCookies([{ name: 'maestria_cookies', value: 'si', url: BASE }])
    let meta = 0
    await contexto.route(A_META, (route) => {
      meta++
      return route.abort()
    })
    const pagina = await contexto.newPage()
    const cdp = await contexto.newCDPSession(pagina)
    let kb = 0
    let js = 0
    const scripts = new Set()
    cdp.on('Network.responseReceived', (e) => e.type === 'Script' && scripts.add(e.requestId))
    cdp.on('Network.loadingFinished', (e) => {
      kb += e.encodedDataLength / 1024
      if (scripts.has(e.requestId)) js += e.encodedDataLength / 1024
    })
    await cdp.send('Network.enable')
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
    if (perfil.red) await cdp.send('Network.emulateNetworkConditions', { offline: false, ...perfil.red })
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: perfil.cpu })
    await pagina.addInitScript(observar)
    const respuesta = await pagina.goto(`${BASE}${ruta}`, { waitUntil: 'load', timeout: 120_000 })
    await pagina.waitForTimeout(3_000)
    const m = await pagina.evaluate(() => ({ ...window.__medida, fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0 }))
    const tbt = m.largas.filter(([inicio]) => inicio >= m.fcp).reduce((suma, [, duracion]) => suma + Math.max(0, duracion - 50), 0)
    return { status: respuesta?.status() ?? 0, final: new URL(pagina.url()).pathname, fcp: m.fcp, lcp: m.lcp, cls: m.cls, tbt, kb, js, meta, elemento: m.elemento }
  } finally {
    await contexto.close()
  }
}

const navegador = await chromium.launch()
const tablas = []
let conAvisos = 0
try {
  for (const perfil of PERFILES) {
    const filas = []
    // De a una y en un solo navegador: la máquina anda justa de memoria.
    for (const ruta of RUTAS) {
      // Un pedido sin medir, para que el servidor ya tenga la página armada.
      await fetch(`${BASE}${ruta}`).then((r) => r.arrayBuffer())
      const corridas = []
      for (let i = 0; i < CORRIDAS; i++) corridas.push(await medir(navegador, ruta, perfil))
      const fila = resumir(ruta, corridas)
      filas.push(fila)
      if (fila.avisos.length) conAvisos++
      console.log(`${perfil.pantalla.viewport.width} ${fila.ruta}: LCP ${fila.lcp} ms ${fila.avisos.join(', ')}`)
    }
    tablas.push(tablaMarkdown(perfil.titulo, filas))
  }
} finally {
  await navegador.close()
}

const informe = [
  '# Rendimiento de las páginas de anuncio (L65-3)',
  '',
  `${new Date().toLocaleDateString('es-AR')} · build contra staging · sin sesión, en frío, con las UTM del anuncio · mediana de ${CORRIDAS} corridas. Metas: LCP ≤ 2,5 s y CLS < 0,1.`,
  '',
  ...tablas,
].join('\n')
mkdirSync(dirname(resolve(SALIDA)), { recursive: true })
writeFileSync(resolve(SALIDA), informe)
console.log(`\n${informe}\nEscrito en ${resolve(SALIDA)}`)
process.exit(conAvisos ? 1 : 0)
