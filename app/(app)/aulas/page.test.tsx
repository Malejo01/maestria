import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  viewer: vi.fn(),
  docente: vi.fn(),
  aulas: vi.fn(),
  materias: vi.fn(),
  cookie: vi.fn(),
  invitado: vi.fn(),
  destino: vi.fn(),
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
vi.mock('@/lib/portal-materia-server', () => ({ destinoDelInvitado: h.destino }))
vi.mock('@/lib/guest-session', () => ({ GUEST_COOKIE_NAME: 'invitado', verifyGuestToken: h.invitado }))

import Pagina from './page'
import { MisAulas } from '@/components/alumno/mis-aulas'

beforeEach(() => {
  vi.clearAllMocks()
  h.viewer.mockResolvedValue({ id: 'u1', isGuest: false })
  h.docente.mockResolvedValue(null)
  h.aulas.mockResolvedValue({ classrooms: [] })
  h.materias.mockResolvedValue(true)
  h.cookie.mockReturnValue(undefined)
  h.invitado.mockResolvedValue(null)
  h.destino.mockResolvedValue('/aulas')
})

describe('BK7 · /aulas para el alumno sin grupo y con materias', () => {
  it('va a /autodidacta', async () => {
    await expect(Pagina({})).rejects.toThrow('NEXT_REDIRECT:/autodidacta')
  })
  it('con ?codigo no redirige: ahí se escribe el código', async () => {
    await expect(Pagina({ searchParams: Promise.resolve({ codigo: '1' }) })).resolves.toBeTruthy()
    expect(h.redirect).not.toHaveBeenCalled()
  })
  it('con un grupo, sin materias, siendo invitado o docente: se queda', async () => {
    h.aulas.mockResolvedValue({ classrooms: [{ id: 1, assignments: [] }] })
    await expect(Pagina({})).resolves.toBeTruthy()
    h.aulas.mockResolvedValue({ classrooms: [] })
    h.materias.mockResolvedValue(false)
    await expect(Pagina({})).resolves.toBeTruthy()
    h.materias.mockResolvedValue(true)
    h.viewer.mockResolvedValue({ id: 'g1', isGuest: true })
    await expect(Pagina({})).resolves.toBeTruthy()
    h.viewer.mockResolvedValue({ id: 'd1', isGuest: false })
    h.docente.mockResolvedValue({ id: 'd1' })
    await expect(Pagina({})).resolves.toBeTruthy()
    expect(h.redirect).not.toHaveBeenCalled()
  })
})

describe('LS69 · /aulas con un traspaso pendiente', () => {
  /** La prop `inicial` que recibe `MisAulas`: se busca el elemento por su tipo, sin depender de la forma del árbol. */
  const inicialDe = async () => {
    const buscar = (nodo: unknown): { inicial?: { traspasoPendiente?: boolean } } | null => {
      if (Array.isArray(nodo)) return nodo.map(buscar).find(Boolean) ?? null
      if (!nodo || typeof nodo !== 'object') return null
      const el = nodo as { type?: unknown; props?: { children?: unknown } & Record<string, unknown> }
      if (el.type === MisAulas) return el.props as { inicial?: { traspasoPendiente?: boolean } }
      return buscar(el.props?.children)
    }
    return buscar(await Pagina({}))?.inicial
  }
  it('una cuenta con la cookie de un invitado vigente: se avisa y NO se la manda a «Mis materias» antes de saber', async () => {
    h.cookie.mockReturnValue({ value: 'token' })
    h.invitado.mockResolvedValue('g1')
    expect((await inicialDe())?.traspasoPendiente).toBe(true)
    expect(h.redirect).not.toHaveBeenCalled()
  })
  it('sin grupos y con materias (true), con el traspaso pendiente: no redirige y le pasa las materias a la pantalla', async () => {
    h.cookie.mockReturnValue({ value: 'token' })
    h.invitado.mockResolvedValue('g1')
    h.aulas.mockResolvedValue({ classrooms: [] })
    h.materias.mockResolvedValue(true)
    const inicial = (await inicialDe()) as { traspasoPendiente?: boolean; tieneMaterias?: boolean }
    expect(inicial.traspasoPendiente).toBe(true)
    expect(inicial.tieneMaterias).toBe(true)
    expect(h.redirect).not.toHaveBeenCalled()
  })
  it('una cookie que es de la misma cuenta (invitadoId === viewer.id): no hay traspaso pendiente', async () => {
    h.cookie.mockReturnValue({ value: 'token' })
    h.invitado.mockResolvedValue('u1')
    h.materias.mockResolvedValue(false)
    expect((await inicialDe())?.traspasoPendiente).toBeUndefined()
  })
  it('un viewer invitado con cookie: no hay traspaso pendiente (ni se mira la cookie)', async () => {
    h.viewer.mockResolvedValue({ id: 'g1', isGuest: true })
    h.cookie.mockReturnValue({ value: 'token' })
    h.invitado.mockResolvedValue('g2')
    expect((await inicialDe())?.traspasoPendiente).toBeUndefined()
    expect(h.invitado).not.toHaveBeenCalled()
  })
  it('sin cookie de invitado: sin aviso, y el redirect de siempre', async () => {
    await expect(Pagina({})).rejects.toThrow('NEXT_REDIRECT:/autodidacta')
  })
  it('si leer la cookie falla, se sigue como siempre', async () => {
    h.invitado.mockRejectedValue(new Error('x'))
    await expect(Pagina({})).rejects.toThrow('NEXT_REDIRECT:/autodidacta')
  })
})

