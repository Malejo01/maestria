// Tanda BD · BD4 — CLS de páginas con sesión contra `npm run dev:staging`.
// Entra por /sign-in/dev como el usuario cuyo nombre contenga ENTRAR_COMO,
// abre cada ruta y suma los layout-shift (sin input reciente) durante ESPERA ms.
// `next dev` no es un build: sirve para comparar antes y después, no para el número final.
//   ENTRAR_COMO="Irina" node scripts/qa/medir-cls.mjs /teacher "/teacher/alumnos/<id>" [--ancho=1280 --alto=585 --veces=3]
import { chromium } from '@playwright/test'

const args = process.argv.slice(2)
const opcion = (n, d) => Number(args.find((a) => a.startsWith(`--${n}=`))?.split('=')[1] ?? d)
const rutas = args.filter((a) => !a.startsWith('--'))
const BASE = process.env.BASE
if (!BASE) {
  console.error('Falta BASE: la dirección se pide siempre, no hay valor por defecto (por ejemplo BASE=http://localhost:3100; :3000 solo si lo escribís).')
  process.exit(1)
}
const ancho = opcion('ancho', 1280)
const alto = opcion('alto', 585)
const veces = opcion('veces', 3)
const espera = Number(process.env.ESPERA ?? 6000)
if (!rutas.length || !process.env.ENTRAR_COMO) {
  console.error('Uso: ENTRAR_COMO="Nombre" node scripts/qa/medir-cls.mjs <ruta> [...] [--ancho= --alto= --veces=]')
  process.exit(1)
}

const navegador = await chromium.launch()
const contexto = await navegador.newContext({ viewport: { width: ancho, height: alto } })
const pagina = await contexto.newPage()
await pagina.goto(`${BASE}/sign-in/dev`, { waitUntil: 'domcontentloaded', timeout: 120000 })
await pagina.getByRole('button', { name: new RegExp(process.env.ENTRAR_COMO) }).first().click({ timeout: 60000 })
await pagina.waitForURL((u) => !u.pathname.startsWith('/sign-in'), { timeout: 30000 })
await pagina.waitForTimeout(2000)

await pagina.addInitScript(() => {
  window.__cls = 0
  window.__saltos = []
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) {
      if (e.hadRecentInput) continue
      window.__cls += e.value
      window.__saltos.push({ v: Number(e.value.toFixed(4)), de: (e.sources ?? []).map((s) => s.node?.textContent?.trim().slice(0, 40) ?? '?') })
    }
  }).observe({ type: 'layout-shift', buffered: true })
})

for (const ruta of rutas) {
  const valores = []
  for (let i = 0; i < veces; i++) {
    await pagina.goto(`${BASE}${ruta}`, { waitUntil: 'load', timeout: 120000 })
    await pagina.waitForTimeout(espera)
    const { cls, saltos } = await pagina.evaluate(() => ({ cls: window.__cls, saltos: window.__saltos }))
    valores.push(cls)
    if (i === 0) for (const s of saltos.filter((s) => s.v >= 0.01)) console.log(`  salto ${s.v} · ${s.de.join(' | ')}`)
  }
  valores.sort((a, b) => a - b)
  console.log(`${ruta} · ${ancho}×${alto} · CLS mediana ${valores[Math.floor(valores.length / 2)].toFixed(3)} (${valores.map((v) => v.toFixed(3)).join(', ')})`)
}
await navegador.close()
