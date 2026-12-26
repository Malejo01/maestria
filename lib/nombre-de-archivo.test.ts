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
  it('EQB5.4 · corta en 80 caracteres sin dejar un guion al final', () => {
    const largo = nombreDeArchivo('palabra '.repeat(30))
    expect(largo.length).toBeLessThanOrEqual(80)
    expect(largo.endsWith('-')).toBe(false)
    // «palabra-» repetido: el corte en 80 cae justo en un guion (8 * 10 = 80).
    expect(nombreDeArchivo('palabra '.repeat(30))).toBe('palabra-'.repeat(9) + 'palabra')
    expect(nombreDeArchivo('a'.repeat(100))).toBe('a'.repeat(80))
  })
})
