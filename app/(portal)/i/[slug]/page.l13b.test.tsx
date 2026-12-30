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

beforeEach(() => {
  m.memo.clear()
  m.leerPortal.mockReset()
  m.leerPortal.mockResolvedValue(portal)
})

describe('/i/[slug] · metadatos (C338)', () => {
  it('lleva el instituto en title y og:title; la vista previa le habla al alumno y la imagen es la de la carpeta', async () => {
    const md = await generateMetadata(props)
    const titulo = PORTAL_VUELTA.metaTitulo('Instituto Demo')
    const descripcion = PORTAL_VUELTA.metaDescripcion('Instituto Demo')
    expect(md.title).toBe(titulo)
    expect(md.description).toBe(descripcion)
    expect(md.openGraph).toMatchObject({ title: titulo, description: PORTAL_VUELTA.ogBajada, url: '/i/instituto-demo' })
    expect(md.twitter).toMatchObject({ title: titulo, description: PORTAL_VUELTA.ogBajada })
    // Sin `images` propias: las ponen opengraph-image.tsx y twitter-image.tsx de i/[slug].
    expect(md.openGraph).not.toHaveProperty('images')
    expect(md.twitter).not.toHaveProperty('images')
    expect(JSON.stringify(md)).not.toMatch(/gratis/i)
    expect(md.robots).toBeUndefined()
  })

  it('con descripción propia del instituto, usa esa', async () => {
    m.leerPortal.mockResolvedValue({ ...portal, descripcion: '  Profesorados de ejemplo.  ' })
    const md = await generateMetadata(props)
    expect(md.description).toBe('Profesorados de ejemplo.')
    expect(md.openGraph?.description).toBe(PORTAL_VUELTA.ogBajada)
  })

  it('404, portal apagado o lectura caída: el título de siempre y nada más', async () => {
    m.leerPortal.mockResolvedValue(null)
    expect(await generateMetadata(props)).toEqual({ title: TITULOS.portal })
    m.memo.clear()
    m.leerPortal.mockRejectedValue(new Error('caída'))
    expect(await generateMetadata(props)).toEqual({ title: TITULOS.portal })
  })

  it('metadatos y página leen el portal una sola vez por pedido', async () => {
    await generateMetadata(props)
    await Pagina(props)
    expect(m.leerPortal).toHaveBeenCalledTimes(1)
  })
})
