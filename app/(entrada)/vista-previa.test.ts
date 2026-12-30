import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

/**
 * L66 · Una página que define su `openGraph` pisa el de la raíz, imagen incluida: o declara `images` o tiene su
 * `opengraph-image.tsx` al lado. Sin eso el link se comparte sin vista previa.
 */
vi.mock('@/lib/imagen-compartir', () => ({ imagenParaCompartir: (textos: unknown) => textos }))

const RAIZ = join(process.cwd(), 'app')
const paginas = (dir: string): string[] =>
  readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) return paginas(ruta)
    return nombre === 'page.tsx' ? [ruta] : []
  })

const conOpenGraph = paginas(RAIZ).filter((ruta) => /\bopenGraph:/.test(readFileSync(ruta, 'utf8')))

describe('vista previa de las páginas con openGraph propio', () => {
  it('cada una declara imagen o la tiene en su carpeta', () => {
    expect(conOpenGraph.length).toBeGreaterThan(4)
    const sinImagen = conOpenGraph
      .filter((ruta) => !/\bimages\b/.test(readFileSync(ruta, 'utf8')) && !existsSync(join(dirname(ruta), 'opengraph-image.tsx')))
      .map((ruta) => relative(RAIZ, ruta).replace(/\\/g, '/'))
    expect(sinImagen).toEqual([])
  })

  it.each(['alumnos', 'institutos', 'cursos'])('/%s usa la imagen de la portada, sin textos nuevos', async (ruta) => {
    const propia = await import(`./${ruta}/opengraph-image.tsx`)
    const raiz = await import('@/app/opengraph-image')
    expect([propia.default(), propia.alt, propia.size, propia.contentType, propia.runtime]).toEqual([raiz.default(), raiz.alt, raiz.size, raiz.contentType, raiz.runtime])
  })
})
