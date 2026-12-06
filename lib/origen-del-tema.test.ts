import { describe, expect, it } from 'vitest'
import { armarOrigen, fechasDelOrigen, sumarOrigenes } from './origen-del-tema'
import { armarTemas, estadoDeTema } from './alumnos-docente'

describe('armarOrigen (AO3)', () => {
  it('cuenta tareas y prácticas y ordena las fechas sin repetir', () => {
    expect(armarOrigen({ tareas: '3', practicas: 12, fechas: ['2026-11-20', '2026-11-02', '2026-11-20'] })).toEqual({
      tareas: 3,
      practicas: 12,
      fechas: ['2026-11-02', '2026-11-20'],
    })
  })
  it('sin nada que contar, null', () => {
    expect(armarOrigen({ tareas: 0, practicas: 0, fechas: [] })).toBeNull()
    expect(armarOrigen({})).toBeNull()
  })
  it('ignora fechas mal formadas y recorta timestamps', () => {
    expect(armarOrigen({ tareas: 1, practicas: 0, fechas: ['2026-11-02T10:00:00Z', 'ayer', null] })?.fechas).toEqual(['2026-11-02'])
  })
})

describe('fechasDelOrigen', () => {
  const o = (fechas: string[]) => ({ tareas: 1, practicas: 1, fechas })
  it('sin fechas', () => expect(fechasDelOrigen(o([]))).toEqual({ tipo: 'ninguna' }))
  it('hasta 3 días: la lista', () => {
    expect(fechasDelOrigen(o(['2026-11-01', '2026-11-05', '2026-11-09']))).toEqual({
      tipo: 'lista',
      fechas: ['2026-11-01', '2026-11-05', '2026-11-09'],
    })
  })
  it('más de 3: la primera y la última', () => {
    expect(fechasDelOrigen(o(['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-30']))).toEqual({
      tipo: 'rango',
      primera: '2026-11-01',
      ultima: '2026-11-30',
    })
  })
})

describe('sumarOrigenes', () => {
  it('suma conteos y une fechas', () => {
    expect(
      sumarOrigenes({ tareas: 1, practicas: 2, fechas: ['2026-11-02'] }, { tareas: 2, practicas: 0, fechas: ['2026-11-01', '2026-11-02'] }),
    ).toEqual({ tareas: 3, practicas: 2, fechas: ['2026-11-01', '2026-11-02'] })
  })
})

describe('AO3 fija la regla: el origen no cambia ningún estado', () => {
  const casos: [number, number][] = [[0, 0], [1, 4], [2, 5], [3, 5], [4, 5], [5, 7], [6, 8], [5, 8], [7, 10], [4, 10], [10, 10]]
  it('los mismos estados con y sin origen', () => {
    for (const [correctas, calificadas] of casos) {
      const sin = armarTemas([{ tema: 'T', correctas, calificadas }])[0]
      const con = armarTemas([
        { tema: 'T', correctas, calificadas, origen: { tareas: 3, practicas: 12, fechas: ['2026-11-01'] } } as never,
      ])[0]
      expect(con.estado).toBe(sin.estado)
      expect(con.estado).toBe(estadoDeTema(correctas, calificadas))
    }
  })
  it('valores de la regla (5 respuestas para flojo, 8 para dominado, corte 70 %)', () => {
    expect(estadoDeTema(4, 4)).toBe('sin_datos')
    expect(estadoDeTema(3, 5)).toBe('flojo')
    expect(estadoDeTema(4, 5)).toBe('sin_datos')
    expect(estadoDeTema(5, 7)).toBe('sin_datos')
    expect(estadoDeTema(6, 8)).toBe('dominado')
    expect(estadoDeTema(5, 8)).toBe('flojo')
  })
})
