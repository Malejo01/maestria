// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import PagarPage from './page'

/** LS497 · El código de un referido es una sugerencia: si leerlo falla, el resumen de pago se ve igual con el campo vacío. */
const m = vi.hoisted(() => ({ docente: vi.fn(), sugerido: vi.fn(), fallo: vi.fn(), resumen: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.docente, getViewer: vi.fn() }))
vi.mock('@/lib/referidos-server', () => ({ codigoSugerido: m.sugerido }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.fallo }))
vi.mock('@/components/pagos/resumen-de-pago', () => ({
  ResumenDePago: ({ codigoInicial }: { codigoInicial?: string }) => {
    m.resumen(codigoInicial)
    return <p>resumen de pago</p>
  },
}))

const pagina = () => PagarPage({ searchParams: Promise.resolve({ plan: 'particular', forma: 'mensual', cantidad: '1' }) })

beforeEach(() => {
  m.docente.mockResolvedValue({ id: 'd1', email: 'd@x.com', role: 'DOCENTE', isGuest: false })
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('/precios/pagar · LS497', () => {
  it('con el código sugerido leído, lo pasa al resumen', async () => {
    m.sugerido.mockResolvedValue('AMIGA10')
    render(await pagina())
    expect(m.resumen).toHaveBeenCalledWith('AMIGA10')
  })

  it('si leer el código sugerido falla, el resumen de pago se ve con el campo vacío y el fallo se avisa', async () => {
    m.sugerido.mockRejectedValue(new Error('la base se cayó'))
    render(await pagina())
    expect(screen.getByText('resumen de pago')).toBeTruthy()
    expect(m.resumen).toHaveBeenCalledWith('')
    expect(m.fallo).toHaveBeenCalledTimes(1)
  })

  it('quien decide si se puede pagar (la sesión de docente) sigue sin envolverse: si falla, la página cae', async () => {
    m.docente.mockRejectedValue(new Error('sin sesión'))
    await expect(pagina()).rejects.toThrow('sin sesión')
  })
})
