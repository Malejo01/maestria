import { describe, expect, it } from 'vitest'
import { clavePractico, diaAnterior, diaArgentinoDe, diaSiguiente, esNombreUtil, pendientesDelDia, temaDelIntento, temaQueMasLeCuesta } from './mail-practico'

describe('esNombreUtil', () => {
  it('acepta nombres reales y rechaza invitados genéricos', () => {
    expect(esNombreUtil('Juan Pérez')).toBe(true)
    expect(esNombreUtil('Invitado')).toBe(false)
    expect(esNombreUtil('Invitada 3')).toBe(false)
    expect(esNombreUtil('  ')).toBe(false)
    expect(esNombreUtil(null)).toBe(false)
    expect(esNombreUtil('a')).toBe(false)
    expect(esNombreUtil('juan@mail.com')).toBe(false)
  })
})

describe('temaQueMasLeCuesta', () => {
  it('el tema con menor proporción de aciertos', () => {
    expect(
      temaQueMasLeCuesta([
        { tema: 'Funciones', correcta: true },
        { tema: 'Logaritmos: definición', correcta: false },
        { tema: 'Logaritmos: definición', correcta: true },
        { tema: 'Límites', correcta: false },
        { tema: 'Límites', correcta: false },
      ]),
    ).toBe('límites')
  })
  it('sin errores, sin temas o sin corregir: null', () => {
    expect(temaQueMasLeCuesta([{ tema: 'Funciones', correcta: true }])).toBeNull()
    expect(temaQueMasLeCuesta([{ tema: null, correcta: false }])).toBeNull()
    expect(temaQueMasLeCuesta([{ tema: 'Funciones', correcta: null }])).toBeNull()
    expect(temaQueMasLeCuesta([])).toBeNull()
  })
})

describe('temaDelIntento', () => {
  it('primer tema o la materia', () => {
    expect(temaDelIntento(['Funciones lineales'], 'Matemática')).toBe('funciones lineales')
    expect(temaDelIntento([], 'Matemática')).toBe('matemática')
    expect(temaDelIntento([], null)).toBe('en MaestrIA')
  })
})

describe('el día', () => {
  it('es el de Argentina', () => {
    expect(diaArgentinoDe('2026-12-01T02:00:00Z')).toBe('2026-11-30')
    expect(diaSiguiente('2026-11-30')).toBe('2026-12-01')
    expect(clavePractico('2026-11-30')).toBe('practico|2026-11-30')
  })
})

describe('pendientesDelDia', () => {
  const p = (alumnoId: string, nombre: string, cuando: string) => ({ alumnoId, nombre, cuando })
  const mail = '2026-11-30T15:00:30Z'
  it('cuenta los que terminaron después del mail, con nombre útil, ese día', () => {
    const lista = [
      p('a', 'Ana', '2026-11-30T15:00:00Z'), // disparó el mail: anterior, no cuenta
      p('g', 'Invitado', '2026-11-30T16:00:00Z'), // nombre inútil
      p('c', 'Carla', '2026-11-30T18:00:00Z'),
      p('b', 'Beto', '2026-11-30T16:30:00Z'),
      p('x', 'Xavi', '2026-11-29T16:00:00Z'), // otro día
    ]
    expect(pendientesDelDia(lista, '2026-11-30', mail).map((x) => x.alumnoId)).toEqual(['b', 'c'])
  })
  it('sin mail ese día no hay pendientes', () => {
    expect(pendientesDelDia([p('b', 'Beto', '2026-11-30T16:30:00Z')], '2026-11-30', null)).toEqual([])
  })
})

describe('diaAnterior', () => {
  it('resta un día', () => expect(diaAnterior('2026-12-01')).toBe('2026-11-30'))
})
