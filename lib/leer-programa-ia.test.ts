import { describe, expect, it } from 'vitest'
import { pedidoDeLectura } from './leer-programa-ia'

describe('BK1 · el pedido de lectura', () => {
  it('es el de la corrida 1 (la 2 agregó reglas y empeoró el conjunto): sin las reglas de temas', () => {
    const p = pedidoDeLectura('UNIDAD 1\nÁlgebra')
    expect(p).not.toContain('cada línea o celda es un tema propio')
    expect(p).not.toContain('Cada tema es un concepto')
    expect(p.endsWith('PROGRAMA:\nUNIDAD 1\nÁlgebra')).toBe(true)
  })
})
