import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * LS495 · Los `eslint-disable` del código (app, lib, components, hooks; sin tests) son deuda con nombre.
 *  1. Cada uno lleva su motivo en la misma línea: `// eslint-disable-next-line regla -- por qué`.
 *  2. Ninguno vale para todo el archivo (un bloque `eslint-disable` de apertura, o `eslint-disable` sin `-next-line` / `-line`).
 *  3. El total por regla tiene un tope que solo baja: un disable nuevo rompe el test; si se saca uno, se baja el tope.
 */
const RAIZ = join(__dirname, '..')
const TOPES: Record<string, number> = {
  // 26 desde CX6: RecuperadoDelPortal lee una marca de sessionStorage después de hidratar (useSyncExternalStore no sirve para «leer una vez» bajo StrictMode).
  'react-hooks/set-state-in-effect': 26,
  'react-hooks/exhaustive-deps': 4,
  '@typescript-eslint/no-explicit-any': 8,
  '@next/next/no-location-assign-relative-destination': 3,
  '@next/next/no-img-element': 1,
}

function archivos(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n.startsWith('.')) continue
    const ruta = join(dir, n)
    if (statSync(ruta).isDirectory()) archivos(ruta, salida)
    else if (/\.(ts|tsx)$/.test(n) && !/\.test\.(ts|tsx)$/.test(n) && !/\.d\.ts$/.test(n)) salida.push(ruta)
  }
  return salida
}

export interface Disable {
  archivo: string
  linea: number
  forma: string
  reglas: string[]
  motivo: string | null
}

export function disablesDe(texto: string, archivo = 'x.ts'): Disable[] {
  return texto.split('\n').flatMap((linea, i) => {
    const m = /eslint-disable(-next-line|-line)?\b([^*\n]*?)(?:\s--\s*(.*?))?\s*(?:\*\/\s*\}?\s*)?$/.exec(linea)
    if (!m || !/(\/\/|\/\*)\s*eslint-disable/.test(linea)) return []
    const reglas = (m[2] ?? '').split(',').map((r) => r.trim()).filter(Boolean)
    return [{ archivo, linea: i + 1, forma: m[1] ?? '', reglas, motivo: m[3]?.trim() || null }]
  })
}

const todos = ['app', 'lib', 'components', 'hooks'].flatMap((d) => archivos(join(RAIZ, d))).flatMap((f) => disablesDe(readFileSync(f, 'utf8'), relative(RAIZ, f).replace(/\\/g, '/')))

describe('LS495 · eslint-disable', () => {
  it('lee la forma de un disable con y sin motivo', () => {
    expect(disablesDe('// eslint-disable-next-line a/b -- porque sí')[0]).toMatchObject({ forma: '-next-line', reglas: ['a/b'], motivo: 'porque sí' })
    expect(disablesDe('x // eslint-disable-line a/b, c/d')[0]).toMatchObject({ forma: '-line', reglas: ['a/b', 'c/d'], motivo: null })
    expect(disablesDe('{/* eslint-disable-next-line a/b -- motivo largo */}')[0]).toMatchObject({ reglas: ['a/b'], motivo: 'motivo largo' })
    expect(disablesDe('/* eslint-disable */')[0]).toMatchObject({ forma: '', reglas: [] })
  })

  it('cada eslint-disable lleva su motivo en la misma línea', () => {
    const sin = todos.filter((d) => !d.motivo || d.motivo.length < 12).map((d) => `${d.archivo}:${d.linea}`)
    expect(sin, 'agregá `-- por qué` en la misma línea').toEqual([])
  })

  it('ninguno vale para todo el archivo ni sin nombrar la regla', () => {
    expect(todos.filter((d) => d.forma === '' || d.reglas.length === 0).map((d) => `${d.archivo}:${d.linea}`)).toEqual([])
  })

  it('el total por regla no sube (y si baja, se baja el tope)', () => {
    const cuenta: Record<string, number> = {}
    for (const d of todos) for (const r of d.reglas) cuenta[r] = (cuenta[r] ?? 0) + 1
    expect(cuenta).toEqual(TOPES)
  })
})
