import { describe, expect, it } from 'vitest'
import { leerCuerpoJson, pedidoIlegible, PEDIDO_ILEGIBLE } from './cuerpo-json'

const pedido = (cuerpo: string) => new Request('http://x.test/api', { method: 'POST', body: cuerpo })

describe('leerCuerpoJson', () => {
  it('devuelve el objeto cuando el cuerpo es JSON', async () => {
    expect(await leerCuerpoJson(pedido('{"a":1}'))).toEqual({ a: 1 })
  })
  it.each(['', 'esto no es json', '{"a":', 'null', '[1,2]', '"texto"', '7'])('devuelve null con %j', async (c) => {
    expect(await leerCuerpoJson(pedido(c))).toBeNull()
  })
})

describe('pedidoIlegible', () => {
  it('es un 400 con un texto amable', async () => {
    const r = pedidoIlegible()
    expect(r.status).toBe(400)
    expect(await r.json()).toEqual({ error: PEDIDO_ILEGIBLE })
    expect(PEDIDO_ILEGIBLE).toMatch(/Probá/)
  })
})
