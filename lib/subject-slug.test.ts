import { describe, expect, it } from 'vitest'
import { sanitizeSubjectSegment, slugifySubject } from './subject-slug'

describe('subject-slug', () => {
  it('sanitizeSubjectSegment: sin tildes, sin símbolos y con los espacios juntos', () => {
    expect(sanitizeSubjectSegment('  Matemática   Ñandú!  ')).toBe('Matematica Nandu')
    expect(sanitizeSubjectSegment('a_b-c')).toBe('a_b-c')
  })

  it('slugifySubject: minúscula y guiones', () => {
    expect(slugifySubject('Análisis Matemático II')).toBe('analisis-matematico-ii')
    expect(slugifySubject('  Física  -  1 ')).toBe('fisica-1')
  })

  it('sin nada utilizable es "sin-categoria"', () => {
    expect(slugifySubject('')).toBe('sin-categoria')
    expect(slugifySubject('¡¿?!')).toBe('sin-categoria')
  })

  it('no deja guiones en los bordes ni repetidos', () => {
    expect(slugifySubject('-a--b-')).toBe('a-b')
  })
})
