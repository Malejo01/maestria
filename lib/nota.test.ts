import { describe, expect, it } from 'vitest'
import { notaConEscala, notaSola } from './nota'

describe('notaConEscala', () => {
  it('coma decimal, un decimal y la escala', () => {
    expect(notaConEscala(7.5)).toBe('7,5 de 10')
    expect(notaConEscala(1.4)).toBe('1,4 de 10')
    expect(notaConEscala(8)).toBe('8,0 de 10')
    expect(notaConEscala(0)).toBe('0,0 de 10')
  })
  it('redondea a un decimal', () => {
    expect(notaConEscala(6.666)).toBe('6,7 de 10')
  })
  it('el diez va sin decimal', () => {
    expect(notaConEscala(10)).toBe('10 de 10')
    expect(notaConEscala(9.96)).toBe('10 de 10')
  })
  it('sin nota, texto vacío', () => {
    expect(notaConEscala(null)).toBe('')
    expect(notaConEscala(undefined)).toBe('')
    expect(notaConEscala(Number.NaN)).toBe('')
  })
  it('notaSola: el número a secas, para celdas de tabla', () => {
    expect(notaSola(7.5)).toBe('7,5')
    expect(notaSola(10)).toBe('10')
    expect(notaSola(null)).toBe('')
  })
  it('acepta un número escrito como texto (columnas numeric de la base)', () => {
    expect(notaConEscala('7.5')).toBe('7,5 de 10')
    expect(notaConEscala('')).toBe('')
  })
})

describe('notaEnPantalla', () => {
  it('coma, un decimal y «sobre 10»; sin nota, vacío', async () => {
    const { notaEnPantalla } = await import('./nota')
    expect(notaEnPantalla(8.6)).toBe('8,6 sobre 10')
    expect(notaEnPantalla(10)).toBe('10 sobre 10')
    // EQB19.3 · Un decimal, como en las planillas.
    expect(notaEnPantalla(8.57)).toBe('8,6 sobre 10')
    expect(notaEnPantalla(5)).toBe('5,0 sobre 10')
    expect(notaEnPantalla(null)).toBe('')
  })
})
