import { describe, expect, it } from 'vitest'
import { notasPorTareaDeAlumno } from './notas-por-tarea'

describe('notasPorTareaDeAlumno · EQB4.2', () => {
  it('junta por alumno la mejor nota de cada tarea, aunque llegue como texto', () => {
    const r = notasPorTareaDeAlumno([
      { user_id: 'ana', assignment_id: 10, mejor: '8.5' },
      { user_id: 'ana', assignment_id: 11, mejor: 6 },
      { user_id: 'beto', assignment_id: 10, mejor: 10 },
    ])
    expect(r.get('ana')).toEqual({ '10': 8.5, '11': 6 })
    expect(r.get('beto')).toEqual({ '10': 10 })
  })
  it('EQB36.1b · la hecha sin nada calificado queda con null', () => {
    expect(notasPorTareaDeAlumno([{ user_id: 'ana', assignment_id: 10, mejor: null }]).get('ana')).toEqual({ '10': null })
  })
  it('omite lo que no es número', () => {
    const r = notasPorTareaDeAlumno([
      { user_id: 'ana', assignment_id: 11, mejor: 'x' },
    ])
    expect(r.size).toBe(0)
  })
})
