// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

/** L59 (K15) · El pago pendiente dice que está en revisión y qué hacer a los 5 días. */
const { getViewer, leerPago } = vi.hoisted(() => ({ getViewer: vi.fn(async () => ({ id: 'silvana' })), leerPago: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/pagos-server', () => ({ leerPago }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

import { PAGAR as T } from '@/lib/textos'
import GraciasPage from './page'

afterEach(cleanup)

describe('K15 · pago pendiente', () => {
  it('lo dice con la frase de Mauro', async () => {
    leerPago.mockResolvedValue({ id: 41, estado: 'pendiente', descripcion: 'Plan', monto: 1000, acreditadoEl: null, plan: 'particular', materia: null })
    render(await GraciasPage({ searchParams: Promise.resolve({ pago: '41' }) }))
    expect(screen.getByText('Tu pago está en revisión. Si en 5 días no se acredita, escribinos y lo resolvemos.')).toBeTruthy()
    expect(T.enRevision).toContain('en revisión')
  })
})
