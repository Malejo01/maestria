// @vitest-environment jsdom
import { statSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'

/** L60-2 · /profes en el celular: el póster se pide al acercarse y las capturas tienen versiones chicas. */
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }))
vi.mock('@/components/publico/pixel-de-meta', () => ({ PixelDeMeta: () => null }))

import { VideoDelReel } from './video-del-reel'
import { PaginaProfes } from './pagina-profes'

let cerca: ((dentro: boolean) => void) | undefined
beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: (e: { isIntersecting: boolean }[]) => void, opciones?: { rootMargin?: string }) {
        if (opciones?.rootMargin) cerca = (dentro) => cb([{ isIntersecting: dentro }])
      }
      observe() {}
      disconnect() {}
    },
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('L60-2 · póster', () => {
  it('no se pide hasta que el video está cerca', () => {
    const { container } = render(<VideoDelReel src="/v.mp4" poster="/p.webp" etiqueta="Mirá" />)
    const video = container.querySelector('video')!
    expect(video.hasAttribute('poster')).toBe(false)
    act(() => cerca!(true))
    expect(video.getAttribute('poster')).toBe('/p.webp')
    expect(container.querySelector('source')).toBeNull()
  })
})

describe('L60-2 · capturas', () => {
  it('cada una ofrece 640, 960 y la de 1280, con los archivos puestos y más livianos', () => {
    const { container } = render(<PaginaProfes />)
    const fuentes = [...container.querySelectorAll('picture > source:not([media])')]
    expect(fuentes).toHaveLength(3)
    for (const fuente of fuentes) {
      expect(fuente.getAttribute('sizes')).toBeTruthy()
      const variantes = fuente.getAttribute('srcset')!.split(', ').map((v) => v.split(' '))
      expect(variantes.map((v) => v[1])).toEqual(['640w', '960w', '1280w'])
      const pesos = variantes.map(([url]) => statSync(`public${url}`).size)
      expect(pesos[0]).toBeLessThan(pesos[2])
      // Sin la config de Next (images.unoptimized) acá el `src` sale por el optimizador: se compara decodificado.
      expect(decodeURIComponent(fuente.parentElement!.querySelector('img')!.getAttribute('src')!)).toContain(variantes[2][0])
    }
  })
})

describe('ux65-c · el llamado de arriba', () => {
  it('va entre la bajada y los tres pasos, y se repite al final', () => {
    const { container } = render(<PaginaProfes />)
    const botones = [...container.querySelectorAll('[data-empezar-profes]')]
    expect(botones).toHaveLength(2)
    const pasos = container.querySelector('ol')!
    expect(botones[0].compareDocumentPosition(pasos) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(pasos.compareDocumentPosition(botones[1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
