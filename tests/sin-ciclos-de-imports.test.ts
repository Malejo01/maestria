/**
 * CC5 · Guardia: el grafo de imports de lib, app, components y hooks no tiene ciclos.
 *
 * Se cuentan los imports de valor (`import ... from`, `export ... from`, `import('...')`) con ruta `@/` o relativa. Los `import type` y
 * `export type` no cuentan: se borran al compilar y no cierran un ciclo en ejecución. Los ciclos se buscan con Tarjan.
 */
import { existsSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')
const CARPETAS = ['lib', 'app', 'components', 'hooks']

/** Ciclos que se aceptan hoy, cada uno con su motivo. Tiene que quedar vacía. */
const EXCEPCIONES: { ciclo: string[]; motivo: string }[] = []

function listar(dir: string, acc: string[] = []): string[] {
  if (!existsSync(dir)) return acc
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n.startsWith('.')) continue
    const p = join(dir, n)
    if (statSync(p).isDirectory()) listar(p, acc)
    else if (/\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n) && !n.endsWith('.d.ts')) acc.push(p)
  }
  return acc
}

const rel = (abs: string) => abs.slice(RAIZ.length + 1).replace(/\\/g, '/')

function resolverRuta(desde: string, spec: string): string | null {
  let base: string
  if (spec.startsWith('@/')) base = join(RAIZ, spec.slice(2))
  else if (spec.startsWith('.')) base = resolve(dirname(desde), spec)
  else return null
  for (const c of [base + '.ts', base + '.tsx', join(base, 'index.ts'), join(base, 'index.tsx')]) {
    if (existsSync(c) && statSync(c).isFile()) return c
  }
  return null
}

/**
 * No se quitan comentarios con regex: un texto con barra y asterisco (un glob, por ejemplo) abriría un falso comentario y borraría imports reales (un ciclo
 * pasaría sin verse). Los imports estáticos se buscan solo al principio de una línea, así que `// import …` y ` * import …` no
 * cuentan; un import dentro de un comentario de bloque sin `*` sí cuenta, que es el error del lado seguro (da rojo, no oculta).
 */
export function importsDeValor(fuente: string): string[] {
  const txt = fuente
  const out: string[] = []
  // import x from '..' / import '..' / export { x } from '..' / export * from '..' (sin `type` tras import/export)
  const re = /(?:^|\n)\s*(import|export)\s+(type\s+)?([^;'"]*?)\s*from\s*['"]([^'"]+)['"]|(?:^|\n)\s*import\s*['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(txt))) {
    if (m[4] !== undefined) {
      if (m[2]) continue // import type / export type
      out.push(m[4])
    } else if (m[5]) out.push(m[5])
    else if (m[6]) out.push(m[6])
  }
  return out
}

export function construirGrafo(archivos: string[], leer: (abs: string) => string): Map<string, string[]> {
  const g = new Map<string, string[]>()
  for (const f of archivos) {
    const dest = new Set<string>()
    for (const spec of importsDeValor(leer(f))) {
      const r = resolverRuta(f, spec)
      if (r && r !== f) dest.add(rel(r))
    }
    g.set(rel(f), [...dest])
  }
  return g
}

