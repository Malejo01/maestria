import { describe, expect, it } from 'vitest'
import { normalizeLine, isLikelyUnitLine } from './texto-de-programa'

describe('texto de programa (LS335)', () => {
  it('normalizeLine: espacios duros, repetidos y bordes', () => {
    expect(normalizeLine('  Unidad\u00A01 \t  Funciones  ')).toBe('Unidad 1 Funciones')
    expect(normalizeLine('')).toBe('')
  })
  it('isLikelyUnitLine: unidad, unit, módulo/modulo, eje y bloque', () => {
    for (const l of ['Unidad 1', 'unit 2', 'Módulo 3', 'modulo 3', 'Eje 4', 'BLOQUE 1', 'Unidad']) expect(isLikelyUnitLine(l)).toBe(true)
    for (const l of ['Funciones', ' Unidad 1', 'La unidad 1']) expect(isLikelyUnitLine(l)).toBe(false)
  })
})
