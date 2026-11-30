import { describe, expect, it } from 'vitest'
import { filtrarGrupos } from './filtrar-grupos'

const g = (name: string, teacher_program_id: number) => ({ name, teacher_program_id })
const grupos = [g('4.º A', 1), g('5.º Matemática B', 2), g('Álgebra tarde', 2)]
const materiaDe = (x: { teacher_program_id: number }) => (x.teacher_program_id === 1 ? 'Física' : 'Matemática')

describe('filtrarGrupos', () => {
  it('sin texto ni materia devuelve todos', () => {
    expect(filtrarGrupos(grupos, { texto: '  ', programaId: null }, materiaDe)).toHaveLength(3)
  })
  it('busca por nombre sin importar tildes ni mayúsculas', () => {
    expect(filtrarGrupos(grupos, { texto: 'algebra', programaId: null }, materiaDe).map((x) => x.name)).toEqual(['Álgebra tarde'])
  })
  it('busca también por la materia', () => {
    expect(filtrarGrupos(grupos, { texto: 'fisica', programaId: null }, materiaDe)).toHaveLength(1)
  })
  it('filtra por materia', () => {
    expect(filtrarGrupos(grupos, { texto: '', programaId: 2 }, materiaDe)).toHaveLength(2)
  })
  it('combina texto y materia', () => {
    expect(filtrarGrupos(grupos, { texto: 'tarde', programaId: 1 }, materiaDe)).toHaveLength(0)
  })
})
