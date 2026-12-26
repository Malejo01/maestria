/**
 * L9-4a · `lib/areas.ts` trae los textos de los prompts: no tiene que llegar al navegador de la materia.
 * Recorre los imports de valor (no `import type`) desde los archivos 'use client' de «Me preparo solo».
 */
import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'

const RAIZ = join(__dirname, '..')
const relativa = (f: string) => relative(RAIZ, f).replace(/\\/g, '/')

function fuentes(dir: string): string[] {
  return readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) return fuentes(ruta)
    return /\.tsx?$/.test(nombre) && !/\.test\./.test(nombre) ? [ruta] : []
  })
}

function resolver(desde: string, modulo: string): string | null {
  const base = modulo.startsWith('@/') ? join(RAIZ, modulo.slice(2)) : modulo.startsWith('.') ? join(dirname(desde), modulo) : null
  if (!base) return null
  return ['.tsx', '.ts', '/index.ts', '/index.tsx', ''].map((s) => base + s).find((f) => existsSync(f) && statSync(f).isFile()) ?? null
}

/** Lo que de verdad viaja: `import`/`export … from` que no son solo de tipos, y los `import()`. */
function importados(src: string): string[] {
  const estaticos = src.matchAll(/^(?:import|export)\s+(?!type\s)(?:[\w*{}\s,$]*?\sfrom\s+)?['"]([^'"]+)['"]/gm)
  const perezosos = src.matchAll(/(?<!typeof )\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)
  return [...estaticos, ...perezosos].map((m) => m[1])
}

/** La cadena de imports hasta `lib/areas.ts`, o null. */
function cadenaHastaAreas(archivo: string, vistos = new Set<string>()): string[] | null {
  if (relativa(archivo) === 'lib/areas.ts') return [relativa(archivo)]
  if (vistos.has(archivo)) return null
  vistos.add(archivo)
  const src = readFileSync(archivo, 'utf8')
  if (/^\s*['"]use server['"]/.test(src)) return null
  for (const modulo of importados(src)) {
    const destino = resolver(archivo, modulo)
    const cadena = destino && cadenaHastaAreas(destino, vistos)
    if (cadena) return [relativa(archivo), ...cadena]
  }
  return null
}

const DE_CLIENTE = [join(RAIZ, 'app', '(app)', 'autodidacta'), join(RAIZ, 'components', 'autodidacta')]
  .flatMap(fuentes)
  .filter((f) => /^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*['"]use client['"]/.test(readFileSync(f, 'utf8')))

describe('L9-4a · «Me preparo solo» no manda lib/areas al navegador', () => {
  it('hay archivos de cliente que mirar, y la materia está entre ellos', () => {
    expect(DE_CLIENTE.map(relativa)).toContain('app/(app)/autodidacta/[id]/page.tsx')
    expect(DE_CLIENTE.length).toBeGreaterThan(20)
  })

  it('ningún archivo use client llega a lib/areas, directo ni por el camino', () => {
    const cadenas = DE_CLIENTE.map((f) => cadenaHastaAreas(f)).filter((c) => c !== null).map((c) => c.join(' > '))
    expect(cadenas).toEqual([])
  })
})
