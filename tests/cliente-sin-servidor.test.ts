import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { leerFuente } from './lib/fuente'

/**
 * LS87 · El navegador no baja código del servidor. Un componente de cliente que (por una cadena de imports) alcanza la
 * base de datos o el SDK de IA los mete en el JavaScript de la pantalla: `components/subject-content.tsx` llegó a
 * traer `@neondatabase/serverless` + `ai` (158 KB) a «Mis aulas» sólo por importar `copiaParaTarea` de un archivo
 * que también validaba con el esquema de generación.
 *
 * Sólo mira los imports de valor (los `import type` no viajan).
 */
// Un módulo prohibido se nombra entre comillas simples o dobles, con `from`, `import()` o `require()`.
const Q = `['"]`
const nombra = (cuerpo: string) => new RegExp(`(?:from\\s*|import\\s*\\(\\s*|require\\s*\\(\\s*|import\\s+)${Q}${cuerpo}${Q}`)
const PROHIBIDOS = [
  nombra('node:[^\'"]+'),
  nombra('crypto'),
  nombra('@neondatabase/[^\'"]+'),
  nombra('@/lib/db'),
  nombra('ai'),
  nombra('@ai-sdk/[^\'"]+'),
  nombra('pdf-parse'),
  nombra('mammoth'),
  nombra('next/headers'),
]

const textos = new Map<string, string>()
const leer = (f: string) => {
  let t = textos.get(f)
  if (t === undefined) textos.set(f, (t = leerFuente(f, 'utf8')))
  return t
}
function recorrer(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre).replace(/\\/g, '/')
    if (nombre === 'api' && dir === 'app') continue
    if (statSync(ruta).isDirectory()) recorrer(ruta, salida)
    else if (/\.tsx?$/.test(nombre) && !/\.test\./.test(nombre)) salida.push(ruta)
  }
  return salida
}
const IMPORT = /(?:import|export)\s+(?!type\b)[^;'"]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|(?:import|require)\s*\(\s*['"]([^'"]+)['"]\s*\)/g
function resolver(spec: string, desde: string): string | null {
  const base = spec.startsWith('@/') ? spec.slice(2) : spec.startsWith('.') ? normalize(join(dirname(desde), spec)).replace(/\\/g, '/') : null
  if (!base) return null
  for (const ext of ['.ts', '.tsx', '/index.ts', '/index.tsx']) if (existsSync(base + ext)) return base + ext
  return null
}

const dependencias = new Map<string, string[]>()
function depsDe(f: string): string[] {
  let d = dependencias.get(f)
  if (!d) {
    d = []
    for (const m of leer(f).matchAll(IMPORT)) {
      const r = resolver(m[1] ?? m[2] ?? m[3], f)
      if (r) d.push(r)
    }
    dependencias.set(f, d)
  }
  return d
}

/** `'use client'` es la primera sentencia: puede haber comentarios y líneas en blanco antes. */
function esDeCliente(texto: string): boolean {
  const sinComentarios = texto.replace(/^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*/, '')
  return /^(['"])use client\1/.test(sinComentarios)
}

describe('LS87 · el JavaScript del navegador no alcanza el servidor', () => {
  const clientes = [...recorrer('components'), ...recorrer('app'), ...recorrer('hooks')].filter((f) => esDeCliente(leer(f)))

  it('hay componentes de cliente que revisar', () => expect(clientes.length).toBeGreaterThan(100))

  it('ninguno alcanza la base de datos, el SDK de IA, la lectura de archivos ni next/headers', () => {
    const malos: string[] = []
    for (const inicio of clientes) {
      const previo = new Map<string, string | null>([[inicio, null]])
      const cola = [inicio]
      while (cola.length) {
        const f = cola.shift() as string
        if (PROHIBIDOS.some((p) => p.test(leer(f)))) {
          const cadena: string[] = []
          for (let x: string | null = f; x; x = previo.get(x) ?? null) cadena.push(x)
          malos.push(cadena.join(' <- '))
          break
        }
        for (const d of depsDe(f)) {
          if (!previo.has(d)) {
            previo.set(d, f)
            cola.push(d)
          }
        }
      }
    }
    expect(malos).toEqual([])
  }, 60_000)
})
