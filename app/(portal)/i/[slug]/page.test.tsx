import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ leerPortal: vi.fn(), getViewer: vi.fn(), notFound: vi.fn(() => { throw new Error('NEXT_NOT_FOUND') }) }))
vi.mock('@/lib/portal-institucion-server', () => ({ leerPortal: m.leerPortal }))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.getViewer }))
vi.mock('next/navigation', () => ({ notFound: m.notFound }))
vi.mock('@/components/portal/portada', () => ({ Portada: () => null }))

import Pagina from './page'

const portal = { id: 1, slug: 'instituto-demo', nombre: 'Instituto Demo', descripcion: '', carreras: [], materias: 0 }
const props = { params: Promise.resolve({ slug: 'instituto-demo' }), searchParams: Promise.resolve({}) }

beforeEach(() => {
  Object.values(m).forEach((f) => f.mockClear())
  m.leerPortal.mockResolvedValue(portal)
  m.getViewer.mockResolvedValue(null)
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

  it('BW1: el año y la carrera de la URL bajan a la portada; lo que no es texto, no', async () => {
    const el = await Pagina({ ...props, searchParams: Promise.resolve({ anio: '2', carrera: ['x', 'y'] }) })
    expect(el.props.paso).toEqual({ carrera: null, anio: '2' })
  })

  it('con un invitado: pasa su nombre y que es invitado', async () => {
    m.getViewer.mockResolvedValue({ id: 'guest_1', isGuest: true, displayName: 'Ana' })
    const el = await Pagina(props)
    expect(el.props.quien).toEqual({ nombre: 'Ana', esInvitado: true })
  })
})
