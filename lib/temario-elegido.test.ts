import { describe, expect, it } from 'vitest'
import { alternarTema, alternarUnidad, cuenta, elegido, seleccionInicial, type UnidadLeida } from './temario-elegido'

const U: UnidadLeida[] = [
  { name: 'Unidad 1', topics: [{ name: 'A' }, { name: 'B' }] },
  { name: 'Unidad 2', topics: [{ name: 'C' }] },
]

describe('CG2 · temario elegido', () => {
  it('al inicio está todo marcado y se devuelve igual, con nombres y orden', () => {
    const s = seleccionInicial(U)
    expect(elegido(U, s)).toEqual(U)
    expect(cuenta(U, s)).toEqual({ unidades: 2, temas: 3 })
  })
  it('desmarcar un tema lo saca y conserva el orden del resto', () => {
    const s = alternarTema(seleccionInicial(U), 0, 0)
    expect(elegido(U, s)).toEqual([{ name: 'Unidad 1', topics: [{ name: 'B' }] }, U[1]])
  })
  it('desmarcar todos los temas de una unidad saca la unidad', () => {
    let s = alternarTema(seleccionInicial(U), 0, 0)
    s = alternarTema(s, 0, 1)
    expect(elegido(U, s)).toEqual([U[1]])
    expect(cuenta(U, s)).toEqual({ unidades: 1, temas: 1 })
  })
  it('desmarcar la unidad saca sus temas; volver a marcarla los devuelve todos', () => {
    let s = alternarUnidad(seleccionInicial(U), 1)
    expect(elegido(U, s)).toEqual([U[0]])
    s = alternarUnidad(s, 1)
    expect(elegido(U, s)).toEqual(U)
  })
  it('marcar un tema de una unidad desmarcada la vuelve a poner', () => {
    let s = alternarUnidad(seleccionInicial(U), 0)
    s = alternarTema(s, 0, 1)
    expect(elegido(U, s)).toEqual([{ name: 'Unidad 1', topics: [{ name: 'B' }] }, U[1]])
  })
  it('sin ningún tema marcado, cuenta 0 temas (Crear se apaga)', () => {
    let s = alternarUnidad(seleccionInicial(U), 0)
    s = alternarUnidad(s, 1)
    expect(cuenta(U, s)).toEqual({ unidades: 0, temas: 0 })
    expect(elegido(U, s)).toEqual([])
  })
  it('no muta la selección anterior', () => {
    const s = seleccionInicial(U)
    alternarTema(s, 0, 0)
    expect(s.temas[0][0]).toBe(true)
  })
})
