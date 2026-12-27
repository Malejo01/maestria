import { describe, expect, it } from 'vitest'
import { cursosMandados, hrefDeQuienHizo, tareaDeLaUrl, vacioDeQuienHizo } from './quien-hizo'

const m = (classroomId: number) => ({ classroomId, grupo: 'g', hasta: null, desde: null, alumnos: null })

describe('EQB1.2 · hrefDeQuienHizo', () => {
  it('lleva a la pestaña Tareas del primer grupo, con la tarea', () => {
    expect(hrefDeQuienHizo([m(7), m(9)], 31)).toBe('/teacher/grupos/7?pesta%C3%B1a=tareas&tareaDe=31')
  })
  it('sin mandadas o sin el dato: no hay link', () => {
    expect(hrefDeQuienHizo([], 31)).toBeNull()
    expect(hrefDeQuienHizo(undefined, 31)).toBeNull()
  })
})

describe('EQB1.2 · tareaDeLaUrl', () => {
  const tareas = [
    { id: 5, teacherQuizId: 31 },
    { id: 6, teacherQuizId: 32 },
  ]
  it('?tarea= es la asignación; ?tareaDe= es la tarea guardada', () => {
    expect(tareaDeLaUrl(tareas, new URLSearchParams('tarea=6'))?.id).toBe(6)
    expect(tareaDeLaUrl(tareas, new URLSearchParams('tareaDe=31'))?.id).toBe(5)
  })
  it('con dos envíos de la misma tarea, la de mayor id', () => {
    const dos = [{ id: 5, teacherQuizId: 31 }, { id: 8, teacherQuizId: 31 }, { id: 6, teacherQuizId: 31 }]
    expect(tareaDeLaUrl(dos, new URLSearchParams('tareaDe=31'))?.id).toBe(8)
  })
  it('lo que no está, o sin parámetros: null', () => {
    expect(tareaDeLaUrl(tareas, new URLSearchParams('tareaDe=99'))).toBeNull()
    expect(tareaDeLaUrl(tareas, new URLSearchParams())).toBeNull()
    expect(tareaDeLaUrl(tareas, null)).toBeNull()
  })
})

describe('EQB1.2 · vacioDeQuienHizo', () => {
  it('con invitados que no entraron no dice que no hay alumnos', () => {
    expect(vacioDeQuienHizo({ alumnos: 0, invitados: 2 })).toBe('sinEntrar')
  })
  it('sin ninguno, sin alumnos ni invitados', () => {
    expect(vacioDeQuienHizo({ alumnos: 0, invitados: 0 })).toBe('ninguno')
  })
  it('con alumnos no hay vacío', () => {
    expect(vacioDeQuienHizo({ alumnos: 1, invitados: 3 })).toBeNull()
  })
})

describe('EQD7.2 · cursosMandados', () => {
  const m = (classroomId: number, grupo: string) => ({ classroomId, grupo, hasta: null, desde: null, alumnos: null })
  it('uno por curso (el envío más nuevo), cada uno con su enlace', () => {
    expect(cursosMandados([m(2, '2° B'), m(1, '2° A'), m(2, '2° B')], 7).map((c) => [c.grupo, c.href])).toEqual([
      ['2° B', '/teacher/grupos/2?pesta%C3%B1a=tareas&tareaDe=7'],
      ['2° A', '/teacher/grupos/1?pesta%C3%B1a=tareas&tareaDe=7'],
    ])
    expect(cursosMandados(undefined, 7)).toEqual([])
  })
})
