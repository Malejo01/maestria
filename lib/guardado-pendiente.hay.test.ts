import { describe, expect, it } from 'vitest'
import { claveDePendiente, hayPendientesEnElDispositivo } from './guardado-pendiente'

function almacen(claves: string[]) {
  return { length: claves.length, key: (i: number) => claves[i] ?? null }
}

describe('EQB7.1 · hayPendientesEnElDispositivo', () => {
  it('sin almacén o sin claves del prefijo: no', () => {
    expect(hayPendientesEnElDispositivo(null)).toBe(false)
    expect(hayPendientesEnElDispositivo(almacen(['otra', 'maestria:viewer-id']))).toBe(false)
  })
  it('con una clave de pendiente de cualquier persona: sí', () => {
    expect(hayPendientesEnElDispositivo(almacen(['x', claveDePendiente('u9', 'c1')]))).toBe(true)
  })
  it('si no se puede mirar, se asume que sí (se hace lo de siempre)', () => {
    expect(hayPendientesEnElDispositivo({ length: 1, key: () => { throw new Error('bloqueado') } })).toBe(true)
  })
})
