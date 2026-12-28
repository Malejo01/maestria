import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ leerPortal: vi.fn(), memo: new Map<string, unknown>() }))
// Fuera de RSC, `cache` de React no memoiza: se imita el «una vez por pedido» y cada test empieza un pedido nuevo.
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  cache: (fn: (...a: unknown[]) => unknown) => (...a: unknown[]) => {
    const clave = JSON.stringify(a)
    if (!m.memo.has(clave)) m.memo.set(clave, fn(...a))
    return m.memo.get(clave)
  },
}))
vi.mock('@/lib/portal-institucion-server', () => ({ leerPortal: m.leerPortal, materiasDelViewerEnElPortal: vi.fn(async () => []), pedidasYaPublicadas: vi.fn(async () => []) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: vi.fn(async () => null) }))
vi.mock('@/lib/repaso-server', () => ({ cuantasParaRepasar: vi.fn() }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }))
vi.mock('@/lib/guest-session', () => ({ GUEST_COOKIE_NAME: 'g', verifyGuestToken: vi.fn() }))
vi.mock('@/components/portal/traspaso-del-portal', () => ({ TraspasoDelPortal: () => null }))
vi.mock('@/components/portal/recuperado-del-portal', () => ({ RecuperadoDelPortal: () => null }))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND') } }))
vi.mock('@/components/portal/portada', () => ({ Portada: () => null }))

import Pagina, { generateMetadata } from './page'
import { PORTAL_VUELTA, TITULOS } from '@/lib/textos'

const portal = { id: 1, slug: 'instituto-demo', nombre: 'Instituto Demo', descripcion: '', carreras: [], materias: 0 }
const props = { params: Promise.resolve({ slug: 'instituto-demo' }), searchParams: Promise.resolve({}) }
const imagenes = [{ url: '/opengraph-image' }]
const padre = Promise.resolve({ openGraph: { images: imagenes }, twitter: { images: imagenes } }) as never

beforeEach(() => {
  m.memo.clear()
  m.leerPortal.mockReset()
  m.leerPortal.mockResolvedValue(portal)
})

describe('/i/[slug] · metadatos (C338)', () => {
  it('lleva el instituto en title, og:title y las descripciones, con la imagen de siempre', async () => {
    const md = await generateMetadata(props, padre)
    const titulo = PORTAL_VUELTA.metaTitulo('Instituto Demo')
    const descripcion = PORTAL_VUELTA.metaDescripcion('Instituto Demo')
    expect(md.title).toBe(titulo)
    expect(md.description).toBe(descripcion)
    expect(md.openGraph).toMatchObject({ title: titulo, description: descripcion, url: '/i/instituto-demo', images: imagenes })
    expect(md.twitter).toMatchObject({ title: titulo, description: descripcion, images: imagenes })
    expect(JSON.stringify(md)).not.toMatch(/gratis/i)
    expect(md.robots).toBeUndefined()
  })

  it('con descripción propia del instituto, usa esa', async () => {
    m.leerPortal.mockResolvedValue({ ...portal, descripcion: '  Profesorados de ejemplo.  ' })
    const md = await generateMetadata(props, padre)
    expect(md.description).toBe('Profesorados de ejemplo.')
    expect(md.openGraph?.description).toBe('Profesorados de ejemplo.')
  })

  it('404, portal apagado o lectura caída: el título de siempre y nada más', async () => {
    m.leerPortal.mockResolvedValue(null)
    expect(await generateMetadata(props, padre)).toEqual({ title: TITULOS.portal })
    m.memo.clear()
    m.leerPortal.mockRejectedValue(new Error('caída'))
    expect(await generateMetadata(props, padre)).toEqual({ title: TITULOS.portal })
  })

  it('metadatos y página leen el portal una sola vez por pedido', async () => {
    await generateMetadata(props, padre)
    await Pagina(props)
    expect(m.leerPortal).toHaveBeenCalledTimes(1)
  })
})
