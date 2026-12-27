// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { conMateriaDelGrupo, MandarAUnAlumno } from './mandar-a-un-alumno'
import { MANDAR_A_ALUMNOS } from '@/lib/textos'

afterEach(cleanup)

const grupos = [
  { classroomId: 1, nombre: 'A', materiaId: 1, materia: 'Matemática' },
  { classroomId: 2, nombre: 'B', materiaId: 2, materia: 'Física' },
]

describe('EQC9.1 · «Armarle una tarea nueva» de un alumno en dos materias', () => {
  it('respeta la materia que pidió la ficha, no la del primer grupo', () => {
    render(
      <MandarAUnAlumno
        destino={{ userId: 'u1' }}
        nombre="Ana"
        armarHref="/teacher?seccion=tareas&armar=1&materia=2&alumno=u1&temas=Cinem%C3%A1tica"
        inicial={{ disponible: true, permitido: true, grupos, tareas: [] }}
      />,
    )
    expect(screen.getByRole('link', { name: MANDAR_A_ALUMNOS.ficha.armarNueva }).getAttribute('href')).toContain('materia=2')
  })
})

describe('EQC9.5 · cambiar de grupo en el diálogo', () => {
  const href = '/teacher?seccion=tareas&armar=1&materia=2&alumno=u1&temas=Cinem%C3%A1tica&temas=Fuerza'

  it('a otra materia no se lleva los temas de la que pidió la ficha; el alumno sí', () => {
    const consulta = new URLSearchParams(conMateriaDelGrupo(href, 1).split('?')[1])
    expect(consulta.get('materia')).toBe('1')
    expect(consulta.get('alumno')).toBe('u1')
    expect(consulta.getAll('temas')).toEqual([])
  })

  it('en la misma materia se conservan', () => {
    expect(new URLSearchParams(conMateriaDelGrupo(href, 2).split('?')[1]).getAll('temas')).toEqual(['Cinemática', 'Fuerza'])
  })
})
