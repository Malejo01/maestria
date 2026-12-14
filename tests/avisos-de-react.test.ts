import { describe, expect, it } from 'vitest'
import { EXCEPCIONES, esAvisoDeReactProhibido } from './lib/avisos-de-react'

describe('LS486 · el filtro de avisos de React', () => {
  it.each([
    ['key', 'Each child in a list should have a unique "key" prop.'],
    ['anidado', 'In HTML, <div> cannot be a descendant of <p>.\nThis will cause a hydration error.'],
    ['anidado', 'In HTML, <button> cannot be a descendant of <button>.'],
    ['atributo', 'Received `true` for a non-boolean attribute `%s`.'],
    ['handler', 'Unknown event handler property `onFoo`. It will be ignored.'],
    ['controlado', 'A component is changing an uncontrolled input to be controlled.'],
    ['ref', 'Function components cannot be given refs. Attempts to access this ref will fail.'],
  ])('reconoce %s', (tipo, texto) => {
    expect(esAvisoDeReactProhibido(texto)).toBe(tipo)
  })
  it('deja pasar lo demás (act, errores propios)', () => {
    expect(esAvisoDeReactProhibido('An update to X inside a test was not wrapped in act(...)')).toBeNull()
    expect(esAvisoDeReactProhibido('Error: boom')).toBeNull()
  })
  it('la lista de excepciones solo puede achicarse: hoy está vacía', () => {
    expect(Object.keys(EXCEPCIONES)).toHaveLength(0)
  })
})