/** Tarjan: devuelve las componentes fuertemente conexas con más de un nodo (`construirGrafo` descarta los auto-imports, que no son un ciclo en ejecución). */
export function ciclosDe(g: Map<string, string[]>): string[][] {
  let indice = 0
  const idx = new Map<string, number>()
  const low = new Map<string, number>()
  const enPila = new Set<string>()
  const pila: string[] = []
  const res: string[][] = []
  // iterativo, para no desbordar la pila con grafos grandes
  for (const inicio of g.keys()) {
    if (idx.has(inicio)) continue
    const trabajo: { v: string; i: number }[] = [{ v: inicio, i: 0 }]
    idx.set(inicio, indice)
    low.set(inicio, indice++)
    pila.push(inicio)
    enPila.add(inicio)
    while (trabajo.length) {
      const t = trabajo[trabajo.length - 1]
      const vecinos = g.get(t.v) ?? []
      if (t.i < vecinos.length) {
        const w = vecinos[t.i++]
        if (!g.has(w)) continue
        if (!idx.has(w)) {
          idx.set(w, indice)
          low.set(w, indice++)
          pila.push(w)
          enPila.add(w)
          trabajo.push({ v: w, i: 0 })
        } else if (enPila.has(w)) {
          low.set(t.v, Math.min(low.get(t.v)!, idx.get(w)!))
        }
      } else {
        trabajo.pop()
        if (trabajo.length) {
          const p = trabajo[trabajo.length - 1].v
          low.set(p, Math.min(low.get(p)!, low.get(t.v)!))
        }
        if (low.get(t.v) === idx.get(t.v)) {
          const comp: string[] = []
          let w: string
          do {
            w = pila.pop()!
            enPila.delete(w)
            comp.push(w)
          } while (w !== t.v)
          if (comp.length > 1) res.push(comp.sort())
        }
      }
    }
  }
  return res
}

describe('CC5 · sin ciclos de imports', () => {
  it('lib, app, components y hooks no tienen ciclos fuera de la lista de excepciones', () => {
    const archivos = CARPETAS.flatMap((c) => listar(join(RAIZ, c)))
    const ciclos = ciclosDe(construirGrafo(archivos, (abs) => leerFuente(abs)))
    const aceptados = EXCEPCIONES.map((e) => [...e.ciclo].sort().join(' | '))
    const nuevos = ciclos.filter((c) => !aceptados.includes(c.join(' | ')))
    expect(nuevos.map((c) => c.join(' <-> '))).toEqual([])
  })

  it('la lista de excepciones no tiene ciclos que ya no existen', () => {
    const archivos = CARPETAS.flatMap((c) => listar(join(RAIZ, c)))
    const ciclos = ciclosDe(construirGrafo(archivos, (abs) => leerFuente(abs))).map((c) => c.join(' | '))
    const viejos = EXCEPCIONES.filter((e) => !ciclos.includes([...e.ciclo].sort().join(' | ')))
    expect(viejos).toEqual([])
  })

  it('un ciclo sembrado en memoria da rojo', () => {
    const fuentes: Record<string, string> = {
      [join(RAIZ, 'lib/a.ts')]: "import { b } from './b'\nexport const a = b",
      [join(RAIZ, 'lib/b.ts')]: "import { c } from '@/lib/c'\nexport const b = c",
      [join(RAIZ, 'lib/c.ts')]: "import { a } from './a'\nexport const c = a",
    }
    const existe = Object.keys(fuentes)
    // resolverRuta mira el disco: para el ciclo sembrado se arma el grafo a mano con el mismo extractor de imports.
    const g = new Map<string, string[]>()
    for (const f of existe) {
      const dest = importsDeValor(fuentes[f]).map((s) => (s.startsWith('@/') ? s.slice(2) + '.ts' : 'lib/' + s.slice(2) + '.ts'))
      g.set(rel(f), dest)
    }
    expect(ciclosDe(g)).toEqual([['lib/a.ts', 'lib/b.ts', 'lib/c.ts']])
  })

  it('los imports de tipo no cuentan y los de valor sí', () => {
    const f = [
      "import type { X } from './x'",
      "export type { Y } from './y'",
      "import { z } from './z'",
      "export * from './w'",
      "const m = await import('./v')",
      "// import { q } from './q'",
      " * import { r } from './r'",
    ].join('\n')
    expect(importsDeValor(f).sort()).toEqual(['./v', './w', './z'])
  })

  it('un «/*» dentro de un texto no se come los imports que siguen', () => {
    const f = ["const patron = '**/*.ts'", "import { a } from './a'", "const fin = '*/'", "import { b } from './b'"].join('\n')
    expect(importsDeValor(f).sort()).toEqual(['./a', './b'])
  })
})
