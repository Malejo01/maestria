import { describe, expect, it } from 'vitest'
import { conCantidad, etiquetarNombres } from './nombres-cortos'

const e = (lista: { nombre: string; clave?: string; grupo?: string }[], juntar = true, siempreGrupo = false) => etiquetarNombres(lista, { juntar, siempreGrupo }).map((x) => x.etiqueta)

describe('nombres que no se repiten (AY5)', () => {
  it('la misma persona (misma clave) en dos grupos se cuenta una vez', () => {
    expect(e([{ nombre: 'Ernesto Gómez', clave: 'a' }, { nombre: 'Ernesto Gómez', clave: 'a' }, { nombre: 'Zulema Paz', clave: 'z' }])).toEqual(['Ernesto', 'Zulema'])
  })
  it('dos personas con el mismo nombre de pila se distinguen por la inicial del apellido', () => {
    expect(e([{ nombre: 'Ernesto Gómez', clave: 'a' }, { nombre: 'Ernesto Luna', clave: 'b' }, { nombre: 'Ana', clave: 'c' }])).toEqual(['Ernesto G.', 'Ernesto L.', 'Ana'])
  })
  it('si la inicial también coincide, el grupo; si no hay nada que los distinga, se cuentan', () => {
    expect(e([{ nombre: 'Ernesto Gómez', clave: 'a', grupo: 'Lengua' }, { nombre: 'Ernesto García', clave: 'b', grupo: 'Historia' }])).toEqual(['Ernesto G. (Lengua)', 'Ernesto G. (Historia)'])
    expect(e([{ nombre: 'Ernesto', clave: 'a' }, { nombre: 'Ernesto', clave: 'b' }])).toEqual(['Ernesto (2)'])
  })
  it('sin juntar (listas con detalle por persona) conserva a cada una', () => {
    expect(e([{ nombre: 'Ernesto', clave: 'a' }, { nombre: 'Ernesto', clave: 'b' }], false)).toEqual(['Ernesto', 'Ernesto'])
  })
  it('con el grupo siempre visible y repetidos: «Ernesto (Lengua, 2)»', () => {
    expect(e([{ nombre: 'Ernesto', grupo: 'Lengua' }, { nombre: 'Ernesto', grupo: 'Lengua' }, { nombre: 'Lucía', grupo: '3.º B' }], true, true)).toEqual(['Ernesto (Lengua, 2)', 'Lucía (3.º B)'])
    expect(e([{ nombre: 'Ernesto', clave: 'a', grupo: 'Lengua' }, { nombre: 'Ernesto', clave: 'b', grupo: 'Lengua' }], true, true)).toEqual(['Ernesto (Lengua, 2)'])
  })
  it('conCantidad', () => {
    expect(conCantidad('Ana', 1)).toBe('Ana')
    expect(conCantidad('Ana', 3)).toBe('Ana (3)')
  })

  it('sin clave nunca se asume que son la misma persona (dos «Ernesto Gómez» del mismo grupo se cuentan)', () => {
    expect(e([{ nombre: 'Ernesto Gómez', grupo: 'Lengua' }, { nombre: 'Ernesto Gómez', grupo: 'Lengua' }])).toEqual(['Ernesto G. (Lengua, 2)'])
  })
  it('«invitacion-N» y «alumno-<id>» son claves distintas: no pueden ser la misma persona en una lista (la invitación usada deja de listarse)', () => {
    expect(e([{ nombre: 'Ana Paz', clave: 'invitacion-3' }, { nombre: 'Ana Paz', clave: 'alumno-u1' }])).toEqual(['Ana P. (2)'])
  })
  it('el apellido es la última palabra: «María José Pérez» → «María P.»', () => {
    expect(e([{ nombre: 'María José Pérez', clave: 'a' }, { nombre: 'María Luna', clave: 'b' }])).toEqual(['María P.', 'María L.'])
  })
  it('sin apellido no hay inicial; «Ángel» y «Angel» (tildes y mayúsculas) son el mismo nombre de pila', () => {
    expect(e([{ nombre: 'Ángel', clave: 'a' }, { nombre: 'ANGEL', clave: 'b' }])).toEqual(['Ángel (2)'])
    expect(e([{ nombre: 'Ángel Díaz', clave: 'a' }, { nombre: 'Angel Diaz', clave: 'b' }, { nombre: 'Ana', clave: 'c' }])).toEqual(['Ángel D. (2)', 'Ana'])
  })
  it('«Lengua» y «Lengua 2» no se confunden al mostrar el grupo', () => {
    expect(e([{ nombre: 'Ernesto Gómez', clave: 'a', grupo: 'Lengua' }, { nombre: 'Ernesto García', clave: 'b', grupo: 'Lengua 2' }], false, true)).toEqual(['Ernesto G. (Lengua)', 'Ernesto G. (Lengua 2)'])
  })
  it('sin juntar no se quita a nadie, ni con la misma clave', () => {
    expect(e([{ nombre: 'Ana', clave: 'a' }, { nombre: 'Ana', clave: 'a' }], false)).toEqual(['Ana', 'Ana'])
  })
})
