/** ux68 · La captura de «Me preparo solo» en la portada: tres anchos. */
import { existsSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { PORTADA } from '@/lib/textos'

vi.mock('@/lib/auth-session', () => ({ getViewer: async () => null }))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))
vi.mock('@/components/entrada/elegir-rol', () => ({ ElegirRol: () => null }))
vi.mock('@/components/entrada/campo-codigo', () => ({ CampoCodigo: () => null }))
vi.mock('@/components/entrada/bienvenida', () => ({ Bienvenida: () => null }))
vi.mock('@/components/sistema/aparecer', () => ({ Aparecer: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }))
// `fill` no es un atributo de <img>: se descarta.
vi.mock('next/image', () => ({ default: ({ fill: _fill, ...p }: React.ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean }) => <img {...p} alt={p.alt} /> }))

import RaizPage from './page'

describe('la portada', () => {
  it('«Me preparo solo» ofrece 640, 960 y 1280, y los tres archivos existen', async () => {
    const html = renderToStaticMarkup(await RaizPage())
    expect(html).toContain('srcSet="/portada/examen-640.webp 640w, /portada/examen-960.webp 960w, /portada/examen.webp 1280w"')
    expect(html).toContain('src="/portada/examen.webp"')
    expect(html).toContain(`alt="${PORTADA.caminos.examen.captura}"`)
    for (const nombre of ['examen-640.webp', 'examen-960.webp', 'examen.webp']) expect(existsSync(`public/portada/${nombre}`), nombre).toBe(true)
    expect(existsSync('public/portada/examen.png')).toBe(false)
    // Las otras dos siguen como estaban, sin <source>.
    expect(html.match(/<source /g)).toHaveLength(1)
  })
})
