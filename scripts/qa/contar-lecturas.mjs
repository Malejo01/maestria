// BL4b · Cuenta los pedidos /api que hace Armar al abrir (docente de /sign-in/dev). Uso: node scripts/qa/contar-lecturas.mjs [http://localhost:3000] [/ruta]. No imprime la cookie.
import { chromium } from '@playwright/test'
const BASE = process.argv[2] ?? 'http://localhost:3000'
const RUTA = process.argv[3] ?? '/teacher?seccion=tareas&armar=1'
const nav = await chromium.launch()
const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 } })
const p = await ctx.newPage()
await p.goto(`${BASE}/sign-in/dev?rol=docente`, { waitUntil: 'load', timeout: 120000 })
await p.waitForTimeout(1500)
await p.locator('ul li button').first().click()
let ok = false
for (let i = 0; i < 60 && !ok; i++) { await p.waitForTimeout(2000); ok = (await ctx.cookies()).some((c) => /session-token/.test(c.name)) }
if (!ok) throw new Error('sin cookie')
const cuentas = {}
const q = await ctx.newPage()
q.on('request', (r) => { const u = new URL(r.url()); if (u.pathname.startsWith('/api/')) { const k = r.method() + ' ' + u.pathname + (u.search ? '?' : ''); cuentas[k] = (cuentas[k] || 0) + 1 } })
await q.goto(`${BASE}${RUTA}`, { waitUntil: 'load', timeout: 180000 })
await q.waitForTimeout(12000)
console.log(JSON.stringify(cuentas, null, 1))
await nav.close()
