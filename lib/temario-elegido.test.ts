import { describe, expect, it } from 'vitest'
import { alternarTema, alternarUnidad, cuenta, elegido, esNombreGenericoDePrograma, estadoDeUnidad, listaAcotada, primeraQueFalta, seleccionInicial, type UnidadLeida } from './temario-elegido'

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

describe('CG7b · estado de la unidad y ayudas', () => {
  it('estado: todo, algo (indeterminada) y nada', () => {
    let s = seleccionInicial(U)
    expect(estadoDeUnidad(s, 0)).toBe('todo')
    s = alternarTema(s, 0, 0)
    expect(estadoDeUnidad(s, 0)).toBe('algo')
    s = alternarTema(s, 0, 1)
    expect(estadoDeUnidad(s, 0)).toBe('nada')
  })
  it('desde «algo» la casilla de la unidad marca todo; desde «todo» desmarca todo', () => {
    let s = alternarTema(seleccionInicial(U), 0, 0)
    s = alternarUnidad(s, 0)
    expect(estadoDeUnidad(s, 0)).toBe('todo')
    s = alternarUnidad(s, 0)
    expect(estadoDeUnidad(s, 0)).toBe('nada')
  })
  it('una unidad sin temas manda por sí misma', () => {
    const v: UnidadLeida[] = [{ name: 'Vacía', topics: [] }]
    expect(estadoDeUnidad(seleccionInicial(v), 0)).toBe('todo')
  })
  it('lista acotada solo con más de 30 temas', () => {
    const topics = (n: number) => Array.from({ length: n }, (_, k) => ({ name: `T${k}` }))
    expect(listaAcotada([{ name: 'U', topics: topics(30) }])).toBe(false)
    expect(listaAcotada([{ name: 'U', topics: topics(20) }, { name: 'V', topics: topics(11) }])).toBe(true)
  })
  it('nombre genérico: empieza con «programa» sin tildes ni mayúsculas', () => {
    expect(esNombreGenericoDePrograma('programa.pdf')).toBe(true)
    expect(esNombreGenericoDePrograma('Programa de Antropología.docx')).toBe(true)
    expect(esNombreGenericoDePrograma('PROGRAMA_2026.pdf')).toBe(true)
    expect(esNombreGenericoDePrograma('Prográma final.pdf')).toBe(true)
    expect(esNombreGenericoDePrograma('Antropología programa.pdf')).toBe(false)
    expect(esNombreGenericoDePrograma('Fisica_II.pdf')).toBe(false)
  })
  it('primera que falta: programa, temas, fecha', () => {
    expect(primeraQueFalta({ leido: false, sinTemas: false, conFecha: false })).toBe('programa')
    expect(primeraQueFalta({ leido: true, sinTemas: true, conFecha: false })).toBe('temas')
    expect(primeraQueFalta({ leido: true, sinTemas: false, conFecha: false })).toBe('fecha')
    expect(primeraQueFalta({ leido: true, sinTemas: false, conFecha: true })).toBeNull()
  })
})
