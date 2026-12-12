import { describe, expect, it } from 'vitest'
import { parseHeuristic, pedidoDeLectura } from './leer-programa-ia'

describe('BK1 · el pedido de lectura', () => {
  it('es el de la corrida 1 (la 2 agregó reglas y empeoró el conjunto): sin las reglas de temas', () => {
    const p = pedidoDeLectura('UNIDAD 1\nÁlgebra')
    expect(p).not.toContain('cada línea o celda es un tema propio')
    expect(p).not.toContain('Cada tema es un concepto')
    expect(p.endsWith('PROGRAMA:\nUNIDAD 1\nÁlgebra')).toBe(true)
  })
})

describe('LS356 · parseHeuristic reconoce «modulo» sin tilde', () => {
  it('«Modulo 1», «Módulo 2» y «UNIDAD 3» abren unidad; una línea común no', () => {
    const r = parseHeuristic('Modulo 1\nSumas, restas\nMódulo 2\nFracciones\nUNIDAD 3\nGeometría')
    expect(r.units.map((u: { name: string }) => u.name)).toEqual(['Modulo 1', 'Módulo 2', 'UNIDAD 3'])
    expect(parseHeuristic('Sumas, restas').units.map((u: { name: string }) => u.name)).toEqual(['Unidad 1'])
  })
})
