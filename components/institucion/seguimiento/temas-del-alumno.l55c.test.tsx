// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Chips, actividadDe } from './temas-del-alumno'

/** L55 · C671 y C672: lo que se lee debajo de los chips y en la actividad. Datos ficticios. */
afterEach(cleanup)
const nota = '«Bien» aparece recién cuando hay varias respuestas correctas en un tema.'
const leer = (a: Parameters<typeof Chips>[0]['a']) => render(<Chips a={a} />).container.textContent ?? ''

describe('debajo de los chips', () => {
  it('sin ningún «bien» y con temas sin datos: la frase y cuántos', () => {
    const t = leer({ bien: 0, regular: 0, flojos: 2, sinDatos: 3 })
    expect(t).toContain(nota)
    expect(t).toContain('3 sin datos')
  })
  it('con algún «bien» no se dice la frase; sin temas sin datos no se cuenta', () => {
    const t = leer({ bien: 1, regular: 0, flojos: 0 })
    expect(t).not.toContain(nota)
    expect(t).not.toContain('sin datos')
  })
})

describe('la actividad', () => {
  it.each([
    ['diagnostico' as const, 'Solo diagnóstico'],
    ['simulacro' as const, 'Solo simulacro'],
    ['otro' as const, 'Sin prácticas todavía'],
    [undefined, 'Sin actividad'],
  ])('%s: %s', (soloHizo, texto) => {
    expect(actividadDe({ tramo: 'sin_actividad', soloHizo })).toBe(texto)
  })
})
