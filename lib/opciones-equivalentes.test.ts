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
    expect(opcionesEquivalentes(['7/12 de litro', '7/12', '1/3 de litro', '2 litros'])).toBeNull()
    expect(opcionesEquivalentes(['7/12 de litro', '7/12', '1/3 de litro', '2 litros'], 'Cuántos litros quedan?')).toEqual([0, 1])
    expect(opcionesEquivalentes(['7/12 de litro', '7/12 de litro', '1/3 de litro', '2 litros'])).toEqual([0, 1])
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
  it('si el enunciado habla de equivalencia, no se aplica', () => {
    expect(opcionesEquivalentes(['1/2', '2/4', '3/4', '1/3'], 'Cuál de estas fracciones NO es equivalente a 3/6?')).toBeNull()
    expect(opcionesEquivalentes(['1/2', '2/4', '3/4', '1/3'], 'Cuál es la fracción de la torta que queda?')).toEqual([0, 1])
  })
  it('«12» y «12 años» son distintas salvo que la unidad esté en el enunciado', () => {
    expect(opcionesEquivalentes(['12', '12 años', '10', '8'], 'Qué edad tiene Ana?')).toBeNull()
    expect(opcionesEquivalentes(['12', '12 años', '10', '8'], 'Cuántos años tiene Ana?')).toEqual([0, 1])
  })
  it('«2.500» es dos mil quinientos y «0.500» es medio', () => {
    expect(valorDeOpcion('2.500')?.valor).toBe(2500)
    expect(valorDeOpcion('0.500')?.valor).toBe(0.5)
    expect(valorDeOpcion('2.5')?.valor).toBe(2.5)
  })
  it('caso real B3: mismo número y unidad con distinta justificación', () => {
    const opciones = [
      'A) 5/12 de litro',
      'B) 7/12 de litro, porque se suman los denominadores y se conserva el numerador',
      'C) 7/12 de litro, porque se buscan fracciones con el mismo denominador y se suman',
      'D) 2/7 de litro',
    ]
    expect(opcionesEquivalentes(opciones)).toEqual([1, 2])
    expect(opcionesEquivalentes(['7/12 de litro — se suman', '7/12 de litro: sale de sumar', '1/2 de litro', '1/3 de litro'])).toEqual([0, 1])
  })
  it('«12 manzanas» y «12 peras» siguen siendo distintas, con o sin justificación', () => {
    expect(opcionesEquivalentes(['12 manzanas, porque sí', '12 peras, porque no', '3', '4'])).toBeNull()
  })
})
