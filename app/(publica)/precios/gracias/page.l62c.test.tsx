// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { PAGAR as T } from '@/lib/textos'

/** L62-2 · Cupón sin pagar: falta pagarlo, no está en revisión. Un pendiente viejo dice el texto de K15. */
const { getViewer, leerPago } = vi.hoisted(() => ({ getViewer: vi.fn(), leerPago: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/pagos-server', () => ({ leerPago }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

import GraciasPage from './page'

const pago = (extra: Record<string, unknown> = {}) => ({ id: 41, estado: 'pendiente', descripcion: 'Plan', monto: 1000, acreditadoEl: null, plan: 'particular', materia: null, ...extra })
const ver = async () => render(await GraciasPage({ searchParams: Promise.resolve({ pago: '41' }) }))

beforeEach(() => void getViewer.mockResolvedValue({ id: 'u' }))
afterEach(cleanup)

describe('L62-2', () => {
  it('cupón sin pagar', async () => {
    leerPago.mockResolvedValue(pago({ faltaPagarElCupon: true }))
    await ver()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(T.gracias.cupon)
    expect(screen.getByText(T.gracias.cuponDetalle)).toBeTruthy()
    expect(screen.queryByText(T.enRevision)).toBeNull()
  })

  it('otro pendiente sigue diciendo el texto de K15, sin «No hace falta que hagas nada»', async () => {
    leerPago.mockResolvedValue(pago())
    const { container } = await ver()
    expect(screen.getByText(T.enRevision)).toBeTruthy()
    expect(container.textContent).not.toContain('No hace falta que hagas nada')
  })
})
