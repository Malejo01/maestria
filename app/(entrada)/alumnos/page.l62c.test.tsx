/** ux67 · /alumnos muestra una pantalla de la app: la de «qué te falta» de «Me preparo solo». */
import { createRequire } from 'node:module'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { ALUMNOS_LANDING as T } from '@/lib/textos'

// En la app `images.unoptimized` deja la ruta tal cual; acá, sin la config, se imita.
vi.mock('next/image', () => ({ default: (p: React.ImgHTMLAttributes<HTMLImageElement>) => <img {...p} alt={p.alt} /> }))
vi.mock('@/components/alumnos/empezar-alumnos', () => ({ EmpezarAlumnos: () => null }))

import { PaginaAlumnos } from '@/components/alumnos/pagina-alumnos'

const html = renderToStaticMarkup(<PaginaAlumnos />)
const img = /<img[^>]*>/.exec(html.slice(html.indexOf('<figure')))?.[0] ?? ''

describe('la captura', () => {
  it('es la de «Me preparo solo», con tres anchos, su texto alternativo, perezosa y con su tamaño', async () => {
    expect(html).toContain('srcSet="/portada/examen-640.webp 640w, /portada/examen-960.webp 960w, /portada/examen.webp 1280w"')
    expect(img).toContain('src="/portada/examen.webp"')
    expect(img).toContain(`alt="${T.captura.alt}"`)
    expect(img).toContain('loading="lazy"')
    // El tamaño declarado es el del archivo, y cada versión chica mide lo que dice su nombre.
    const sharp = createRequire(import.meta.url)('sharp')
    const { width, height } = await sharp('public/portada/examen.webp').metadata()
    expect(img).toContain(`width="${width}"`)
    expect(img).toContain(`height="${height}"`)
    for (const ancho of [640, 960]) expect((await sharp(`public/portada/examen-${ancho}.webp`).metadata()).width).toBe(ancho)
  })

  it('dice que los datos son de ejemplo', () => {
    expect(html).toContain(T.captura.datosDeEjemplo)
  })
})
