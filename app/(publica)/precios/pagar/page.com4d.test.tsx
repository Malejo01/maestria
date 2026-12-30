// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import PagarPage from './page'
import { PAGAR } from '@/lib/textos'

/** COM4d · /precios/pagar con `alcance`: el pedido llega al resumen con el alcance; uno que no existe es un pedido inválido. */
const m = vi.hoisted(() => ({ viewer: vi.fn(), pedido: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(), getViewer: m.viewer }))
vi.mock('@/lib/referidos-server', () => ({ codigoSugerido: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/components/pagos/resumen-de-pago', () => ({
  ResumenDePago: ({ pedido }: { pedido: unknown }) => {
    m.pedido(pedido)
    return <p>resumen de pago</p>
  },
}))

const con = (alcance: string) => PagarPage({ searchParams: Promise.resolve({ plan: 'pase_alumno', forma: 'pase', materia: '7', alcance }) })
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllEnvs()
})

describe('/precios/pagar · COM4d', () => {
  it('con alcance=mesa_todas, la alumna con cuenta ve el resumen con ese alcance', async () => {
    m.viewer.mockResolvedValue({ id: 'a1', email: 'a@x.com', role: 'ALUMNO', isGuest: false })
    render(await con('mesa_todas'))
    expect(screen.getByText('resumen de pago')).toBeTruthy()
    expect(m.pedido).toHaveBeenCalledWith(expect.objectContaining({ plan: 'pase_alumno', materia: 7, alcance: 'mesa_todas' }))
  })

  it('un alcance que no existe da el pedido inválido, sin resumen', async () => {
    m.viewer.mockResolvedValue({ id: 'a1', email: 'a@x.com', role: 'ALUMNO', isGuest: false })
    render(await con('anual'))
    expect(screen.queryByText('resumen de pago')).toBeNull()
    expect(m.pedido).not.toHaveBeenCalled()
  })

  it('un invitado no ve el resumen: ve el botón de entrar con la vuelta al mismo pedido', async () => {
    vi.stubEnv('MAESTRIA_WHATSAPP_CONTACTO', '5491100000000')
    m.viewer.mockResolvedValue({ id: 'g1', email: null, role: 'ALUMNO', isGuest: true })
    render(await con('cuatrimestral'))
    expect(screen.queryByText('resumen de pago')).toBeNull()
    expect(screen.getByRole('link', { name: PAGAR.entrar }).getAttribute('href')).toContain(encodeURIComponent('alcance=cuatrimestral'))
  })
})
