import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ leerPortal: vi.fn(), getViewer: vi.fn(), materias: vi.fn(), repaso: vi.fn(), notFound: vi.fn(() => { throw new Error('NEXT_NOT_FOUND') }) }))
vi.mock('@/lib/portal-institucion-server', () => ({ leerPortal: m.leerPortal, materiasDelViewerEnElPortal: m.materias }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.getViewer }))
vi.mock('@/lib/repaso-server', () => ({ cuantasParaRepasar: m.repaso }))
vi.mock('next/navigation', () => ({ notFound: m.notFound }))
vi.mock('@/components/portal/portada', () => ({ Portada: () => null }))

import Pagina from './page'

const portal = { id: 1, slug: 'instituto-demo', nombre: 'Instituto Demo', descripcion: '', carreras: [], materias: 0 }
const props = { params: Promise.resolve({ slug: 'instituto-demo' }) }

beforeEach(() => {
  Object.values(m).forEach((f) => f.mockClear())
  m.leerPortal.mockResolvedValue(portal)
  m.getViewer.mockResolvedValue(null)
  m.materias.mockResolvedValue([])
})

describe('/i/[slug]', () => {
  it('portal apagado o instituto inexistente: la 404 de siempre, sin leer quién mira', async () => {
    m.leerPortal.mockResolvedValue(null)
    await expect(Pagina(props)).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.getViewer).not.toHaveBeenCalled()
  })

  it('sin nadie: la portada sin «Hola»', async () => {
    const el = await Pagina(props)
    expect(el.props).toMatchObject({ portal, quien: null })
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
})
