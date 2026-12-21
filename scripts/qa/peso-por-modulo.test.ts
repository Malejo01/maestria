import { describe, expect, it } from 'vitest'
import { comunes, lineaDeTrozo, masPesados, nombreDeModulo, nombreDeTrozo, sumar, trozosDeUnManifiesto } from './lib/por-modulo.mjs'

// Un manifiesto de ejemplo, fijo: dos páginas que comparten el trozo del caparazón y los textos.
const A = {
  entryJSFiles: { '[project]/app/layout': ['static/chunks/entrada.js'], '[project]/app/autodidacta/page': ['static/chunks/entrada.js', 'static/chunks/pagina-a.js'] },
  clientModules: {
    '[project]/components/caparazon/caparazon.tsx': { chunks: ['/_next/static/chunks/comun.js'] },
    '[project]/components/caparazon/caparazon.tsx#Caparazon': { chunks: ['/_next/static/chunks/comun.js'] },
    '[project]/lib/textos.ts <module evaluation>': { chunks: ['/_next/static/chunks/textos.js'] },
    '[project]/.claude/worktrees/x/components/a.tsx': { chunks: ['/_next/static/chunks/pagina-a.js', '/_next/static/css/estilo.css'] },
  },
}
const B = {
  entryJSFiles: { '[project]/app/layout': ['static/chunks/entrada.js'] },
  clientModules: {
    '[project]/components/caparazon/caparazon.tsx': { chunks: ['/_next/static/chunks/comun.js'] },
    '[project]/lib/textos.ts': { chunks: ['/_next/static/chunks/textos.js'] },
    '[project]/components/b.tsx': { chunks: ['/_next/static/chunks/pagina-b.js'] },
  },
}
const pesos = new Map([
  ['static/chunks/entrada.js', { crudo: 1000, gz: 400 }],
  ['static/chunks/comun.js', { crudo: 5000, gz: 2000 }],
  ['static/chunks/textos.js', { crudo: 20000, gz: 6000 }],
  ['static/chunks/pagina-a.js', { crudo: 3000, gz: 1000 }],
  ['static/chunks/pagina-b.js', { crudo: 3000, gz: 1500 }],
])

describe('peso por módulo (CS5)', () => {
  it('limpia los nombres de módulos y de trozos', () => {
    expect(nombreDeModulo('[project]/lib/textos.ts <module evaluation>')).toBe('lib/textos.ts')
    expect(nombreDeModulo('[project]/components/caparazon/caparazon.tsx#Caparazon')).toBe('components/caparazon/caparazon.tsx')
    expect(nombreDeModulo('[project]/.claude/worktrees/x/components/a.tsx')).toBe('components/a.tsx')
    expect(nombreDeTrozo('/_next/static/chunks/a.js')).toBe('static/chunks/a.js')
    expect(nombreDeTrozo('static/chunks/a.js')).toBe('static/chunks/a.js')
  })

  it('agrupa los módulos por trozo, sin repetir y sin contar lo que no es JS', () => {
    const t = trozosDeUnManifiesto(A)
    expect([...t.keys()].sort()).toEqual(['static/chunks/comun.js', 'static/chunks/entrada.js', 'static/chunks/pagina-a.js', 'static/chunks/textos.js'])
    expect([...t.get('static/chunks/comun.js')!]).toEqual(['components/caparazon/caparazon.tsx'])
    expect([...t.get('static/chunks/entrada.js')!]).toEqual([])
    expect([...t.get('static/chunks/pagina-a.js')!]).toEqual(['components/a.tsx'])
  })

  it('ordena por peso comprimido y corta en N', () => {
    const t = trozosDeUnManifiesto(A)
    const lista = masPesados(t, pesos, 2)
    expect(lista.map((x) => x.trozo)).toEqual(['static/chunks/textos.js', 'static/chunks/comun.js'])
    expect(lista[0]).toMatchObject({ crudo: 20000, gz: 6000, modulos: ['lib/textos.ts'] })
  })

  it('un trozo sin peso conocido pesa 0 y va al final', () => {
    const lista = masPesados(new Map([['a.js', new Set<string>()], ['static/chunks/comun.js', new Set<string>()]]), pesos)
    expect(lista.map((x) => x.trozo)).toEqual(['static/chunks/comun.js', 'a.js'])
  })

  it('los comunes son los trozos de todas las páginas, con la unión de sus módulos', () => {
    const c = comunes([trozosDeUnManifiesto(A), trozosDeUnManifiesto(B)])
    expect([...c.keys()].sort()).toEqual(['static/chunks/comun.js', 'static/chunks/entrada.js', 'static/chunks/textos.js'])
    expect(sumar(c, pesos)).toEqual({ crudo: 26000, gz: 8400 })
    expect(comunes([])).toEqual(new Map())
    expect(comunes([trozosDeUnManifiesto(B)]).size).toBe(4)
  })

  it('la línea de un trozo lista sus módulos y cuenta los que no entran', () => {
    const l = lineaDeTrozo({ trozo: 't.js', modulos: ['a', 'b', 'c'], crudo: 2048, gz: 1024 }, 2)
    expect(l).toContain('1.0 KB gzip')
    expect(l).toContain('- a')
    expect(l).toContain('… y 1 módulos más')
    expect(l).not.toContain('- c')
  })
})
