import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  activas: vi.fn(),
  getViewer: vi.fn(),
  puede: vi.fn(),
  invitacion: vi.fn(),
  captura: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.getViewer }))
vi.mock('@/lib/instituciones', () => ({ institucionesActivas: m.activas }))
vi.mock('@/lib/instituciones-server', () => ({ institucionDeLaInvitacion: m.invitacion, puedeSumarseComoDocente: m.puede }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captura }))
vi.mock('next/navigation', () => ({ notFound: m.notFound }))
vi.mock('@/components/institucion/aceptar-invitacion', () => ({
  AceptarInvitacion: ({ nombre }: { nombre?: string }) => `nombre=${nombre}`,
}))

import { renderToStaticMarkup } from 'react-dom/server'
import Pagina from './page'
import { INSTITUCION as T } from '@/lib/textos'

const params = Promise.resolve({ token: 'T'.repeat(43) })

beforeEach(() => {
  vi.clearAllMocks()
  m.activas.mockReturnValue(true)
  m.getViewer.mockResolvedValue({ id: 'stg-cw2-nueva', isGuest: false })
  m.puede.mockResolvedValue(true)
  m.invitacion.mockResolvedValue({ nombre: 'Instituto Ejemplo' })
})

describe('/teacher/institucion/unirse/[token] (CW2)', () => {
  it('con rol NULL (o DOCENTE): muestra el título de la invitación', async () => {
    const html = renderToStaticMarkup(await Pagina({ params }))
    // CW7 · El encabezado lo dibuja AceptarInvitacion (que lo reemplaza al sumarse): la página le pasa el nombre.
    expect(html).toContain('nombre=Instituto Ejemplo')
  })

  it('con ALUMNO: 404', async () => {
    m.puede.mockResolvedValue(false)
    await expect(Pagina({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.invitacion).not.toHaveBeenCalled()
  })

  it('si la base falla al ver el rol: 404 y el error queda registrado', async () => {
    const error = new Error('base caída')
    m.puede.mockRejectedValue(error)
    await expect(Pagina({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.captura).toHaveBeenCalledWith(error, expect.objectContaining({ operation: 'GET' }))
    expect(m.invitacion).not.toHaveBeenCalled()
  })

  it('invitado, sin sesión o sin válvula: 404', async () => {
    m.getViewer.mockResolvedValue({ id: 'g', isGuest: true })
    await expect(Pagina({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    m.getViewer.mockResolvedValue(null)
    await expect(Pagina({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    m.activas.mockReturnValue(false)
    await expect(Pagina({ params })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('un link que no sirve muestra «ya no sirve», no un 404', async () => {
    m.invitacion.mockResolvedValue(null)
    const html = renderToStaticMarkup(await Pagina({ params }))
    expect(html).toContain(T.unirse.invalida.titulo)
    // Sin callejón: una cuenta sin rol tiene un camino a «/».
    expect(html).toMatch(/<a[^>]*href="\/"[^>]*>Ir al inicio<\/a>/)
  })
})
