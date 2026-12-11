import { describe, expect, it } from 'vitest'
import { MAXIMO_DE_INTENTOS_DEL_FORMULARIO, intentosDelFormulario } from './intentos-de-tarea'

describe('intentosDelFormulario', () => {
  it('vacío = sin tope (null)', () => {
    expect(intentosDelFormulario('')).toEqual({ ok: true, maximo: null })
    expect(intentosDelFormulario('   ')).toEqual({ ok: true, maximo: null })
  })
  it('un entero de 1 a 1000 pasa', () => {
    expect(intentosDelFormulario('1')).toEqual({ ok: true, maximo: 1 })
    expect(intentosDelFormulario(String(MAXIMO_DE_INTENTOS_DEL_FORMULARIO))).toEqual({ ok: true, maximo: 1000 })
  })
  it('0, negativos, decimales, texto y más de 1000 se rechazan', () => {
    for (const malo of ['0', '-3', '2.5', 'abc', '1001', '1e9']) expect(intentosDelFormulario(malo).ok).toBe(false)
  })
})
