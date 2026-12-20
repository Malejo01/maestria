import { describe, expect, it } from 'vitest'
import { filtrarCursos, MIN_CURSOS_PARA_BUSCAR } from './buscar-en-la-coordinacion'

const cursos = [
  { curso: '2.º B', materia: 'Álgebra I', docente: 'Ana García' },
  { curso: '1.º A', materia: 'Física', docente: 'Luis Pérez' },
  { curso: '2.º B', materia: 'Historia', docente: 'Ana García' },
]

describe('filtrarCursos', () => {
  it('el umbral es 8', () => expect(MIN_CURSOS_PARA_BUSCAR).toBe(8))
  it('«algebra» encuentra «Álgebra I» por materia', () => {
    expect(filtrarCursos(cursos, 'algebra')).toEqual([cursos[0]])
  })
  it('«Garcia» encuentra a «Ana García» por docente', () => {
    expect(filtrarCursos(cursos, 'Garcia')).toEqual([cursos[0], cursos[2]])
  })
  it('«2.º B álgebra» exige las dos palabras', () => {
    expect(filtrarCursos(cursos, '2.º B álgebra')).toEqual([cursos[0]])
    expect(filtrarCursos(cursos, '1.º álgebra')).toEqual([])
  })
  it('conserva el orden de la entrada', () => {
    expect(filtrarCursos(cursos, 'ana').map((c) => c.materia)).toEqual(['Álgebra I', 'Historia'])
  })
  it('texto vacío o solo espacios devuelve la lista entera', () => {
    expect(filtrarCursos(cursos, '')).toEqual(cursos)
    expect(filtrarCursos(cursos, '   ')).toEqual(cursos)
  })
  it('no muta la entrada', () => {
    const copia = JSON.parse(JSON.stringify(cursos))
    filtrarCursos(cursos, 'fisica')
    expect(cursos).toEqual(copia)
  })
})
