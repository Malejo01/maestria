import { describe, expect, it } from 'vitest'
import { esTipoDiagnostico, intentoParaElAlumno } from './diagnostico-intento'

const FILA = { id: 7, subject: 'Matemática', mode: 'practico', total_questions: 5, correct_answers: 4, incorrect_answers: 1, score: '8.00', passed: true, completed_at: '2026-11-01' }

describe('intentoParaElAlumno', () => {
  it('de un diagnóstico saca la nota, el aprobado y las correctas, y lo marca', () => {
    const salida = intentoParaElAlumno({ ...FILA, es_diagnostico: true }) as Record<string, unknown>
    expect(salida).toEqual({ id: 7, subject: 'Matemática', mode: 'practico', total_questions: 5, completed_at: '2026-11-01', diagnostico: true })
    for (const campo of ['score', 'passed', 'correct_answers', 'incorrect_answers', 'es_diagnostico']) expect(campo in salida).toBe(false)
  })

  it('de una tarea o una práctica queda igual, sin la marca interna', () => {
    expect(intentoParaElAlumno({ ...FILA, es_diagnostico: false })).toEqual(FILA)
    expect(intentoParaElAlumno({ ...FILA })).toEqual(FILA)
  })
})

describe('BJ7 · intentoParaElAlumno de una materia de «Me preparo solo»', () => {
  it('saca la nota y el aprobado, deja la cuenta de aciertos y lo marca', () => {
    const salida = intentoParaElAlumno({ ...FILA, es_diagnostico: false, es_autodidacta: true }) as Record<string, unknown>
    expect(salida).toEqual({ id: 7, subject: 'Matemática', mode: 'practico', total_questions: 5, correct_answers: 4, incorrect_answers: 1, completed_at: '2026-11-01', autodidacta: true })
    for (const campo of ['score', 'passed', 'es_autodidacta']) expect(campo in salida).toBe(false)
  })

  it('una tarea o una práctica común conservan su nota', () => {
    expect(intentoParaElAlumno({ ...FILA, es_diagnostico: false, es_autodidacta: false })).toEqual(FILA)
  })
})

describe('esTipoDiagnostico', () => {
  it('sólo el tipo diagnostico', () => {
    expect(esTipoDiagnostico('diagnostico')).toBe(true)
    expect(esTipoDiagnostico('tarea')).toBe(false)
    expect(esTipoDiagnostico(null)).toBe(false)
  })
})
