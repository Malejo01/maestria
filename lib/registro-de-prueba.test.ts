import { describe, expect, it } from 'vitest'
import { informeDelRegistro, marcaValida } from './registro-de-prueba'

/** L69-1 · ¿Llegó al embudo el registro de prueba? Datos ficticios. */
describe('informeDelRegistro', () => {
  it('con registros dice cuántos, con qué campaña y de qué día, y sale con 0', () => {
    const r = informeDelRegistro('a2-prueba', [
      { campana: 'profes-2027-01', dia: '2027-01-09', cuantos: 1 },
      { campana: null, dia: '2027-01-08', cuantos: 2 },
    ])
    expect(r.codigo).toBe(0)
    expect(r.lineas).toEqual([
      'Llegó: 3 registros con utm_content=a2-prueba.',
      '  2027-01-09 · campaña profes-2027-01 · 1',
      '  2027-01-08 · sin campaña · 2',
    ])
  })
  it('uno solo, en singular', () => {
    expect(informeDelRegistro('a2-prueba', [{ campana: 'c', dia: '2027-01-09', cuantos: 1 }]).lineas[0]).toBe('Llegó: 1 registro con utm_content=a2-prueba.')
  })
  it('sin ninguno dice «no llegó» y sale con 1', () => {
    const r = informeDelRegistro('a2-prueba', [])
    expect(r.codigo).toBe(1)
    expect(r.lineas[0]).toContain('No llegó')
  })
  it('si no se pudo leer dice que no sabe y sale con 2: nunca «no llegó»', () => {
    const r = informeDelRegistro('a2-prueba', null)
    expect(r.codigo).toBe(2)
    expect(r.lineas.join(' ')).toContain('No se sabe')
    expect(r.lineas.join(' ')).not.toContain('No llegó')
  })
  it('la campaña viene de la URL de un visitante: sale sin caracteres de control y recortada', () => {
    const r = informeDelRegistro('a2-prueba', [{ campana: `mala\u001b[2J\n${'x'.repeat(200)}`, dia: '2027-01-09', cuantos: 1 }])
    expect(r.lineas[1]).not.toMatch(/[\u0000-\u001f\u007f]/)
    expect(r.lineas[1].length).toBeLessThan(140)
  })
})

describe('marcaValida', () => {
  it('acepta un utm_content de anuncio y rechaza lo vacío o raro', () => {
    expect(marcaValida('a2-prueba')).toBe(true)
    for (const mala of [null, '', '--env=production', 'a b', "a'; --", 'x'.repeat(101)]) expect(marcaValida(mala)).toBe(false)
  })
})
