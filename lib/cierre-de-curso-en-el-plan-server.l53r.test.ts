import { describe, expect, it } from 'vitest'
import { CURSOS_INSTITUTO } from '@/lib/textos'

describe('L53: la unión de materias es texto de interfaz', () => {
  it('sale de lib/textos', () => {
    expect(CURSOS_INSTITUTO.docente.cerrar.materias(['Física eqa', 'Química eqa'])).toBe('Física eqa y Química eqa')
    expect(CURSOS_INSTITUTO.docente.cerrar.materias(['Física eqa'])).toBe('Física eqa')
  })
})
