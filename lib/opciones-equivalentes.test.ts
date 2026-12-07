import { describe, expect, it } from 'vitest'
import { opcionesEquivalentes, valorDeOpcion } from '@/lib/opciones-equivalentes'

describe('valorDeOpcion', () => {
  it('lee fracción, decimal con coma o punto, porcentaje y entero', () => {
    expect(valorDeOpcion('7/12')?.valor).toBeCloseTo(7 / 12)
    expect(valorDeOpcion('0,5')?.valor).toBe(0.5)
    expect(valorDeOpcion('0.5')?.valor).toBe(0.5)
    expect(valorDeOpcion('50 %')?.valor).toBe(0.5)
    expect(valorDeOpcion('12')?.valor).toBe(12)
    expect(valorDeOpcion('1.000')?.valor).toBe(1000)
    expect(valorDeOpcion('$\\frac{7}{12}$')?.valor).toBeCloseTo(7 / 12)
  })
  it('extrae el número cuando hay texto alrededor', () => {
    expect(valorDeOpcion('7/12 de litro')?.valor).toBeCloseTo(7 / 12)
  })
  it('no interpreta opciones con varios números ni sin número', () => {
    expect(valorDeOpcion('2 y 3')).toBeNull()
    expect(valorDeOpcion('Se suman los denominadores')).toBeNull()
    expect(valorDeOpcion(undefined)).toBeNull()
  })
})

describe('opcionesEquivalentes', () => {
  it('caso real: B y C iguales (7/12)', () => {
    expect(opcionesEquivalentes(['5/12', '7/12', '7/12', '1/2'])).toEqual([1, 2])
  })
  it('caso real: una opción equivalente a la clave (6/8 = 9/12)', () => {
    expect(opcionesEquivalentes(['3/4', '9/12', '1/4', '5/6'])).toEqual([0, 1])
    expect(opcionesEquivalentes(['6/8', '2/3', '9/12', '1/2'])).toEqual([0, 2])
  })
  it('decimal y porcentaje equivalentes', () => {
    expect(opcionesEquivalentes(['0,5', '1/2', '0,25', '2'])).toEqual([0, 1])
    expect(opcionesEquivalentes(['25 %', '0.25', '3', '4'])).toEqual([0, 1])
  })
  it('con unidad o texto alrededor', () => {
    expect(opcionesEquivalentes(['7/12 de litro', '7/12', '1/3 de litro', '2 litros'])).toEqual([0, 1])
    expect(opcionesEquivalentes(['10 m', '10 km', '5 m', '1 m'])).toBeNull()
  })
  it('no marca opciones distintas ni conceptuales', () => {
    expect(opcionesEquivalentes(['5/12', '7/12', '1/2', '3/4'])).toBeNull()
    expect(opcionesEquivalentes(['2 y 3', '2 y 5', 'x = 2', 'y = 2'])).toBeNull()
    expect(opcionesEquivalentes(['La mitosis', 'La meiosis', 'La fisión', 'La gemación'])).toBeNull()
    expect(opcionesEquivalentes(undefined)).toBeNull()
  })
  it('no confunde expresiones algebraicas (2x, x·2, x²)', () => {
    expect(opcionesEquivalentes(['2x', 'x·2', 'x²', '4x/2'])).toBeNull()
  })
})
