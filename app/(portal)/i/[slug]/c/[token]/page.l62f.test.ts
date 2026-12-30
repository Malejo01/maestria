import { describe, expect, it, vi } from 'vitest'

/** L62 · La vista previa del link de un curso: imagen propia, y el token no viaja en ningún metadato. */
vi.mock('@/lib/auth-session', () => ({ getViewer: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({}))
vi.mock('@/lib/portal-institucion-server', () => ({ leerPortal: vi.fn(), nombreDelPortal: vi.fn() }))
vi.mock('@/components/portal/sumarse-al-curso', () => ({ SumarseAlCurso: () => null }))

import { generateMetadata } from './page'
import { PORTAL_VUELTA } from '@/lib/textos'

const TOKEN = 'secreto-ficticio-123'

describe('/i/[slug]/c/[token] · metadatos', () => {
  it('la imagen es la del curso (por el slug) y el token no aparece', async () => {
    const md = await generateMetadata({ params: Promise.resolve({ slug: 'instituto-demo', token: TOKEN }) })
    const imagen = expect.objectContaining({ url: '/i/instituto-demo/imagen-del-curso', width: 1200, height: 630 })
    expect(md.openGraph).toMatchObject({ description: PORTAL_VUELTA.ogBajadaDelCurso, images: [imagen] })
    expect(md.twitter).toMatchObject({ description: PORTAL_VUELTA.ogBajadaDelCurso, images: [imagen] })
    expect(JSON.stringify(md)).not.toContain(TOKEN)
    expect(md.referrer).toBe('no-referrer')
    expect(md.robots).toEqual({ index: false, follow: false })
  })
})
