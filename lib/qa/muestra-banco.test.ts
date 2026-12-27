import { describe, expect, it } from 'vitest'
import {
  agregarPorTipo,
  cabeEnElTope,
  itemParaElJuez,
  muestraEstratificada,
  parsearVeredicto,
  peorCasoUsd,
  repartirPorTipo,
  tasaPonderada,
  TIPOS_DE_LA_MUESTRA,
  wilson,
} from './muestra-banco'

const banco = (porTipo: Record<string, number>) => {
  let id = 0
  return Object.entries(porTipo).flatMap(([tipo, n]) => Array.from({ length: n }, () => ({ id: ++id, tipo, programaId: 1 })))
}

describe('repartirPorTipo', () => {
  it('reparte el total en partes iguales', () => {
    expect(repartirPorTipo({ multiple_choice: 500, true_false: 500, short_answer: 500, numeric: 500 }, { total: 80 })).toEqual({ multiple_choice: 20, true_false: 20, short_answer: 20, numeric: 20 })
  })
  it('lo que a un tipo le falta se reparte entre los otros', () => {
    expect(repartirPorTipo({ multiple_choice: 100, true_false: 100, short_answer: 2, numeric: 0 }, { total: 20 })).toEqual({ multiple_choice: 9, true_false: 9, short_answer: 2, numeric: 0 })
  })
  it('nunca pide más de lo que hay', () => {
    expect(repartirPorTipo({ multiple_choice: 3 }, { total: 80 })).toEqual({ multiple_choice: 3, true_false: 0, short_answer: 0, numeric: 0 })
  })
  it('por tipo', () => {
    expect(repartirPorTipo({ multiple_choice: 30, numeric: 5 }, { porTipo: 10 })).toEqual({ multiple_choice: 10, true_false: 0, short_answer: 0, numeric: 5 })
  })
})

describe('muestraEstratificada', () => {
  const filas = banco({ multiple_choice: 50, true_false: 30, short_answer: 20, numeric: 10, matching: 5 })

  it('la misma semilla da la misma muestra, venga en el orden que venga', () => {
    const a = muestraEstratificada(filas, { total: 20 }, 'x')
    const b = muestraEstratificada([...filas].reverse(), { total: 20 }, 'x')
    expect(a.map((f) => f.id)).toEqual(b.map((f) => f.id))
  })
  it('otra semilla da otra muestra', () => {
    expect(muestraEstratificada(filas, { total: 20 }, 'x').map((f) => f.id)).not.toEqual(muestraEstratificada(filas, { total: 20 }, 'y').map((f) => f.id))
  })
  it('sin repetidas, solo los cuatro tipos, y las primeras cuatro son una de cada tipo (si el tope corta, queda pareja)', () => {
    const m = muestraEstratificada(filas, { total: 20 }, 'x')
    expect(new Set(m.map((f) => f.id)).size).toBe(20)
    expect(m.slice(0, 4).map((f) => f.tipo).sort()).toEqual([...TIPOS_DE_LA_MUESTRA].sort())
    expect(m.some((f) => f.tipo === 'matching')).toBe(false)
  })
})

describe('presupuesto', () => {
  it('cabe solo si lo gastado más el peor caso de la próxima no pasa el tope', () => {
    expect(cabeEnElTope(1.9, 0.1, 2)).toBe(true)
    expect(cabeEnElTope(1.95, 0.1, 2)).toBe(false)
    expect(cabeEnElTope(0, 3, 2)).toBe(false)
  })
  it('el peor caso cuenta un token por byte de entrada, el extra y el máximo de salida', () => {
    const precio = (_m: string, e: number, s: number) => e * 1 + s * 10
    expect(peorCasoUsd({ modelo: 'm', texto: 'á', maxSalida: 3, extraEntrada: 5 }, precio)).toBe(2 + 5 + 30)
  })
})

describe('wilson', () => {
  it('da el intervalo en porcentaje', () => {
    expect(wilson(0, 30).map((x) => x.toFixed(1))).toEqual(['0.0', '11.4'])
    expect(wilson(10, 30).map((x) => x.toFixed(1))).toEqual(['19.2', '51.2'])
    expect(wilson(0, 0)).toEqual([0, 100])
  })
})

