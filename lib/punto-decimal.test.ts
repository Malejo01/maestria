import { describe, expect, it } from 'vitest'
import { esMateriaDeProgramacion } from './punto-decimal'
import { textoLegible, textosLegibles } from './formula-legible'

describe('EQE5.5 · qué materias escriben el punto como punto', () => {
  it.each(['Programación', 'Programación II', 'Programación en Python', 'Python', 'JavaScript', 'Algoritmos y estructuras de datos', 'Desarrollo web', 'Bases de datos', 'Informática', 'C++', 'Java inicial'])(
    'por el nombre: %s',
    (materia) => expect(esMateriaDeProgramacion(materia)).toBe(true),
  )

  it.each([
    'Matemática',
    'Matemática para programación',
    'Matemática aplicada a la informática',
    'Programación lineal',
    'Programación matemática',
    'Didáctica de la programación',
    'Análisis matemático y algoritmos',
    'Inglés para informática',
    'Tecnología',
    'Física',
    'Laboratorio',
    '',
  ])('ante la duda, coma: %s', (materia) => expect(esMateriaDeProgramacion(materia)).toBe(false))

  it('el área guardada en el programa manda sobre el nombre', () => {
    expect(esMateriaDeProgramacion('Laboratorio II', 'informatica')).toBe(true)
    expect(esMateriaDeProgramacion('Programación', 'matematica')).toBe(false)
    expect(esMateriaDeProgramacion('Programación', 'otra')).toBe(true)
    expect(esMateriaDeProgramacion('Tecnología', 'informatica')).toBe(false)
    expect(esMateriaDeProgramacion('Programación lineal', 'informatica')).toBe(false)
  })
})

describe('EQE5.5 · el texto que se lee respeta la notación', () => {
  const tal = (t: string) => t
  it('textoLegible con punto', () => {
    expect(textoLegible('Python 3.12 y $x = 2.5$', tal)).toContain('3.12')
    expect(textoLegible('Python 3.12 y $x = 2.5$', tal)).toContain('2.5')
    expect(textoLegible('vale 2.5')).toBe('vale 2,5')
  })
  it('textosLegibles no le pasa el índice como conversor', () => {
    expect(textosLegibles(['2.5', '3.5'])).toEqual(['2,5', '3,5'])
    expect(textosLegibles(['2.5', '3.5'], tal)).toEqual(['2.5', '3.5'])
  })
})
