import { describe, expect, it } from 'vitest'
import { accesoALaMateria, puedeGenerar } from './autodidacta'

/** L59 (K2) · Gratis: un diagnóstico y dos prácticas. */
const hoy = new Date('2026-12-29T15:00:00Z')
const con = (usos: Record<string, number>) => accesoALaMateria({ paseHasta: null, usos, hoy })

describe('K2 · cupo gratis', () => {
  it('un diagnóstico y dos prácticas', () => {
    expect(con({}).quedan).toEqual({ diagnostico: 1, practica: 2, simulacro: 0 })
  })
  it('después del primer diagnóstico no hay otro', () => {
    expect(puedeGenerar(con({ diagnostico: 1 }), 'diagnostico')).toBe(false)
    expect(puedeGenerar(con({ diagnostico: 1 }), 'practica')).toBe(true)
  })
})
