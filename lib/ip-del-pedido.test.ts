import { describe, expect, it } from 'vitest'
import { ipDelPedido } from './ip-del-pedido'

describe('ipDelPedido (LS292)', () => {
  it('x-real-ip va primero, aunque x-forwarded-for traiga otra', () => {
    expect(ipDelPedido('1.2.3.4, 9.9.9.9', '9.9.9.9')).toBe('9.9.9.9')
    expect(ipDelPedido(null, ' 8.8.4.4 ')).toBe('8.8.4.4')
  })
  it('sin x-real-ip, la primera de x-forwarded-for (sola o entre varias)', () => {
    expect(ipDelPedido('1.2.3.4', null)).toBe('1.2.3.4')
    expect(ipDelPedido('9.9.9.9, 10.0.0.1', undefined)).toBe('9.9.9.9')
    expect(ipDelPedido('', ' 8.8.4.4 ')).toBe('8.8.4.4')
  })
  it('sin ninguna, null', () => {
    expect(ipDelPedido(null, null)).toBeNull()
    expect(ipDelPedido(undefined)).toBeNull()
    expect(ipDelPedido('', '  ')).toBeNull()
  })
})
