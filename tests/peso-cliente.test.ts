import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * LS346 · Lo que viaja al navegador. Un componente 'use client' no importa (como valor) ni módulos
 * de servidor (`lib/*-server`, `@/lib/db`) ni el exportador a Moodle (~70 KB): ese se baja al
 * tocar «Exportar» con `lib/exportar-moodle-perezoso`. Los `import type` se borran al compilar y valen.
 */
const RAIZ = path.resolve(__dirname, '..')
const PROHIBIDOS = /^@\/lib\/(?:[\w-]+-server|db|auth-session|ai-guard)$|^@\/lib\/moodle-(?:xml|export)$/

function archivos(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n === '.next') continue
    const p = path.join(dir, n)
    if (statSync(p).isDirectory()) archivos(p, salida)
    else if (/\.tsx?$/.test(n) && !/\.test\./.test(n)) salida.push(p)
  }
  return salida
}

function importesDeValor(codigo: string): string[] {
  const salida: string[] = []
  for (const m of codigo.matchAll(/(?:^|\n)\s*import\s+(?!type\b)([^;]*?)from\s+['"]([^'"]+)['"]/g)) {
    const nombres = m[1].trim()
    const soloTipos = /^\{[\s\S]*\}$/.test(nombres) && nombres.replace(/[{}]/g, '').split(',').map((x) => x.trim()).filter(Boolean).every((x) => x.startsWith('type '))
    if (!soloTipos) salida.push(m[2])
  }
  return salida
}

describe('peso del cliente (LS346)', () => {
  it('ningún componente de cliente importa como valor un módulo de servidor ni el exportador a Moodle', () => {
    const culpables: string[] = []
    for (const dir of ['app', 'components', 'hooks']) {
      for (const f of archivos(path.join(RAIZ, dir))) {
        const codigo = readFileSync(f, 'utf8')
        if (!/^\s*(['"])use client\1/.test(codigo)) continue
        for (const s of importesDeValor(codigo)) if (PROHIBIDOS.test(s)) culpables.push(`${path.relative(RAIZ, f)} -> ${s}`)
      }
    }
    expect(culpables).toEqual([])
  })

  it('el chequeo distingue un import de valor de uno de tipo', () => {
    expect(importesDeValor("import type { A } from '@/lib/x-server'\nimport { type B } from '@/lib/y-server'\nimport { C } from '@/lib/z-server'")).toEqual(['@/lib/z-server'])
  })
})

/**
 * L62 (LCP de /profes) · Lo que solo /profes baja de más que las otras landings es el aviso de cookies del píxel: sin
 * framer-motion (~40 KB comprimidos y su evaluación) para una barra que aparece una vez.
 */
describe('peso de /profes', () => {
  it('el píxel y el aviso de cookies no traen framer-motion', () => {
    for (const f of ['components/publico/pixel-de-meta.tsx', 'components/publico/aviso-de-cookies.tsx']) {
      expect(importesDeValor(readFileSync(path.join(RAIZ, f), 'utf8')), f).not.toContain('framer-motion')
    }
  })
})
