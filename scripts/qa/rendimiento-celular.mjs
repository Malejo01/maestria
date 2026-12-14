// Tanda AA · AA3 — Rendimiento de una página en celular, como lo mide Lighthouse
// (que no está instalado en esta máquina): Chromium de Playwright, pantalla de
// celular, CPU 4 veces más lenta y red "4G lenta" (150 ms, 1,6 Mbps). Mide FCP,
// LCP, CLS y el bloqueo del hilo principal (TBT) y calcula el puntaje con las
// curvas de Lighthouse 10 para móvil (FCP 10 %, SI 10 %, LCP 25 %, TBT 30 %,
// CLS 25 %; el Speed Index se aproxima con el FCP). Es una aproximación: sirve
// para saber si está lejos o cerca de 85, no para reemplazar a Lighthouse.
//
// Correr contra un BUILD de producción (next build + next start), no contra
// `next dev`, que no minifica ni comprime:
//   node scripts/qa/rendimiento-celular.mjs http://localhost:3100/profes [veces=3]
//
// BL4: la red por defecto es «Fast 3G» (RED=3g-rapida); RED=4g-lenta es la de AA3/AM8. Mide también el INP
// (tres toques sobre el primer h1). Las medidas están en scripts/qa/lib/vitales.mjs. Para la lista de
// páginas con sesión de docente y de alumno: scripts/qa/vitales.mjs.
//
// Con sesión (AM8): MAESTRIA_COOKIE=<archivo.json> con {"name":"…","value":"…"}
// (la cookie de sesión de staging) la inyecta en el navegador. Además informa
// los KB de JavaScript transferidos (comprimidos) durante la carga.
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { medirPagina } from './lib/vitales.mjs'

const url = process.argv[2]
const veces = Number(process.argv[3] ?? 3)
if (!url) {
  console.error('Uso: node scripts/qa/rendimiento-celular.mjs <url> [veces]')
  process.exit(1)
}

// Curva log-normal de Lighthouse: puntaje entre 0 y 1 para un valor, dado p10 y la mediana.
function puntaje(valor, p10, mediana) {
  if (valor <= 0) return 1
  const INVERSA_ERFC_UN_QUINTO = 0.9061938024368232
  const ubicacion = Math.log(mediana)
  const forma = Math.abs(Math.log(p10) - ubicacion) / (Math.SQRT2 * INVERSA_ERFC_UN_QUINTO)
  const z = (Math.log(valor) - ubicacion) / (Math.SQRT2 * forma)
  // erfc aproximada (Abramowitz y Stegun 7.1.26)
  const t = 1 / (1 + 0.3275911 * Math.abs(z))
  const y = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-z * z)
  const erfc = z >= 0 ? y : 2 - y
  return Math.min(1, Math.max(0, erfc / 2))
}

const red = process.env.RED ?? '3g-rapida'
const cookies = process.env.MAESTRIA_COOKIE
  ? (({ name, value }) => [{ name, value, url: new URL(url).origin, httpOnly: true, sameSite: 'Lax' }])(JSON.parse(readFileSync(process.env.MAESTRIA_COOKIE, 'utf8')))
  : []
const navegador = await chromium.launch()
const resultados = []
for (let i = 0; i < veces; i++) {
  const m = await medirPagina(navegador, url, { cookies, red })
  const s = {
    fcp: puntaje(m.fcp, 1800, 3000),
    si: puntaje(m.fcp * 1.1, 3387, 5800),
    lcp: puntaje(m.lcp, 2500, 4000),
    tbt: puntaje(m.tbt, 200, 600),
    cls: puntaje(m.cls, 0.1, 0.25),
  }
  const total = Math.round(100 * (0.1 * s.fcp + 0.1 * s.si + 0.25 * s.lcp + 0.3 * s.tbt + 0.25 * s.cls))
  resultados.push({ ...m, total })
  console.log(`corrida ${i + 1}: FCP ${Math.round(m.fcp)} ms · LCP ${Math.round(m.lcp)} ms · INP ${m.inp == null ? '—' : Math.round(m.inp) + ' ms'} · TBT ${Math.round(m.tbt)} ms · CLS ${m.cls.toFixed(3)} · JS ${m.js} KB → ≈ ${total}`)
}
await navegador.close()
const mediana = resultados.map((r) => r.total).sort((a, b) => a - b)[Math.floor(resultados.length / 2)]
const med = (k) => resultados.map((r) => r[k]).sort((a, b) => a - b)[Math.floor(resultados.length / 2)]
console.log(`MEDIANAS (${red}): FCP ${Math.round(med('fcp'))} · LCP ${Math.round(med('lcp'))} · INP ${med('inp') == null ? '—' : Math.round(med('inp')) + ' ms'} · TBT ${Math.round(med('tbt'))} · CLS ${med('cls').toFixed(3)} · JS ${med('js')} KB`)
console.log(`Puntaje aproximado (mediana de ${resultados.length}): ${mediana}`)
