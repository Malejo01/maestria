// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MandarAUnAlumno } from './mandar-a-un-alumno'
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
