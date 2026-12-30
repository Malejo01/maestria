// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

/** L59 (K16) · Sin precio cargado: «todavía no está a la venta», sin el campo de código y con cómo escribirnos. */
vi.mock('@/lib/pedir-json', () => ({ pedirJson: vi.fn() }))

import { pedirJson } from '@/lib/pedir-json'
import type { PedidoDePago } from '@/lib/pagos'
import { PAGAR as T } from '@/lib/textos'
import { ResumenDePago } from './resumen-de-pago'

const pedido = { plan: 'particular', forma: 'mensual', cantidad: 1 } as PedidoDePago
afterEach(cleanup)

async function montar(extra: object) {
  vi.mocked(pedirJson).mockResolvedValue({ data: { cobro: null, codigo: null, conCheckout: true, manual: { link: null, whatsapp: 'https://wa.me/1' }, canje: false, ...extra } } as never)
  render(<ResumenDePago pedido={pedido} />)
  await screen.findByText(T.sinPrecio)
}

describe('K16 · sin precio', () => {
  it('dice que no está a la venta y no pide código', async () => {
    await montar({})
    expect(T.sinPrecio).toBe('Este plan todavía no está a la venta. Escribinos y te lo habilitamos.')
    expect(screen.queryByLabelText(T.tenesUnCodigo)).toBeNull()
    expect(screen.queryByText(T.sinCheckout)).toBeNull()
  })
  it('sin checkout ofrece escribir, sin hablar del link de pago', async () => {
    await montar({ conCheckout: false, manual: { link: null, whatsapp: 'https://wa.me/1' } })
    expect(screen.getByRole('link', { name: new RegExp(T.escribile) }).getAttribute('href')).toBe('https://wa.me/1')
    expect(screen.queryByText(T.sinCheckout)).toBeNull()
  })
})

describe('K16 · el pase sin precio', () => {
  it('deja tipear un código (un 100 % lo canjea)', async () => {
    vi.mocked(pedirJson).mockResolvedValue({ data: { cobro: null, codigo: null, conCheckout: true, manual: { link: null, whatsapp: 'https://wa.me/1' }, canje: false } } as never)
    render(<ResumenDePago pedido={{ plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 3 } as unknown as PedidoDePago} />)
    await screen.findByText(T.sinPrecio)
    expect(screen.getByLabelText(T.tenesUnCodigo)).toBeTruthy()
    expect(screen.getByRole('link', { name: new RegExp(T.escribile) })).toBeTruthy()
  })
})
