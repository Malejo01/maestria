import { describe, expect, it } from 'vitest'
import { CLAVE_ALGO_NO_ANDUVO, esPrimeraVez, marcarComoVisto } from './algo-no-anduvo'

const almacen = () => {
  const d = new Map<string, string>()
  return { getItem: (k: string) => d.get(k) ?? null, setItem: (k: string, v: string) => void d.set(k, v) }
}
const roto = {
  getItem: () => {
    throw new Error('bloqueado')
  },
  setItem: () => {
    throw new Error('bloqueado')
  },
}

describe('AM6 · primera vez del botón de reportar', () => {
  it('la primera vez lo es, y después de marcarla ya no', () => {
    const a = almacen()
    expect(esPrimeraVez(a)).toBe(true)
    marcarComoVisto(a)
    expect(a.getItem(CLAVE_ALGO_NO_ANDUVO)).toBe('1')
    expect(esPrimeraVez(a)).toBe(false)
  })
  it('con el almacenamiento roto o ausente cuenta como primera vez y no explota', () => {
    expect(esPrimeraVez(roto)).toBe(true)
    expect(esPrimeraVez(null)).toBe(true)
    expect(() => marcarComoVisto(roto)).not.toThrow()
  })
})
