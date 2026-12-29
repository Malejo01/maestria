// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { ResumenDePago } from './resumen-de-pago'
import { pedirJson } from '@/lib/pedir-json'
import type { PedidoDePago } from '@/lib/pagos'
import { PAGAR as T } from '@/lib/textos'

/** C629 · Después de un error al pagar, el foco vuelve al botón (deshabilitado mientras va, lo había perdido). */
vi.mock('@/lib/pedir-json', () => ({ pedirJson: vi.fn() }))
const pedirMock = vi.mocked(pedirJson)
const pedido = { plan: 'particular', forma: 'mensual', cantidad: 1 } as PedidoDePago
const resumen = (extra: object = {}) => ({ data: { conCheckout: true, codigo: null, cobro: { descripcion: 'Particular', montoLista: 100, monto: 100, dias: 30, pedido }, ...extra } }) as never

afterEach(() => {
  cleanup()
  pedirMock.mockReset()
})

describe('L52 · C629', () => {
  it.each([
    ['un error cualquiera', { error: 'No se pudo' }, resumen()],
    ['el monto cambió', { error: 'x', codigo: 'monto_cambio' }, resumen()],
  ])('%s: el foco queda en el botón de pagar, no en el body', async (_, falla, primero) => {
    pedirMock.mockResolvedValueOnce(primero)
    const { findByText, findByRole } = render(<ResumenDePago pedido={pedido} />)
    const boton = (await findByText(T.pagarConMercadoPago)).closest('button') as HTMLButtonElement
    pedirMock.mockResolvedValueOnce(falla as never)
    pedirMock.mockResolvedValue(resumen())
    boton.focus()
    // Como en el navegador: un botón deshabilitado suelta el foco.
    fireEvent.click(boton)
    document.body.tabIndex = -1
    document.body.focus()
    await findByRole('alert')
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })
})
