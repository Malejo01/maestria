import { describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ ua: '', email: true, falla: false }))
vi.mock('next/headers', () => ({
  headers: async () => {
    if (m.falla) throw new Error('fuera de un pedido')
    return new Headers({ 'user-agent': m.ua })
  },
}))
vi.mock('@/lib/ingreso-email', () => ({ emailDisponible: () => m.email }))

import { ingresoEnAppDelPedido } from './app-de-meta-server'
import { linkAlIngreso } from './app-de-meta'

/** L60-7b · Cómo tiene que ofrecer el ingreso una pantalla según desde dónde la abren. */
describe('ingresoEnAppDelPedido', () => {
  it('afuera de Instagram o Facebook: nada cambia', async () => {
    m.ua = 'Mozilla/5.0 Chrome/119'
    expect(await ingresoEnAppDelPedido()).toBeNull()
  })
  it('adentro: con o sin email', async () => {
    m.ua = 'Mozilla/5.0 Instagram 300'
    expect(await ingresoEnAppDelPedido()).toBe('con-email')
    m.email = false
    expect(await ingresoEnAppDelPedido()).toBe('sin-email')
    m.email = true
  })
  it('si no se puede leer el pedido, como afuera', async () => {
    m.falla = true
    expect(await ingresoEnAppDelPedido()).toBeNull()
    m.falla = false
  })
  it('el link al ingreso lleva la vuelta entera', () => {
    const url = new URL(linkAlIngreso('/i/x/c/abc?a=1&b=2'), 'https://x.test')
    expect(url.pathname).toBe('/sign-in')
    expect(Object.fromEntries(url.searchParams)).toEqual({ rol: 'alumno', callbackUrl: '/i/x/c/abc?a=1&b=2' })
  })
})