describe('parsearVeredicto', () => {
  const bien = { respuesta_propia: 'B', clave_correcta: true, mas_de_una_correcta: false, falta_informacion: false, ambigua: false, motivo: '' }
  it('separa error de clave y de consigna', () => {
    expect(parsearVeredicto(bien)).toMatchObject({ errorDeClave: false, errorDeConsigna: false })
    expect(parsearVeredicto({ ...bien, clave_correcta: false, motivo: 'da 4\n  y no 5' })).toMatchObject({ errorDeClave: true, errorDeConsigna: false, motivo: 'da 4 y no 5' })
    for (const campo of ['mas_de_una_correcta', 'falta_informacion', 'ambigua']) {
      expect(parsearVeredicto({ ...bien, [campo]: true })).toMatchObject({ errorDeClave: false, errorDeConsigna: true })
    }
  })
  it('lo que no tiene la forma es null', () => {
    expect(parsearVeredicto(null)).toBeNull()
    expect(parsearVeredicto({ clave_correcta: 'si' })).toBeNull()
  })
})

describe('itemParaElJuez', () => {
  it('opción múltiple con letras y la clave; sin la explicación', () => {
    const item = itemParaElJuez('multiple_choice', { question: '¿2+2?', options: ['3', '4'], correctAnswer: 1, explanation: 'secreto' })
    expect(item).toMatchObject({ opciones: ['A) 3', 'B) 4'], clave: 'B) 4' })
    expect(JSON.stringify(item)).not.toContain('secreto')
  })
  it('verdadero/falso, corta y numérica', () => {
    expect(itemParaElJuez('true_false', { question: 'x', correctAnswer: false }).clave).toBe('Falso')
    expect(itemParaElJuez('short_answer', { question: 'x', acceptedAnswers: ['a', 'b'] }).respuestas_aceptadas).toEqual(['a', 'b'])
    expect(itemParaElJuez('numeric', { question: 'x', correctAnswer: 60, tolerance: 0.5, forma: 'factorizacion' })).toMatchObject({ clave: '60', tolerancia: 0.5, forma_de_responder: 'factorizacion' })
  })
})

describe('gráfico', () => {
  it('el juez recibe la curva que ve el alumno, en cualquier tipo', () => {
    const grafico = { expresiones: ['x^2 - 4'], dominio: [-4, 4], puntos: [{ x: 2, y: 0, etiqueta: 'A' }] }
    for (const tipo of TIPOS_DE_LA_MUESTRA) {
      expect(itemParaElJuez(tipo, { question: 'Mirá la curva', correctAnswer: 2, options: ['2'], acceptedAnswers: ['2'], grafico }).grafico).toEqual(grafico)
    }
    expect(itemParaElJuez('numeric', { question: 'x', correctAnswer: 1 })).not.toHaveProperty('grafico')
  })
})

describe('agregados', () => {
  const r = (tipo: string, clave: boolean, consigna: boolean) => ({ tipo, veredicto: { errorDeClave: clave, errorDeConsigna: consigna } })
  it('cuenta por tipo y en total; las no juzgadas no entran en el denominador', () => {
    const filas = agregarPorTipo([r('numeric', true, false), r('numeric', false, false), { tipo: 'numeric', veredicto: null }, r('true_false', false, true)])
    expect(filas.find((f) => f.tipo === 'numeric')).toMatchObject({ n: 2, sinJuzgar: 1, clave: 1, consigna: 0 })
    expect(filas.find((f) => f.tipo === 'total')).toMatchObject({ n: 3, sinJuzgar: 1, clave: 1, consigna: 1 })
  })
  it('pondera por la composición del banco, solo con los tipos medidos', () => {
    const filas = agregarPorTipo([r('numeric', true, false), r('true_false', false, false)])
    expect(tasaPonderada(filas, { numeric: 10, true_false: 30, short_answer: 100 }, 'clave')).toBeCloseTo(25)
    expect(tasaPonderada([], {}, 'clave')).toBeNull()
  })
})
