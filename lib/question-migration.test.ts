import { describe, expect, it } from 'vitest'
import { normalizeLegacyQuestion, normalizeLegacyQuestions } from './question-migration'

describe('question-migration', () => {
  it('una pregunta vieja sin tipo es de opción múltiple y conserva el resto', () => {
    expect(normalizeLegacyQuestion({ id: 'q', question: '¿?', options: ['a'] })).toEqual({ id: 'q', question: '¿?', options: ['a'], type: 'multiple_choice' })
  })

  it('con tipo no la toca (misma referencia)', () => {
    const q = { id: 'q', type: 'numeric' }
    expect(normalizeLegacyQuestion(q)).toBe(q)
  })

  it('un tipo vacío cuenta como sin tipo', () => {
    expect(normalizeLegacyQuestion({ id: 'q', type: '' })).toMatchObject({ type: 'multiple_choice' })
  })

  it('la lista: lo que no es arreglo da []; si lo es, normaliza cada una', () => {
    expect(normalizeLegacyQuestions(null)).toEqual([])
    expect(normalizeLegacyQuestions({ 0: 'x' })).toEqual([])
    expect(normalizeLegacyQuestions([{ id: 'a' }, { id: 'b', type: 'true_false' }]).map((q) => q.type)).toEqual(['multiple_choice', 'true_false'])
  })
})
