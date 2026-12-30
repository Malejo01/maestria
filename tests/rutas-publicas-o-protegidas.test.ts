import { readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { esRutaProtegida, esRutaPublica, PREFIJOS_PROTEGIDOS } from '@/lib/rutas-publicas'

/**
 * L62-7 · Sin sesión, el proxy manda al ingreso solo lo que está bajo `PREFIJOS_PROTEGIDOS`; lo demás que no sea público da
 * 404. Así que cada pantalla (y cada `route.ts` fuera de /api) tiene que estar en una de las dos listas: si agregás una y no
 * está en ninguna, quien no entró ve «no encontrada» en vez del ingreso.
 */
const APP = join(__dirname, '..', 'app')

function rutas(carpeta: string): string[] {
  return readdirSync(carpeta, { withFileTypes: true }).flatMap((e) => {
    const completa = join(carpeta, e.name)
    if (e.isDirectory()) return completa === join(APP, 'api') ? [] : rutas(completa)
    if (e.name !== 'page.tsx' && e.name !== 'route.ts') return []
    const partes = relative(APP, carpeta)
      .split(/[\\/]/)
      .filter((p) => p !== '' && !p.startsWith('(') && !p.startsWith('[['))
      .map((p) => (p.startsWith('[') ? 'x' : p))
    return [`/${partes.join('/')}`]
  })
}

describe('L62-7 · cada ruta es pública o protegida', () => {
  const todas = rutas(APP)

  it('encuentra las pantallas', () => {
    expect(todas.length).toBeGreaterThan(50)
  })

  it('ninguna queda sin lista, ni en las dos', () => {
    expect(todas.filter((r) => !esRutaPublica(r) && !esRutaProtegida(r)), 'sin lista: sumala a rutas-publicas.ts').toEqual([])
    expect(todas.filter((r) => esRutaPublica(r) && esRutaProtegida(r))).toEqual([])
  })

  it('ningún prefijo protegido sobra', () => {
    for (const prefijo of PREFIJOS_PROTEGIDOS) expect(todas.some((r) => r === prefijo || r.startsWith(`${prefijo}/`)), prefijo).toBe(true)
  })
})
