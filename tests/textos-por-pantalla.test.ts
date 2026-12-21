import { describe, expect, it } from 'vitest'
import {
  ahorroPorContexto,
  exportacionesDeTextos,
  grafoDeCliente,
  importsDeUnModulo,
  leeElArchivoDeTextos,
  pesoDeConjunto,
  resolverConArchivos,
  resumenPorRuta,
} from '../scripts/qa/lib/textos-por-pantalla.mjs'

// Un árbol de mentira en memoria: ruta -> fuente.
function arbol(archivos: Record<string, string>, entradas: string[]) {
  const leer = (r: string) => archivos[r]
  const resolver = resolverConArchivos((r) => r in archivos)
  return grafoDeCliente(entradas, leer, resolver)
}

const TEXTOS = "export const A = { x: 'a' }\nexport const B = { x: 'b' }\nexport const C = { x: 'c' }\nexport type T = string\nexport function f() { return 1 }\n"

describe('exportacionesDeTextos', () => {
  it('lista const y function con tamaño, sin los tipos', () => {
    const e = exportacionesDeTextos(TEXTOS)
    expect(e.map((x) => x.nombre)).toEqual(['A', 'B', 'C', 'f'])
    expect(e[0].bytes).toBeGreaterThan(0)
    expect(e[0].gz).toBeGreaterThan(0)
  })
  it('pesoDeConjunto suma bytes del conjunto elegido', () => {
    const e = exportacionesDeTextos(TEXTOS)
    const p = pesoDeConjunto(e, ['A', 'B'])
    expect(p.cantidad).toBe(2)
    expect(p.bytes).toBe(e[0].bytes + e[1].bytes)
    expect(pesoDeConjunto(e, []).gz).toBe(0)
  })
})

describe('importsDeUnModulo', () => {
  it('detecta use client, nombres, namespace, reexport y dynamic', () => {
    const m = importsDeUnModulo(`'use client'
import { A, B as Z } from '@/lib/textos'
import D from './d'
import * as T from './t'
import type { Q } from './q'
export { X } from './textos'
export * from './todo'
const L = dynamic(() => import('./perezoso'))`)
    expect(m.usaCliente).toBe(true)
    const por = (d: string) => m.imports.find((i: { desde: string }) => i.desde === d)!
    expect(por('@/lib/textos').nombres).toEqual(['A', 'B'])
    expect(por('./d').nombres).toEqual(['default'])
    expect(por('./t').todo).toBe(true)
    expect(m.imports.some((i: { desde: string }) => i.desde === './q')).toBe(false)
    expect(por('./textos').reexporta).toBe(true)
    expect(por('./todo').todo).toBe(true)
    expect(por('./perezoso').diferido).toBe(true)
  })
  it('sin directiva no es de cliente', () => {
    expect(importsDeUnModulo("import { A } from '@/lib/textos'").usaCliente).toBe(false)
  })
})

