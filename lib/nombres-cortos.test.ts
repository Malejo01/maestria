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
    expect(e([{ nombre: 'Ernesto', grupo: 'Lengua' }, { nombre: 'Ernesto', grupo: 'Lengua' }, { nombre: 'Lucía', grupo: '3.º B' }], true, true)).toEqual(['Ernesto (Lengua)', 'Lucía (3.º B)'])
    expect(e([{ nombre: 'Ernesto', clave: 'a', grupo: 'Lengua' }, { nombre: 'Ernesto', clave: 'b', grupo: 'Lengua' }], true, true)).toEqual(['Ernesto (Lengua, 2)'])
  })
  it('conCantidad', () => {
    expect(conCantidad('Ana', 1)).toBe('Ana')
    expect(conCantidad('Ana', 3)).toBe('Ana (3)')
  })
})
