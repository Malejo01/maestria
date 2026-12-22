import { describe, expect, it } from 'vitest'
import { cortasQueCorrigeLaIa } from './cortas-en-moodle'
import { EXPORTAR_MOODLE } from './textos'

describe('cortasQueCorrigeLaIa · EQB4.2', () => {
  it('cuenta solo las respuestas cortas', () => {
    expect(cortasQueCorrigeLaIa({ questions: [{ type: 'short_answer' }, { type: 'multiple_choice' }, { type: 'short_answer' }] })).toBe(2)
  })
  it('sin preguntas cargadas, 0', () => {
    expect(cortasQueCorrigeLaIa({})).toBe(0)
    expect(cortasQueCorrigeLaIa(null)).toBe(0)
  })
  it('el aviso dice cuántas', () => {
    expect(EXPORTAR_MOODLE.cortas(3)).toBe('En Moodle estas 3 preguntas se corrigen por coincidencia exacta.')
    expect(EXPORTAR_MOODLE.cortas(1)).toBe('En Moodle esta pregunta se corrige por coincidencia exacta.')
  })
})
