/**
 * LS306 · Qué llega al navegador.
 *
 *  1. Las variables `NEXT_PUBLIC_*` se incrustan en el JS público: sólo las de esta lista, y ninguna con nombre de secreto.
 *  2. Ningún componente 'use client' alcanza, por imports de valor (los `import type` se borran al compilar), un módulo que sólo
 *     puede correr en el servidor: la base, `next/headers`, `@vercel/blob`, el servidor de NextAuth. Recorre la cadena entera.
 */
import { readdirSync, statSync } from 'node:fs'
import { join, dirname, normalize, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')

/** Cada una con lo que expone: todas son públicas por diseño (un DSN de Sentry sólo permite enviar eventos; el resto son URLs o flags). */
const PUBLICAS_PERMITIDAS = [
  'NEXT_PUBLIC_DEFAULT_JURISDICTION',
  'NEXT_PUBLIC_SENTRY_DSN',
  'NEXT_PUBLIC_SITE_URL',
  'NEXT_PUBLIC_VERCEL_ENV',
  'NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA',
  'NEXT_PUBLIC_VIDEO_DEMO_URL',
]

const SOLO_SERVIDOR = /^(@neondatabase\/serverless|next\/headers|server-only|@vercel\/blob|@\/lib\/db|@\/auth|next-auth\/(?!react).*)$/

function archivos(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre.startsWith('.')) continue
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) archivos(ruta, salida)
    else if (/\.(ts|tsx|mjs)$/.test(nombre) && !/\.test\.(ts|tsx)$/.test(nombre)) salida.push(ruta.replace(/\\/g, '/'))
  }
  return salida
}

const FUENTES = new Map<string, string>()
for (const d of ['app', 'components', 'lib']) for (const f of archivos(join(RAIZ, d))) FUENTES.set(f, leerFuente(f))

const CON_VALOR = /^\s*(?:import\s+(?!type\b)([^;]*?)\s+from\s+|import\s+|export\s+(?!type\b)[^;]*?from\s+)['"]([^'"]+)['"]/gm
const DINAMICO = /import\(\s*['"]([^'"]+)['"]\s*\)/g
const SOLO_TIPOS = /^\{\s*(type\s+\w+(\s+as\s+\w+)?\s*,?\s*)+\}$/

function dependenciasDeValor(texto: string): string[] {
  const salida: string[] = []
  for (const m of texto.matchAll(CON_VALOR)) {
    if (m[1] && SOLO_TIPOS.test(m[1].trim())) continue
    salida.push(m[2])
  }
  for (const m of texto.matchAll(DINAMICO)) salida.push(m[1])
  return salida
}

function resolver(spec: string, desde: string): string | null {
  const base = spec.startsWith('@/') ? join(RAIZ, spec.slice(2)) : spec.startsWith('.') ? normalize(join(dirname(desde), spec)) : null
  if (!base) return null
  const b = base.replace(/\\/g, '/')
  return [`${b}.ts`, `${b}.tsx`, `${b}.mjs`, `${b}/index.ts`, `${b}/index.tsx`].find((c) => FUENTES.has(c)) ?? null
}

/** Primer módulo de servidor alcanzable desde `inicio`, con la cadena que lo trae; null si no hay. */
export function cadenaAlServidor(inicio: string, fuentes: Map<string, string> = FUENTES, res = resolver): string | null {
  const vistos = new Map<string, string | null>([[inicio, null]])
  const pila = [inicio]
  while (pila.length) {
    const p = pila.pop()!
    for (const spec of dependenciasDeValor(fuentes.get(p) ?? '')) {
      if (SOLO_SERVIDOR.test(spec)) {
        const cadena = [spec, p]
        for (let a = vistos.get(p); a; a = vistos.get(a) ?? null) cadena.push(a)
        return cadena.map((c) => relative(RAIZ, c).replace(/\\/g, '/')).join(' <- ')
      }
      const r = res(spec, p)
      if (r && !vistos.has(r)) {
        vistos.set(r, p)
        pila.push(r)
      }
    }
  }
  return null
}

describe('LS306 · lo que se expone al compilar', () => {
  it('las NEXT_PUBLIC_* son las de la lista y ninguna parece un secreto', () => {
    const usadas = new Set<string>()
    for (const [ruta, texto] of FUENTES) if (!ruta.endsWith('.test.ts')) for (const m of texto.matchAll(/NEXT_PUBLIC_[A-Z0-9_]+/g)) usadas.add(m[0])
    expect([...usadas].filter((n) => !PUBLICAS_PERMITIDAS.includes(n)), 'variable pública nueva: confirmá que no es un secreto y sumala a la lista').toEqual([])
    expect(PUBLICAS_PERMITIDAS.filter((n) => /SECRET|PASSWORD|PRIVATE|API_KEY|AUTH_TOKEN|DATABASE|_URL_WITH/.test(n))).toEqual([])
  })

  it('ningún componente de cliente alcanza un módulo de servidor', () => {
    const clientes = [...FUENTES].filter(([, t]) => /^\s*['"]use client['"]/.test(t)).map(([r]) => r)
    expect(clientes.length).toBeGreaterThan(100)
    const malos = clientes.map((c) => cadenaAlServidor(c)).filter(Boolean)
    expect(malos).toEqual([])
  })

  it('autotest: la búsqueda encuentra la cadena y respeta `import type`', () => {
    const f = new Map<string, string>([
      [join(RAIZ, 'components/a.tsx'), `'use client'\nimport { x } from '@/lib/b'`],
      [join(RAIZ, 'lib/b.ts'), `import { sql } from '@/lib/db'`],
      [join(RAIZ, 'components/c.tsx'), `'use client'\nimport type { T } from '@/lib/b'\nimport { type U } from '@/lib/b'`],
      [join(RAIZ, 'lib/d.ts'), `const m = await import('next/headers')`],
    ])
    const res = (spec: string) => {
      const c = join(RAIZ, spec.slice(2)) + '.ts'
      return f.has(c) ? c : null
    }
    expect(cadenaAlServidor(join(RAIZ, 'components/a.tsx'), f, res)).toBe('@/lib/db <- lib/b.ts <- components/a.tsx')
    expect(cadenaAlServidor(join(RAIZ, 'components/c.tsx'), f, res)).toBeNull()
    expect(cadenaAlServidor(join(RAIZ, 'lib/d.ts'), f, res)).toContain('next/headers')
  })
})
