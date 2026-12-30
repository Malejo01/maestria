/** ux67 · /alumnos muestra una pantalla de la app: la de «qué te falta» de «Me preparo solo». */
import { existsSync, readFileSync } from 'node:fs'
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
  it('es la de «Me preparo solo», con su texto alternativo, perezosa y con su tamaño', () => {
    expect(img).toContain('src="/portada/examen.png"')
    expect(img).toContain(`alt="${T.captura.alt}"`)
    expect(img).toContain('loading="lazy"')
    const archivo = readFileSync('public/portada/examen.png')
    expect(img).toContain(`width="${archivo.readUInt32BE(16)}"`)
    expect(img).toContain(`height="${archivo.readUInt32BE(20)}"`)
    expect(existsSync('public/portada/examen.png')).toBe(true)
  })

  it('dice que los datos son de ejemplo', () => {
    expect(html).toContain(T.captura.datosDeEjemplo)
  })
})
