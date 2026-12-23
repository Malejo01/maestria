import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ cookie: vi.fn(), guest: vi.fn(), leerPortal: vi.fn(), getViewer: vi.fn(), materias: vi.fn(), pedidas: vi.fn(), repaso: vi.fn(), notFound: vi.fn(() => { throw new Error('NEXT_NOT_FOUND') }) }))
vi.mock('@/lib/portal-institucion-server', () => ({ leerPortal: m.leerPortal, materiasDelViewerEnElPortal: m.materias, pedidasYaPublicadas: m.pedidas }))
const captura = vi.hoisted(() => vi.fn())
vi.mock('@/lib/observability', () => ({ captureRouteFailure: captura }))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.getViewer }))
vi.mock('@/lib/repaso-server', () => ({ cuantasParaRepasar: m.repaso }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: m.cookie }) }))
vi.mock('@/lib/guest-session', () => ({ GUEST_COOKIE_NAME: 'g', verifyGuestToken: m.guest }))
vi.mock('@/components/portal/traspaso-del-portal', () => ({ TraspasoDelPortal: () => null }))
vi.mock('@/components/portal/recuperado-del-portal', () => ({ RecuperadoDelPortal: () => null }))
vi.mock('next/navigation', () => ({ notFound: m.notFound }))
vi.mock('@/components/portal/portada', () => ({ Portada: () => null }))

import Pagina from './page'

const portal = { id: 1, slug: 'instituto-demo', nombre: 'Instituto Demo', descripcion: '', carreras: [], materias: 0 }
const props = { params: Promise.resolve({ slug: 'instituto-demo' }), searchParams: Promise.resolve({}) }

beforeEach(() => {
  Object.values(m).forEach((f) => f.mockClear())
  m.leerPortal.mockResolvedValue(portal)
  m.getViewer.mockResolvedValue(null)
  m.materias.mockResolvedValue([])
  m.pedidas.mockResolvedValue([])
  captura.mockClear()
  m.cookie.mockReturnValue(undefined)
  m.guest.mockResolvedValue(null)
})

