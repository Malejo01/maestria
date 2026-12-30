// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { VideoDelReel } from './video-del-reel'

let dispararVisible: (dentro: boolean) => void
const play = vi.fn(() => Promise.resolve())

beforeEach(() => {
  play.mockClear()
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: (e: { isIntersecting: boolean }[]) => void) {
        dispararVisible = (dentro) => cb([{ isIntersecting: dentro }])
      }
      observe() {}
      disconnect() {}
    },
  )
  Object.defineProperty(HTMLMediaElement.prototype, 'play', { configurable: true, value: play })
  Object.defineProperty(HTMLMediaElement.prototype, 'pause', { configurable: true, value: vi.fn() })
  Object.defineProperty(HTMLMediaElement.prototype, 'load', { configurable: true, value: vi.fn() })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function movimientoReducido(reducido: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: reducido && q.includes('reduce'), addEventListener() {}, removeEventListener() {} }))
}

describe('VideoDelReel (AU1)', () => {
  it('no carga nada hasta verse: preload none, sin source, muted y con controles', () => {
    movimientoReducido(false)
    const { container } = render(<VideoDelReel src="/profes/reel.mp4" poster="/profes/reel-poster.webp" etiqueta="Mirá" />)
    const v = container.querySelector('video')!
    expect(v.getAttribute('preload')).toBe('none')
    expect(v.hasAttribute('controls')).toBe(true)
    expect(v.muted).toBe(true)
    expect(v.hasAttribute('poster')).toBe(false) // L60-2: se pide al acercarse (l60b.test.tsx)
    expect(container.querySelector('source')).toBeNull()
    expect(play).not.toHaveBeenCalled()
  })

  it('al entrar en pantalla pone el source y se reproduce', () => {
    movimientoReducido(false)
    const { container } = render(<VideoDelReel src="/profes/reel.mp4" poster="/p.webp" etiqueta="Mirá" />)
    act(() => dispararVisible(true))
    expect(container.querySelector('source')?.getAttribute('src')).toBe('/profes/reel.mp4')
    expect(play).toHaveBeenCalledTimes(1)
  })

  it('con movimiento reducido carga al verse pero no se autorreproduce', () => {
    movimientoReducido(true)
    const { container } = render(<VideoDelReel src="/profes/reel.mp4" poster="/p.webp" etiqueta="Mirá" />)
    act(() => dispararVisible(true))
    expect(container.querySelector('source')).not.toBeNull()
    expect(play).not.toHaveBeenCalled()
  })
})
