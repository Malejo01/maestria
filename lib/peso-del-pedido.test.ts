import { describe, expect, it } from 'vitest'
import { MARGEN_DEL_FORMULARIO_BYTES, pedidoDeclaraMasDe } from './peso-del-pedido'

const con = (largo?: string) => new Request('http://x/', { method: 'POST', headers: largo === undefined ? {} : { 'content-length': largo } })

describe('LS381 · pedidoDeclaraMasDe', () => {
  it('corta lo que declara más que el tope más el margen del formulario', () => {
    expect(pedidoDeclaraMasDe(con(String(5_000_000 + MARGEN_DEL_FORMULARIO_BYTES + 1)), 5_000_000)).toBe(true)
  })
  it('deja pasar lo que cabe, lo que no declara largo y lo ilegible', () => {
    expect(pedidoDeclaraMasDe(con(String(5_000_000 + MARGEN_DEL_FORMULARIO_BYTES)), 5_000_000)).toBe(false)
    expect(pedidoDeclaraMasDe(con('1000'), 5_000_000)).toBe(false)
    expect(pedidoDeclaraMasDe(con(), 5_000_000)).toBe(false)
    expect(pedidoDeclaraMasDe(con('abc'), 5_000_000)).toBe(false)
  })
})
