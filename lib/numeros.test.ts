import { describe, expect, it } from 'vitest'
import { comaDecimal, formatearNumero, formatearPesos, formatearPesosConCentavos } from './numeros'
import { parseNumericAnswer } from './numeric-answer'

describe('formatearNumero (K1)', () => {
  it('los cuatro ejemplos del encargo', () => {
    expect(formatearNumero(0.9166666666666666)).toBe('0,9167')
    expect(formatearNumero(3.14)).toBe('3,14')
    expect(formatearNumero(680)).toBe('680')
    expect(formatearNumero(12500)).toBe('12.500')
  })

  it('negativos, enteros y ceros sobrantes', () => {
    expect(formatearNumero(-0.75)).toBe('-0,75')
    expect(formatearNumero(-12500.5)).toBe('-12.500,5')
    expect(formatearNumero(13)).toBe('13')
    expect(formatearNumero(-7)).toBe('-7')
    expect(formatearNumero(0)).toBe('0')
    expect(formatearNumero(2.5)).toBe('2,5')
    expect(formatearNumero(0.1 + 0.2)).toBe('0,3')
    expect(formatearNumero(1500)).toBe('1.500')
  })

  it('un valor muy chico no se muestra como 0', () => {
    expect(formatearNumero(0.00001)).toBe('0,00001')
    expect(formatearNumero(-0.000012345)).toBe('-0,00001235')
  })

  it('con decimales fijos, para una nota', () => {
    expect(formatearNumero(7, { decimales: 1 })).toBe('7,0')
    expect(formatearNumero(6.66666, { decimales: 2 })).toBe('6,67')
  })

  it('lo que no es un número queda vacío', () => {
    expect(formatearNumero(NaN)).toBe('')
    expect(formatearNumero(Infinity)).toBe('')
  })

  it('lo que mostramos vuelve a entrar igual por el campo del alumno', () => {
    for (const valor of [3.5, -1.75, 0.1, 13, 0.25, 1234.5, 12500, 1500, -0.75]) {
      expect(parseNumericAnswer(formatearNumero(valor))).toBe(valor)
    }
  })
})

describe('comaDecimal: los números de un texto generado (K1)', () => {
  it('pasa el punto decimal a coma en el texto', () => {
    expect(comaDecimal('El resultado es 0.75 y no 3.14.')).toBe('El resultado es 0,75 y no 3,14.')
    expect(comaDecimal('Vale -2.5')).toBe('Vale -2,5')
  })

  it('dentro de una fórmula la coma va como {,}', () => {
    expect(comaDecimal('Calculá $3.14 \\cdot 2$')).toBe('Calculá $3{,}14 \\cdot 2$')
  })

  it('redondea un decimal de máquina', () => {
    expect(comaDecimal('0.9166666666666666')).toBe('0,9167')
  })

  it('no toca lo ambiguo ni lo que no es un decimal', () => {
    // Tres cifras después del punto: en español es mil quinientos.
    expect(comaDecimal('Hay 1.500 alumnos')).toBe('Hay 1.500 alumnos')
    expect(comaDecimal('El 19.11.2026')).toBe('El 19.11.2026')
    expect(comaDecimal('Versión 1.2.3')).toBe('Versión 1.2.3')
    expect(comaDecimal('Terminó. 5 personas')).toBe('Terminó. 5 personas')
    expect(comaDecimal('Ya tiene coma: 0,75')).toBe('Ya tiene coma: 0,75')
  })

  it('respeta el código entre comillas invertidas', () => {
    expect(comaDecimal('En Python, `x = 3.14` guarda 3.14')).toBe('En Python, `x = 3.14` guarda 3,14')
  })
})

describe('LS366 · máximo de decimales y pesos', () => {
  it('maximoDecimales: hasta ese tanto, sin ceros de más, con coma', () => {
    expect(formatearNumero(2.5, { maximoDecimales: 2 })).toBe('2,5')
    expect(formatearNumero(0.12345, { maximoDecimales: 2 })).toBe('0,12')
    expect(formatearNumero(-0.001, { maximoDecimales: 2 })).toBe('0')
    expect(formatearNumero(3, { maximoDecimales: 2 })).toBe('3')
    expect(formatearNumero(12345.5, { maximoDecimales: 2 })).toBe('12.345,5')
    expect(formatearNumero(12345.5, { maximoDecimales: 2, sinMiles: true })).toBe('12345,5')
  })
  it('formatearPesos: sin centavos, punto de miles (el precio que ve la gente)', () => {
    expect(formatearPesos(20000).replace(/\s/g, ' ')).toBe('$ 20.000')
    expect(formatearPesos(150000.4).replace(/\s/g, ' ')).toBe('$ 150.000')
  })
  it('formatearPesosConCentavos: hasta dos decimales, «—» sin valor (gasto y costos del embudo)', () => {
    expect(formatearPesosConCentavos(null)).toBe('—')
    expect(formatearPesosConCentavos(0)).toBe('$ 0')
    expect(formatearPesosConCentavos(1234.5)).toBe('$ 1.234,5')
  })
})

describe('EQD7.3 · comaDecimal no toca código ni versiones', () => {
  it.each([
    'float x = 2.5;', 'range(0.5)', 'margin: 1.5em', 'La v1.5 salió ayer', 'HTTP/1.1', 'print(2.5)', 'x = Math.round(2.5)', 'if (nota > 6.5)',
    'total += 2.5;', 'return 0.5;', 'width=2.5', 'max_value=0.5', '<input step="0.5">', 'const p = { a: 1.5, b: 2; }', 'while (x < 0.5) {', 'for i in range(1, 2.5):',
  ])('código: %s', (texto) => expect(comaDecimal(texto)).toBe(texto))

  it.each([
    ['mide 2.5 m', 'mide 2,5 m'], ['mide 2.5m', 'mide 2,5m'], ['x = 2.5', 'x = 2,5'], ['x=2.5', 'x=2,5'], ['AB=3.5 cm', 'AB=3,5 cm'], ['sale $2.5', 'sale $2,5'], ['f(2.5)', 'f(2,5)'],
    ['sen(0.5) y log(2.5)', 'sen(0,5) y log(2,5)'], ['el doble (2.5)', 'el doble (2,5)'], ['El 2.5x de antes', 'El 2,5x de antes'], ['La altura es 2.5 m;', 'La altura es 2,5 m;'],
    ['A = {1.5; 2.5}', 'A = {1,5; 2,5}'], ['S/2.5', 'S/2,5'], ['Son 1.5 km/h', 'Son 1,5 km/h'], ['(a) 0.5 y (b) 1.5', '(a) 0,5 y (b) 1,5'],
    ['float x = 1.5;\nEl área es 2.5', 'float x = 1.5;\nEl área es 2,5'], ['$x = 2.5;$', '$x = 2{,}5;$'],
  ])('matemática: %s', (texto, sale) => expect(comaDecimal(texto)).toBe(sale))
})
