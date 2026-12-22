import { describe, expect, it } from 'vitest'
import { nombreDeArchivo } from './nombre-de-archivo'

describe('nombreDeArchivo · EQB4.2', () => {
  it('no deja caracteres sueltos: «EQB 2º A» es eqb-2-a', () => {
    expect(nombreDeArchivo('EQB 2º A')).toBe('eqb-2-a')
    expect(nombreDeArchivo('3ª B')).toBe('3-b')
    expect(nombreDeArchivo('2° C')).toBe('2-c')
  })
  it('saca tildes y ñ, y junta los separadores', () => {
    expect(nombreDeArchivo('Matemática: Números   enteros / Año 1')).toBe('matematica-numeros-enteros-ano-1')
  })
  it('sin guiones al principio ni al final', () => {
    expect(nombreDeArchivo('  ¡Tarea 1! ')).toBe('tarea-1')
  })
  it('si no queda nada, usa el de respaldo', () => {
    expect(nombreDeArchivo('???', 'tarea')).toBe('tarea')
    expect(nombreDeArchivo('')).toBe('archivo')
  })
  it('un nombre que empieza con = no queda como fórmula', () => {
    expect(nombreDeArchivo('=HYPERLINK("x")')).toBe('hyperlink-x')
  })
})
