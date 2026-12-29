// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { PAGAR as T } from '@/lib/textos'

/** C628 a/b/d · cancelado con su texto, «Intentar de nuevo» y el pendiente que se vuelve a consultar con tope. */
const { getViewer, leerPago, refresh } = vi.hoisted(() => ({ getViewer: vi.fn(), leerPago: vi.fn(), refresh: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/pagos-server', () => ({ leerPago }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

import GraciasPage from './page'

const URL_REINTENTO = '/precios/pagar?plan=particular&forma=mensual&cantidad=1'
const pago = (extra: Record<string, unknown> = {}) => ({ id: 41, estado: 'rechazado', descripcion: 'Plan', monto: 1000, acreditadoEl: null, plan: 'particular', materia: null, reintento: URL_REINTENTO, ...extra })

async function ver() {
  return render(await GraciasPage({ searchParams: Promise.resolve({ pago: '41' }) }))
}

beforeEach(() => {
  vi.clearAllMocks()
  getViewer.mockResolvedValue({ id: 'silvana' })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('L52 · C628', () => {
  it('a · cancelado dice que se canceló, no que lo rechazaron', async () => {
    leerPago.mockResolvedValue(pago({ estado: 'cancelado' }))
    await ver()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(T.gracias.cancelado)
    expect(screen.getByText(T.gracias.canceladoDetalle)).toBeTruthy()
    expect(screen.queryByText(T.gracias.rechazadoDetalle)).toBeNull()
  })

  it.each([
    ['rechazado', {}],
    ['cancelado', { estado: 'cancelado' }],
    ['vencido', { estado: 'pendiente', vencido: true }],
  ])('b · %s ofrece intentar de nuevo con el mismo pedido', async (_, extra) => {
    leerPago.mockResolvedValue(pago(extra))
    await ver()
    expect(screen.getByRole('link', { name: T.gracias.intentarDeNuevo }).getAttribute('href')).toBe(URL_REINTENTO)
  })

  it('b · aprobado y pendiente vigente no lo ofrecen', async () => {
    for (const estado of ['aprobado', 'pendiente']) {
      leerPago.mockResolvedValue(pago({ estado }))
      await ver()
      expect(screen.queryByRole('link', { name: T.gracias.intentarDeNuevo })).toBeNull()
      cleanup()
    }
  })

  it('d · el pendiente se vuelve a consultar cada 10 s, 6 veces como mucho', async () => {
    leerPago.mockResolvedValue(pago({ estado: 'pendiente' }))
    vi.useFakeTimers()
    await ver()
    await act(() => vi.advanceTimersByTimeAsync(9_999))
    expect(refresh).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(1))
    expect(refresh).toHaveBeenCalledTimes(1)
    await act(() => vi.advanceTimersByTimeAsync(300_000))
    expect(refresh).toHaveBeenCalledTimes(6)
  })

  it('d · con el pago resuelto o vencido no consulta nada', async () => {
    vi.useFakeTimers()
    for (const extra of [{ estado: 'aprobado' }, { estado: 'rechazado' }, { estado: 'pendiente', vencido: true }]) {
      leerPago.mockResolvedValue(pago(extra))
      await ver()
      await act(() => vi.advanceTimersByTimeAsync(60_000))
      cleanup()
    }
    expect(refresh).not.toHaveBeenCalled()
  })
})
