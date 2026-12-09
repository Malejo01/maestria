// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { ResumenDePago } from './resumen-de-pago'
import { pedirJson } from '@/lib/pedir-json'
import type { PedidoDePago } from '@/lib/pagos'

vi.mock('@/lib/pedir-json', () => ({ pedirJson: vi.fn() }))
const pedirMock = vi.mocked(pedirJson)

const pedido = (cantidad: number): PedidoDePago => ({ plan: 'particular', forma: 'mensual', cantidad }) as PedidoDePago

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('ResumenDePago: el efecto del resumen', () => {
  it('pide una vez, y no vuelve a pedir si el padre pasa un pedido nuevo con los mismos datos', async () => {
    pedirMock.mockResolvedValue({ error: 'x' } as never)
    const { rerender } = render(<ResumenDePago pedido={pedido(2)} />)
    await waitFor(() => expect(pedirMock).toHaveBeenCalledTimes(1))
    rerender(<ResumenDePago pedido={pedido(2)} />)
    rerender(<ResumenDePago pedido={pedido(2)} />)
    expect(pedirMock).toHaveBeenCalledTimes(1)
  })

  it('vuelve a pedir, con el pedido nuevo, cuando cambia la clave', async () => {
    pedirMock.mockResolvedValue({ error: 'x' } as never)
    const { rerender } = render(<ResumenDePago pedido={pedido(2)} />)
    await waitFor(() => expect(pedirMock).toHaveBeenCalledTimes(1))
    rerender(<ResumenDePago pedido={pedido(3)} />)
    await waitFor(() => expect(pedirMock).toHaveBeenCalledTimes(2))
    const cuerpo = JSON.parse((pedirMock.mock.calls[1][1] as { body: string }).body)
    expect(cuerpo.cantidad).toBe(3)
  })
})
