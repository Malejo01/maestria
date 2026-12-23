// Tanda BF · BF1 — LCP de una página pública en celular (390×844), contra un build de producción.
// Mediana de N cargas en frío, con la CPU 4x más lenta (CDP) y PerformanceObserver largest-contentful-paint.
//   npm run build && npx next start -p 3100     (en otra terminal; ojo con el entorno del .env)
//   BASE=http://localhost:3100 node scripts/qa/medir-lcp.mjs /profes [/ /precios] [--veces=7 --cpu=4 --ancho=390 --alto=844]
// El objetivo de /profes es ≤ 2500 ms. Sale con código 1 si la mediana lo supera (LIMITE=2500 para cambiarlo).
import { chromium } from '@playwright/test'

const args = process.argv.slice(2)
const opcion = (n, d) => Number(args.find((a) => a.startsWith(`--${n}=`))?.split('=')[1] ?? d)
const rutas = args.filter((a) => !a.startsWith('--'))
if (!rutas.length) rutas.push('/profes')
const BASE = process.env.BASE
if (!BASE) {
  console.error('Falta BASE: la dirección se pide siempre, no hay valor por defecto (por ejemplo BASE=http://localhost:3100; :3000 solo si lo escribís).')
  process.exit(1)
}
const veces = opcion('veces', 7)
const cpu = opcion('cpu', 4)
const ancho = opcion('ancho', 390)
const alto = opcion('alto', 844)
const limite = Number(process.env.LIMITE ?? 2500)

const navegador = await chromium.launch()
let fallo = false
for (const ruta of rutas) {
  const valores = []
  let elemento = '?'
  for (let i = 0; i < veces; i++) {
    const contexto = await navegador.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
    const pagina = await contexto.newPage()
    const cdp = await contexto.newCDPSession(pagina)
    if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu })
    await pagina.addInitScript(() => {
      window.__lcp = 0
      window.__lcpEl = '?'
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) {
          window.__lcp = e.startTime
          window.__lcpEl = e.element ? `${e.element.tagName.toLowerCase()} ${(e.element.textContent ?? '').trim().slice(0, 40)}` : (e.url ?? '?')
        }
      }).observe({ type: 'largest-contentful-paint', buffered: true })
    })
    await pagina.goto(`${BASE}${ruta}`, { waitUntil: 'load', timeout: 120000 })
    await pagina.waitForTimeout(1500)
    // El LCP se fija con la primera interacción: se simula un toque fuera de cualquier enlace.
    await pagina.mouse.click(1, 1).catch(() => {})
    const r = await pagina.evaluate(() => ({ lcp: window.__lcp, el: window.__lcpEl }))
    valores.push(r.lcp)
    elemento = r.el
    await contexto.close()
  }
  valores.sort((a, b) => a - b)
  const mediana = valores[Math.floor(valores.length / 2)]
  const ok = mediana <= limite
  if (!ok) fallo = true
  console.log(`${ruta} · ${ancho}×${alto} · CPU ${cpu}x · LCP mediana ${Math.round(mediana)} ms ${ok ? 'OK' : `FUERA (> ${limite})`} (${valores.map((v) => Math.round(v)).join(', ')}) · elemento: ${elemento}`)
}
await navegador.close()
process.exit(fallo ? 1 : 0)
