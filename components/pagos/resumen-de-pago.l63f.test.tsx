// @vitest-environment jsdom
/** L63 (ux83) · El resumen sin precio o sin forma de pagar siempre deja volver, y «Escribinos» solo si hay WhatsApp. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

vi.mock('@/lib/pedir-json', () => ({ pedirJson: vi.fn() }))

import { pedirJson } from '@/lib/pedir-json'
import type { PedidoDePago } from '@/lib/pagos'
import { PAGAR as T } from '@/lib/textos'
import { ResumenDePago } from './resumen-de-pago'

const pedido = { plan: 'particular', forma: 'mensual', cantidad: 1 } as PedidoDePago
const SIN_CONTACTO = { link: null, whatsapp: null }
afterEach(cleanup)

const montar = (data: object) => {
  vi.mocked(pedirJson).mockResolvedValue({ data: { codigo: null, conCheckout: false, canje: false, ...data } } as never)
  render(<ResumenDePago pedido={pedido} />)
}
const precios = () => screen.getByRole('link', { name: T.gracias.volverAPrecios }).getAttribute('href')

describe('sin precio', () => {
  it('sin WhatsApp no dice «Escribinos» y deja volver a precios', async () => {
    montar({ cobro: null, manual: SIN_CONTACTO })
    expect(await screen.findByText(T.sinPrecioSinContacto)).toBeTruthy()
    expect(T.sinPrecioSinContacto).toBe('Este plan todavía no está a la venta.')
    expect(screen.queryByText(T.sinPrecio)).toBeNull()
    expect(precios()).toBe('/precios')
  })
})

describe('con precio y sin forma de pagar', () => {
  it('la docente puede volver a precios', async () => {
    montar({ cobro: { descripcion: 'Plan', montoLista: 6000, monto: 6000 }, manual: SIN_CONTACTO })
    expect(await screen.findByText(T.todaviaNoSePuede)).toBeTruthy()
    expect(precios()).toBe('/precios')
  })
})
