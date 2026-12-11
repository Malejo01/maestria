// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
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

describe('ResumenDePago · LS118b · la región viva existe antes del resultado del código', () => {
  it('la región está desde el primer render, vacía, y el resultado del código entra en ese mismo nodo', async () => {
    pedirMock.mockResolvedValueOnce({ error: 'x' } as never)
    const { container } = render(<ResumenDePago pedido={pedido(2)} />)
    await waitFor(() => expect(pedirMock).toHaveBeenCalledTimes(1))
    const region = container.querySelector('form [role="status"]') as HTMLElement
    expect(region).toBeTruthy()
    expect(region.textContent).toBe('')
    // LS118b2 · Tailwind 4 pone el margen del `space-y` en todo hijo que no es el último: una región vacía y última se lo sumaría al hermano anterior. El contenedor usa flex + gap (la región absoluta no cuenta).
    expect(region.parentElement?.className).not.toMatch(/space-y/)
    expect(region.parentElement?.className).toMatch(/flex-col/)
    // LS130b · El `label` (inline) no se estira a todo el ancho en el flex-col: mide lo que su texto, como antes.
    expect(container.querySelector('label[for="codigo"]')?.className).toContain('self-start')
    pedirMock.mockResolvedValueOnce({ data: { cobro: null, codigo: { ok: false, motivo: 'no_existe' } } } as never)
    fireEvent.change(container.querySelector('#codigo') as HTMLInputElement, { target: { value: 'NOEXISTE' } })
    fireEvent.submit(container.querySelector('form') as HTMLFormElement)
    await waitFor(() => expect(region.textContent).not.toBe(''))
    expect(container.querySelector('form [role="status"]')).toBe(region)
  })
})
