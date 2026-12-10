import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  viewer: vi.fn(),
  docente: vi.fn(),
  aulas: vi.fn(),
  materias: vi.fn(),
  cookie: vi.fn(),
  invitado: vi.fn(),
  mostrada: vi.fn(),
  redirect: vi.fn((destino: string) => {
    throw new Error(`NEXT_REDIRECT:${destino}`)
  }),
}))
vi.mock('next/navigation', () => ({ redirect: h.redirect }))
vi.mock('@/lib/auth-session', () => ({ getViewer: h.viewer, getTeacherViewer: h.docente }))
vi.mock('@/lib/aulas-del-alumno-server', () => ({ aulasDelAlumno: h.aulas }))
vi.mock('@/lib/autodidacta-server', () => ({ tieneMateriasPersonales: h.materias }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/components/alumno/primera-vez', () => ({ PrimeraVez: () => null }))
vi.mock('@/components/alumno/mis-aulas', () => ({ MisAulas: (props: unknown) => { h.mostrada(props); return null } }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: h.cookie }) }))
vi.mock('@/lib/guest-session', () => ({ GUEST_COOKIE_NAME: 'invitado', verifyGuestToken: h.invitado }))

import Pagina from './page'

beforeEach(() => {
  vi.clearAllMocks()
  h.viewer.mockResolvedValue({ id: 'u1', isGuest: false })
  h.docente.mockResolvedValue(null)
  h.aulas.mockResolvedValue({ classrooms: [] })
  h.materias.mockResolvedValue(true)
  h.cookie.mockReturnValue(undefined)
  h.invitado.mockResolvedValue(null)
})

describe('BK7 · /aulas para el alumno sin grupo y con materias', () => {
  it('va a /autodidacta', async () => {
    await expect(Pagina()).rejects.toThrow('NEXT_REDIRECT:/autodidacta')
  })
  it('con ?codigo no redirige: ahí se escribe el código', async () => {
    await expect(Pagina({ searchParams: Promise.resolve({ codigo: '1' }) })).resolves.toBeTruthy()
    expect(h.redirect).not.toHaveBeenCalled()
  })
  it('con un grupo, sin materias, siendo invitado o docente: se queda', async () => {
    h.aulas.mockResolvedValue({ classrooms: [{ id: 1 }] })
    await expect(Pagina()).resolves.toBeTruthy()
    h.aulas.mockResolvedValue({ classrooms: [] })
    h.materias.mockResolvedValue(false)
    await expect(Pagina()).resolves.toBeTruthy()
    h.materias.mockResolvedValue(true)
    h.viewer.mockResolvedValue({ id: 'g1', isGuest: true })
    await expect(Pagina()).resolves.toBeTruthy()
    h.viewer.mockResolvedValue({ id: 'd1', isGuest: false })
    h.docente.mockResolvedValue({ id: 'd1' })
    await expect(Pagina()).resolves.toBeTruthy()
    expect(h.redirect).not.toHaveBeenCalled()
  })
})

describe('LS69 · /aulas con un traspaso pendiente', () => {
  const props = async () => {
    const arbol = (await Pagina()) as { props: { children: { props: { inicial?: { traspasoPendiente?: boolean } } }[] } }
    return arbol.props.children[0].props.inicial
  }
  it('una cuenta con la cookie de un invitado vigente: se avisa y NO se la manda a «Mis materias» antes de saber', async () => {
    h.cookie.mockReturnValue({ value: 'token' })
    h.invitado.mockResolvedValue('g1')
    expect((await props())?.traspasoPendiente).toBe(true)
    expect(h.redirect).not.toHaveBeenCalled()
  })
  it('sin cookie de invitado: sin aviso, y el redirect de siempre', async () => {
    await expect(Pagina()).rejects.toThrow('NEXT_REDIRECT:/autodidacta')
  })
  it('si leer la cookie falla, se sigue como siempre', async () => {
    h.invitado.mockRejectedValue(new Error('x'))
    await expect(Pagina()).rejects.toThrow('NEXT_REDIRECT:/autodidacta')
  })
})
