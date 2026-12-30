import { describe, expect, it } from 'vitest'
import { esPruebaDeLaDocente, revanchaPermitida } from './revancha'

describe('revanchaPermitida (decisión 1 de la tanda P)', () => {
  it('en la práctica libre (también la de un grupo, sin tarea), sí', () => {
    expect(revanchaPermitida({})).toBe(true)
    expect(revanchaPermitida(null)).toBe(true)
  })
  it('en una tarea o un diagnóstico (con nota), no', () => {
    expect(revanchaPermitida({ assignmentId: 12 })).toBe(false)
  })
  it('en una práctica extra de una tarea, no: ahí va "Practicar otra vez"', () => {
    expect(revanchaPermitida({ practicaExtraId: 3 })).toBe(false)
    expect(revanchaPermitida({ practicaDeTarea: 12 })).toBe(false)
  })
  it('BW4 · en el diagnóstico de «Me preparo solo» y del portal, no; en la práctica del modo autodidacta, sí', () => {
    expect(revanchaPermitida({ autodidacta: { tipo: 'diagnostico' } })).toBe(false)
    expect(revanchaPermitida({ autodidacta: { tipo: 'practica' } })).toBe(true)
  })
  it('en la vista previa del docente y en un simulacro que cuenta, no', () => {
    expect(revanchaPermitida({ previewOnly: true })).toBe(false)
    expect(revanchaPermitida({ simulacroQueCuenta: true })).toBe(false)
  })
})

describe('EQF5 · «Probarlo yo»', () => {
  it('es prueba solo si la hace una docente con un cuestionario guardado que no es una tarea mandada', () => {
    expect(esPruebaDeLaDocente({ teacherQuizId: 4 }, 'DOCENTE')).toBe(true)
    expect(esPruebaDeLaDocente({ teacherQuizId: 4 }, 'ALUMNO')).toBe(false)
    expect(esPruebaDeLaDocente({ teacherQuizId: 4 }, undefined)).toBe(false)
    expect(esPruebaDeLaDocente({ teacherQuizId: 4, assignmentId: 9 }, 'DOCENTE')).toBe(false)
    expect(esPruebaDeLaDocente({}, 'DOCENTE')).toBe(false)
    expect(esPruebaDeLaDocente(null, 'DOCENTE')).toBe(false)
    // Con la sesión vencida a mitad de la prueba sigue siendo una prueba.
    expect(esPruebaDeLaDocente({ teacherQuizId: 4, pruebaDocente: true }, undefined)).toBe(true)
  })
})
