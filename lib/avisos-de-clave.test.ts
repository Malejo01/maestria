import { describe, expect, it } from 'vitest'
import { avisosDeClave } from './avisos-de-clave'
import { REGLAS_DE_CLAVE } from './validar-claves'
import { AVISOS_DE_CLAVE } from './textos'

const mc = (opciones: string[], correcta = 0, extra: Record<string, unknown> = {}) => ({
  id: 'q',
  type: 'multiple_choice',
  question: '¿Cuál?',
  options: opciones,
  correctAnswer: correcta,
  explanation: 'Porque sí.',
  ...extra,
})

describe('avisosDeClave', () => {
  it('cada regla de REGLAS_DE_CLAVE tiene su texto', () => {
    for (const r of REGLAS_DE_CLAVE) {
      expect(AVISOS_DE_CLAVE.reglas[r], r).toBeTruthy()
    }
    expect(Object.keys(AVISOS_DE_CLAVE.reglas).sort()).toEqual([...REGLAS_DE_CLAVE].sort())
  })

  it('una pregunta sin hallazgos da []', () => {
    expect(avisosDeClave(mc(['uno', 'dos', 'tres', 'cuatro']))).toEqual([])
  })

  it('basura o vacío no tira', () => {
    expect(avisosDeClave(null)).toEqual([])
    expect(avisosDeClave({})).toBeDefined()
  })

  it('la clave de 48 con distractores de 12 da el aviso de longitud', () => {
    const larga = 'a'.repeat(48)
    const r = avisosDeClave(mc([larga, 'b'.repeat(12), 'c'.repeat(12), 'd'.repeat(12)]))
    expect(r.map((a) => a.regla)).toEqual(['sesgo_de_longitud'])
    expect(r[0].texto).toBe(AVISOS_DE_CLAVE.reglas.sesgo_de_longitud)
  })

  it('47 contra 40 no avisa', () => {
    expect(avisosDeClave(mc(['a'.repeat(47), 'b'.repeat(40), 'c'.repeat(40), 'd'.repeat(40)]))).toEqual([])
  })

  it('sin duplicados y en el orden de las reglas', () => {
    const p = mc(['Rojo', 'Rojo', 'Azul', 'Verde'], 5)
    const reglas = avisosDeClave(p).map((a) => a.regla)
    expect(new Set(reglas).size).toBe(reglas.length)
    const orden = reglas.map((r) => REGLAS_DE_CLAVE.indexOf(r))
    expect(orden).toEqual([...orden].sort((a, b) => a - b))
    expect(reglas).toContain('clave_fuera_de_opciones')
    expect(reglas).toContain('opciones_duplicadas')
  })

  it('funciona con una pregunta anterior a la migración 013 (sin type)', () => {
    const vieja = { question: '¿?', options: ['a'.repeat(48), 'b'.repeat(12), 'c'.repeat(12)], correctAnswer: 0 }
    expect(avisosDeClave(vieja).map((a) => a.regla)).toEqual(['sesgo_de_longitud'])
  })

  it('funciona con otros tipos de la unión', () => {
    expect(avisosDeClave({ id: 'v', type: 'true_false', question: 'x', correctAnswer: 'si' }).map((a) => a.regla)).toEqual([
      'verdadero_falso_clave_no_booleana',
    ])
    expect(avisosDeClave({ id: 'n', type: 'numeric', question: 'x', correctAnswer: 'abc' }).map((a) => a.regla)).toEqual(['numerica_sin_numero'])
    expect(avisosDeClave({ id: 's', type: 'short_answer', question: 'x', correctAnswer: 'algo' })).toEqual([])
  })
})

describe('avisosDeClave · reglas de L13.3', () => {
  it('la corta con dos números y la numérica contradicha dan su texto', () => {
    expect(avisosDeClave({ type: 'short_answer', question: 'x', acceptedAnswers: ['12', '13'] }).map((a) => a.texto)).toEqual([
      AVISOS_DE_CLAVE.reglas.corta_aceptadas_distintas,
    ])
    expect(
      avisosDeClave({ type: 'numeric', question: 'x', correctAnswer: 7, explanation: '…por lo que la respuesta correcta es 8.' }).map((a) => a.texto),
    ).toEqual([AVISOS_DE_CLAVE.reglas.explicacion_da_otro_numero])
  })
})
