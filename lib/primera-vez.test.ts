import { describe, expect, it } from 'vitest'
import { claveDePrimeraVez, debeMostrarPrimeraVez, marcarPrimeraVezVista } from '@/lib/primera-vez'

function almacen() {
  const datos = new Map<string, string>()
  return { getItem: (k: string) => datos.get(k) ?? null, setItem: (k: string, v: string) => void datos.set(k, v) }
}

describe('primera vez del alumno', () => {
  it('se muestra la primera vez', () => {
    expect(debeMostrarPrimeraVez(almacen(), 'u1')).toBe(true)
  })

  it('no vuelve después de saltear o terminar', () => {
    const a = almacen()
    marcarPrimeraVezVista(a, 'u1')
    expect(debeMostrarPrimeraVez(a, 'u1')).toBe(false)
  })

  it('la marca es por usuario', () => {
    const a = almacen()
    marcarPrimeraVezVista(a, 'u1')
    expect(debeMostrarPrimeraVez(a, 'u2')).toBe(true)
    expect(claveDePrimeraVez('u1')).not.toBe(claveDePrimeraVez('u2'))
  })

  it('sin almacenamiento o sin usuario no se muestra', () => {
    expect(debeMostrarPrimeraVez(null, 'u1')).toBe(false)
    expect(debeMostrarPrimeraVez(almacen(), '')).toBe(false)
    expect(() => marcarPrimeraVezVista(null, 'u1')).not.toThrow()
  })

  it('un almacenamiento que falla no rompe ni se muestra', () => {
    const roto = { getItem: () => { throw new Error('x') }, setItem: () => { throw new Error('x') } }
    expect(debeMostrarPrimeraVez(roto, 'u1')).toBe(false)
    expect(() => marcarPrimeraVezVista(roto, 'u1')).not.toThrow()
  })
})
