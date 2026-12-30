// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { PaginaProfes } from './pagina-profes'
import { COMPARTIR, PROFES as T } from '@/lib/textos'

/** L60-5 · Un solo llamado, arriba y al final, y nada que la app no haga. */
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams('utm_source=meta') }))
vi.mock('@/components/profes/hay-video', () => ({ hayVideo: () => false }))

afterEach(cleanup)

describe.each([null, 'a1', 'a2', 'a3'] as const)('L60-5 · %s', (angulo) => {
  it('el mismo botón dos veces, el último al final, y sin «Ver precios»', () => {
    const { container } = render(<PaginaProfes angulo={angulo} />)
    const botones = [...container.querySelectorAll('[data-empezar-profes]')]
    expect(botones).toHaveLength(2)
    expect(new Set(botones.map((b) => `${b.textContent} ${b.getAttribute('href')}`)).size).toBe(1)
    expect(botones[0].getAttribute('href')).toContain('utm_source=meta')
    const video = screen.getByText(T.videoDetalle)
    expect(video.compareDocumentPosition(botones[1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(container.querySelector('a[href^="/precios"]')).toBeNull()
    expect(container.textContent).not.toMatch(/Nada le llega|antes de que le llegue|nunca la respuesta|en un clic/)
  })
})

/** Medido a 390×844 y 1280×800: ninguna captura entra en la primera pantalla (el LCP es texto). Con prioridad le quitarían red. */
describe.each([null, 'a1', 'a2', 'a3'] as const)('LCP · %s', (angulo) => {
  it('las tres capturas van lazy y sin prioridad', () => {
    const { container } = render(<PaginaProfes angulo={angulo} />)
    const capturas = [...container.querySelectorAll('[data-captura-profes]')]
    expect(capturas).toHaveLength(3)
    for (const c of capturas) {
      expect(c.getAttribute('loading')).toBe('lazy')
      expect(c.getAttribute('fetchpriority')).not.toBe('high')
    }
  })
})

describe('L60-5 · lo que se comparte', () => {
  it('sin la promesa vieja', () => {
    for (const texto of [T.descripcion, COMPARTIR.profes.bajada]) {
      expect(texto).toContain('las tareas salen solo con tu OK')
      expect(texto).not.toMatch(/nada le llega/i)
    }
  })
})