describe('/i/[slug]', () => {
  it('DC1 (T+): las pedidas se piden antes de que se resuelvan las materias (corren en paralelo)', async () => {
    m.getViewer.mockResolvedValue({ id: 'guest_1', isGuest: true, displayName: 'Ana' })
    let resolverMaterias: (v: unknown[]) => void = () => {}
    m.materias.mockReturnValue(new Promise((r) => (resolverMaterias = r)))
    const pagina = Pagina(props)
    // Se deja correr la página hasta que se detiene esperando las materias (que todavía no se resolvieron).
    for (let i = 0; i < 10; i++) await Promise.resolve()
    expect(m.materias).toHaveBeenCalledTimes(1)
    expect(m.pedidas).toHaveBeenCalledWith('guest_1', 1)
    expect(m.repaso).not.toHaveBeenCalled()
    resolverMaterias([{ id: 5, nombre: 'Álgebra' }])
    await pagina
    expect(m.repaso).toHaveBeenCalledWith('guest_1', ['Álgebra'])
  })


  it('portal apagado o instituto inexistente: la 404 de siempre, sin leer quién mira', async () => {
    m.leerPortal.mockResolvedValue(null)
    await expect(Pagina(props)).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.getViewer).not.toHaveBeenCalled()
  })

  it('sin nadie: la portada sin «Hola»', async () => {
    const el = await Pagina(props)
    expect(el.props).toMatchObject({ portal, quien: null })
  })

  it('BW1: el año y la carrera de la URL bajan a la portada; lo que no es texto, no', async () => {
    const el = await Pagina({ ...props, searchParams: Promise.resolve({ anio: '2', carrera: ['x', 'y'] }) })
    expect(el.props.paso).toEqual({ carrera: null, anio: '2' })
  })

  it('con un invitado: pasa su nombre y que es invitado', async () => {
    m.getViewer.mockResolvedValue({ id: 'guest_1', isGuest: true, displayName: 'Ana' })
    const el = await Pagina(props)
    expect(el.props.quien).toEqual({ nombre: 'Ana', esInvitado: true })
  })

  it('BY5: con un viewer lee SUS materias de ESTE instituto y se las pasa; sin nadie no consulta', async () => {
    m.getViewer.mockResolvedValue({ id: 'guest_1', isGuest: true, displayName: 'Ana' })
    m.materias.mockResolvedValue([{ id: 5, nombre: 'Álgebra' }])
    const el = await Pagina(props)
    expect(m.materias).toHaveBeenCalledWith('guest_1', 1)
    expect(el.props.empezadas).toEqual([{ id: 5, nombre: 'Álgebra' }])
    m.materias.mockClear()
    m.getViewer.mockResolvedValue(null)
    await Pagina(props)
    expect(m.materias).not.toHaveBeenCalled()
  })

  it('DB1: con un viewer lee las pedidas ya publicadas de ESTE instituto y las pasa; sin viewer no consulta', async () => {
    expect((await Pagina(props)).props.pedidas).toEqual([])
    expect(m.pedidas).not.toHaveBeenCalled()
    m.getViewer.mockResolvedValue({ id: 'guest_1', isGuest: true, displayName: 'Ana' })
    m.pedidas.mockResolvedValue(['algebra-2'])
    const el = await Pagina(props)
    expect(m.pedidas).toHaveBeenCalledWith('guest_1', 1)
    expect(el.props.pedidas).toEqual(['algebra-2'])
  })

  it('DB1: si falla la lectura, la portada sale igual y la falla se reporta', async () => {
    m.getViewer.mockResolvedValue({ id: 'guest_1', isGuest: true, displayName: 'Ana' })
    m.pedidas.mockRejectedValue(new Error('caída'))
    const el = await Pagina(props)
    expect(el.props.pedidas).toEqual([])
    expect(captura).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ operation: 'pedidas-ya-publicadas' }))
  })

  it('CW4: sin viewer o sin materias empezadas no lee el repaso', async () => {
    await Pagina(props)
    m.getViewer.mockResolvedValue({ id: 'guest_1', isGuest: true, displayName: 'Ana' })
    await Pagina(props)
    expect(m.repaso).not.toHaveBeenCalled()
  })

  it('CW4: con materias empezadas pasa los conteos por nombre; si falla, la portada sale igual', async () => {
    m.getViewer.mockResolvedValue({ id: 'guest_1', isGuest: true, displayName: 'Ana' })
    m.materias.mockResolvedValue([{ id: 5, nombre: 'Álgebra' }])
    m.repaso.mockResolvedValue(new Map([['Álgebra', 2]]))
    const el = await Pagina(props)
    expect(m.repaso).toHaveBeenCalledWith('guest_1', ['Álgebra'])
    expect(el.props.repasar).toEqual({ 'Álgebra': 2 })
    m.repaso.mockRejectedValue(new Error('caída'))
    const sin = await Pagina(props)
    expect(sin.props.repasar).toEqual({})
    expect(sin.props.empezadas).toEqual([{ id: 5, nombre: 'Álgebra' }])
  })

  it('CX6: la línea «recuperado» se monta siempre para una cuenta, y nunca para un invitado ni sin sesión', async () => {
    expect((await Pagina(props)).props.recuperado).toBeNull()
    m.getViewer.mockResolvedValue({ id: 'guest_1', isGuest: true, displayName: 'Ana' })
    expect((await Pagina(props)).props.recuperado).toBeNull()
    m.getViewer.mockResolvedValue({ id: 'cuenta_1', isGuest: false, displayName: 'Ana' })
    const el = await Pagina(props)
    expect((el.props.recuperado as { type: { name?: string } }).type.name).toBe('RecuperadoDelPortal')
  })

  describe('CX1 · traspaso pendiente', () => {
    const cuenta = { id: 'cuenta_1', isGuest: false, displayName: 'Ana' }
    it('sin viewer o con un invitado: no lee la cookie ni monta el traspaso', async () => {
      const sin = await Pagina(props)
      m.getViewer.mockResolvedValue({ id: 'guest_1', isGuest: true, displayName: 'Ana' })
      const inv = await Pagina(props)
      expect(m.cookie).not.toHaveBeenCalled()
      expect(m.guest).not.toHaveBeenCalled()
      expect(sin.type).not.toBe(Symbol.for('react.fragment'))
      expect(inv.props.portal).toEqual(portal)
      expect(sin.props.traspaso).toBeNull()
    })
    it('una cuenta con la cookie de otro invitado monta el traspaso, dentro de la portada (DC2: ya no va antes)', async () => {
      m.getViewer.mockResolvedValue(cuenta)
      m.cookie.mockReturnValue({ value: 'token' })
      m.guest.mockResolvedValue('guest_1')
      const el = await Pagina(props)
      expect(el.type).not.toBe(Symbol.for('react.fragment'))
      expect((el.type as { name?: string }).name).toBe('Portada')
      expect(el.props).toMatchObject({ portal })
      expect((el.props.traspaso as { type: { name?: string } }).type.name).toBe('TraspasoDelPortal')
    })
    it('una cuenta sin cookie, o con la cookie de su misma cuenta, no lo monta', async () => {
      m.getViewer.mockResolvedValue(cuenta)
      const sinCookie = await Pagina(props)
      expect(sinCookie.props.portal).toEqual(portal)
      m.guest.mockResolvedValue('cuenta_1')
      const misma = await Pagina(props)
      expect(misma.props.portal).toEqual(portal)
    })
  })
})