describe('grafoDeCliente', () => {
  it('un import con nombres en un use client alcanza esos nombres', () => {
    const g = arbol(
      {
        'app/page.tsx': "import { Pantalla } from '@/components/p'\nexport default function P() { return null }",
        'components/p.tsx': "'use client'\nimport { A, B } from '@/lib/textos'\nexport const Pantalla = () => null",
        'lib/textos.ts': TEXTOS,
      },
      ['app/page.tsx'],
    )
    expect([...g.nombres].sort()).toEqual(['A', 'B'])
    expect(g.modulosCliente.has('components/p.tsx')).toBe(true)
  })

  it('el mismo import en un archivo de servidor no alcanza nada', () => {
    const g = arbol(
      {
        'app/page.tsx': "import { A } from '@/lib/textos'\nexport default function P() { return A }",
        'lib/textos.ts': TEXTOS,
      },
      ['app/page.tsx'],
    )
    expect(g.nombres.size).toBe(0)
  })

  it('un módulo de lib sin use client, importado desde uno de cliente, cuenta', () => {
    const g = arbol(
      {
        'app/page.tsx': "import { P } from '@/components/p'",
        'components/p.tsx': "'use client'\nimport { util } from '@/lib/util'",
        'lib/util.ts': "import { C } from './textos'\nexport const util = () => C",
        'lib/textos.ts': TEXTOS,
      },
      ['app/page.tsx'],
    )
    expect([...g.nombres]).toEqual(['C'])
    expect([...g.intermedios]).toEqual(['lib/util.ts'])
  })

  it('import * as cuenta como todo y se lista aparte', () => {
    const g = arbol(
      {
        'app/page.tsx': "import { P } from '@/components/p'",
        'components/p.tsx': "'use client'\nimport * as T from '@/lib/textos'",
        'lib/textos.ts': TEXTOS,
      },
      ['app/page.tsx'],
    )
    expect([...g.todo]).toEqual(['components/p.tsx'])
  })

  it('una reexportación se sigue', () => {
    const g = arbol(
      {
        'app/page.tsx': "import { P } from '@/components/p'",
        'components/p.tsx': "'use client'\nimport { A } from '@/lib/atajo'",
        'lib/atajo.ts': "export { B } from './textos'\nexport { A } from './textos'",
        'lib/textos.ts': TEXTOS,
      },
      ['app/page.tsx'],
    )
    expect([...g.nombres].sort()).toEqual(['A', 'B'])
    expect([...g.reexportan]).toEqual(['lib/atajo.ts'])
  })

  it('un dynamic import queda diferido y no suma a lo inicial', () => {
    const g = arbol(
      {
        'app/page.tsx': "import { P } from '@/components/p'",
        'components/p.tsx': "'use client'\nconst L = dynamic(() => import('./lento'))",
        'components/lento.tsx': "'use client'\nimport { B } from '@/lib/textos'",
        'lib/textos.ts': TEXTOS,
      },
      ['app/page.tsx'],
    )
    expect(g.nombres.size).toBe(0)
    expect([...g.diferidos]).toEqual(['B'])
  })

  it('un ciclo de imports no cuelga', () => {
    const g = arbol(
      {
        'app/page.tsx': "import { P } from '@/components/a'",
        'components/a.tsx': "'use client'\nimport { b } from './b'\nimport { A } from '@/lib/textos'",
        'components/b.tsx': "import { a } from './a'",
        'lib/textos.ts': TEXTOS,
      },
      ['app/page.tsx'],
    )
    expect([...g.nombres]).toEqual(['A'])
  })

  it('un layout de servidor cuenta con sus clientes', () => {
    const g = arbol(
      {
        'app/layout.tsx': "import { Barra } from '@/components/barra'",
        'app/page.tsx': "export default function P() { return null }",
        'components/barra.tsx': "'use client'\nimport { C } from '@/lib/textos'",
        'lib/textos.ts': TEXTOS,
      },
      ['app/layout.tsx', 'app/page.tsx'],
    )
    expect([...g.nombres]).toEqual(['C'])
  })
})

describe('resumenPorRuta', () => {
  const e = exportacionesDeTextos(TEXTOS)
  const rutas = new Map<string, { nombres: Set<string>; todo: Set<string> }>([
    ['/a', { nombres: new Set(['A']), todo: new Set() }],
    ['/b', { nombres: new Set(['A', 'B']), todo: new Set() }],
  ])

  it('calcula el techo de ahorro como lo que usan otras rutas y esta no', () => {
    const r = resumenPorRuta(rutas, e)
    expect(r.porRuta.get('/a')!.techo.nombres).toEqual(['B'])
    expect(r.porRuta.get('/b')!.techo.bytes).toBe(0)
    expect(r.comun.nombres).toEqual(['A'])
    expect(r.union.nombres).toEqual(['A', 'B'])
    expect(r.soloServidor.nombres).toEqual(['C', 'f'])
  })

  it('el techo de una ruta que usa todo es 0', () => {
    const r = resumenPorRuta(new Map([...rutas, ['/t', { nombres: new Set<string>(), todo: new Set(['x']) }]]), e)
    expect(r.porRuta.get('/t')!.techo.bytes).toBe(0)
    expect(r.porRuta.get('/t')!.conTodo).toBe(true)
    expect(r.porRuta.get('/a')!.techo.nombres).toEqual(['B', 'C', 'f'])
  })
})

describe('leeElArchivoDeTextos', () => {
  it('distingue leer el archivo de importarlo', () => {
    expect(leeElArchivoDeTextos("import { A } from '@/lib/textos'")).toBe(false)
    expect(leeElArchivoDeTextos("const s = readFileSync(join(R, 'lib', 'textos.ts'), 'utf8')")).toBe(true)
    expect(leeElArchivoDeTextos("const s = readFileSync('lib/textos.ts', 'utf8')")).toBe(true)
  })
})

describe('ahorroPorContexto', () => {
  const e = exportacionesDeTextos(TEXTOS)
  const ctx = (r: string) => (r.startsWith('/teacher') ? 'docente' : 'alumno')
  it('saca lo que usan solo los otros contextos y deja en común lo compartido', () => {
    const rutas = new Map<string, { nombres: Set<string>; todo: Set<string> }>([
      ['/home', { nombres: new Set(['A']), todo: new Set() }],
      ['/teacher', { nombres: new Set(['A', 'B']), todo: new Set() }],
      ['/teacher/x', { nombres: new Set(['C']), todo: new Set() }],
    ])
    const r = ahorroPorContexto(rutas, e, ctx)
    expect(r.get('/home')!.nombres).toEqual(['B', 'C'])
    expect(r.get('/teacher')!.nombres).toEqual([])
  })
})