describe('BY1 · el invitado del portal vuelve a su instituto', () => {
  beforeEach(() => {
    h.viewer.mockResolvedValue({ id: 'g1', isGuest: true })
    h.destino.mockResolvedValue('/i/instituto-demo')
  })
  it('invitado sin grupos con materia del portal: va a /i/<slug>', async () => {
    await expect(Pagina({})).rejects.toThrow('NEXT_REDIRECT:/i/instituto-demo')
    expect(h.destino).toHaveBeenCalledWith('g1')
  })
  it('con ?codigo no redirige', async () => {
    await expect(Pagina({ searchParams: Promise.resolve({ codigo: '1' }) })).resolves.toBeTruthy()
    expect(h.redirect).not.toHaveBeenCalled()
  })
  it('con grupos no redirige', async () => {
    h.aulas.mockResolvedValue({ classrooms: [{ id: 1, assignments: [] }] })
    await expect(Pagina({})).resolves.toBeTruthy()
    expect(h.redirect).not.toHaveBeenCalled()
  })
  it('con el portal apagado (el destino es /aulas) no redirige', async () => {
    h.destino.mockResolvedValue('/aulas')
    await expect(Pagina({})).resolves.toBeTruthy()
    expect(h.redirect).not.toHaveBeenCalled()
  })
  it('una cuenta no cambia: ni se consulta el destino', async () => {
    h.viewer.mockResolvedValue({ id: 'u1', isGuest: false })
    h.materias.mockResolvedValue(false)
    await expect(Pagina({})).resolves.toBeTruthy()
    expect(h.destino).not.toHaveBeenCalled()
    expect(h.redirect).not.toHaveBeenCalled()
  })
  it('si leer el destino falla, se queda en /aulas', async () => {
    h.destino.mockRejectedValue(new Error('x'))
    await expect(Pagina({})).resolves.toBeTruthy()
    expect(h.redirect).not.toHaveBeenCalled()
  })
})

describe('EQC15.3 · quien ya no está en el grupo ve el aviso antes de «Mis materias»', () => {
  beforeEach(() => h.aulas.mockResolvedValue({ classrooms: [], salio: true }))
  const conCookie = (valor: string) => h.cookie.mockImplementation((nombre: string) => (nombre === 'maestria_salio_visto' ? { value: valor } : undefined))

  it('la primera vez se queda', async () => {
    await expect(Pagina({})).resolves.toBeTruthy()
    expect(h.redirect).not.toHaveBeenCalled()
  })
  it('una vez visto por esa persona, sigue a donde iba', async () => {
    conCookie('u1')
    await expect(Pagina({})).rejects.toThrow('NEXT_REDIRECT:/autodidacta')
  })
  it('si lo vio otra persona en este navegador, no cuenta', async () => {
    conCookie('otra')
    await expect(Pagina({})).resolves.toBeTruthy()
  })
})

describe('Unión EQB40.3 y EQC15.3 · a quien sacaron y tiene materias, el aviso antes de «Mis materias»', () => {
  beforeEach(() => h.aulas.mockResolvedValue({ classrooms: [], sacada: { modalidad: null } }))

  it('la primera vez se queda', async () => {
    await expect(Pagina({})).resolves.toBeTruthy()
    expect(h.redirect).not.toHaveBeenCalled()
  })
  it('una vez visto, sigue a «Mis materias»', async () => {
    h.cookie.mockImplementation((nombre: string) => (nombre === 'maestria_salio_visto' ? { value: 'u1' } : undefined))
    await expect(Pagina({})).rejects.toThrow('NEXT_REDIRECT:/autodidacta')
  })
})
