import { describe, expect, it } from 'vitest'
import { DEFAULT_QUESTION_TYPES, QUESTION_TYPE_OPTIONS } from './question-types'

describe('question-types', () => {
  it('lista los 12 tipos, sin repetir, cada uno con rótulo, descripción e ícono', () => {
    const valores = QUESTION_TYPE_OPTIONS.map((o) => o.value)
    expect(valores).toHaveLength(12)
    expect(new Set(valores).size).toBe(12)
    for (const o of QUESTION_TYPE_OPTIONS) {
      expect(o.label.length).toBeGreaterThan(0)
      expect(o.description.length).toBeGreaterThan(0)
      expect(o.Icon).toBeTruthy()
    }
  })

  it('por defecto es solo opción múltiple, y está en la lista', () => {
    expect(DEFAULT_QUESTION_TYPES).toEqual(['multiple_choice'])
    expect(QUESTION_TYPE_OPTIONS.some((o) => o.value === 'multiple_choice')).toBe(true)
  })
})
