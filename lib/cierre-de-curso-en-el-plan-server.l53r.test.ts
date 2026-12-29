import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CURSOS_INSTITUTO } from '@/lib/textos'

describe('L53: la unión de materias es texto de interfaz', () => {
  it('sale de lib/textos', () => {
    expect(CURSOS_INSTITUTO.docente.cerrar.materias(['Física eqa', 'Química eqa'])).toBe('Física eqa y Química eqa')
    expect(CURSOS_INSTITUTO.docente.cerrar.materias(['Física eqa'])).toBe('Física eqa')
  })
  it('y no parte en dos el comentario de lo que cambia en el plan', () => {
    const fuente = readFileSync('lib/textos.ts', 'utf8').replace(/\r\n/g, '\n')
    expect(fuente).toMatch(/\/\*\* Borrador \(L48\), J5: lo que cambia en el plan al cerrar\. \*\/\n\s*\/\*\* Borrador L51 · C614\. \*\/\n\s*pasanAlPlan:/)
  })
})
