// @vitest-environment jsdom
import { existsSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { PaginaProfes } from './pagina-profes'
import { PROFES as T } from '@/lib/textos'

/** L63 (§35) · Lo que la docente necesita saber antes de tocar el botón, y la página en un celular. */
const m = vi.hoisted(() => ({ email: true }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }))
vi.mock('@/components/profes/hay-video', () => ({ hayVideo: () => false }))
vi.mock('@/lib/ingreso-email', () => ({ emailDisponible: () => m.email }))

afterEach(cleanup)

describe('/profes · cómo se entra', () => {
  it.each([
    [true, 'Entrás con Google o con tu email. No pedimos tarjeta.'],
    [false, 'Entrás con tu cuenta de Google. No pedimos tarjeta.'],
  ])('con email disponible %s', (email, linea) => {
    m.email = email
    const { container } = render(<PaginaProfes />)
    const nota = screen.getByText(linea)
    const primero = container.querySelector('[data-empezar-profes]')!
    expect(primero.compareDocumentPosition(nota) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(nota.compareDocumentPosition(screen.getByRole('list', { name: T.titulo(2) })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('/profes · el ejemplo y el celular', () => {
  it('la ficha con nombre ficticio dice que es un ejemplo', () => {
    const { container } = render(<PaginaProfes />)
    const ficha = container.querySelector<HTMLElement>('[data-tarjeta-ejemplo]')!
    expect(within(ficha).getByText('Ejemplo')).toBeTruthy()
  })

  it('a menos de 640 px cada captura es su recorte, y el archivo está', () => {
    const { container } = render(<PaginaProfes />)
    const recortes = [...container.querySelectorAll('img[data-recorte-profes]')]
    expect(recortes).toHaveLength(3)
    for (const r of recortes) {
      expect(r.className).toContain('sm:hidden')
      expect(r.getAttribute('loading')).toBe('lazy')
      expect(Number(r.getAttribute('width'))).toBeGreaterThan(0)
      expect(Number(r.getAttribute('height'))).toBeGreaterThan(0)
      const src = r.getAttribute('src')!
      expect(src).toMatch(/^\/profes\/[a-z-]+-celular\.webp$/)
      expect(existsSync(`public${src}`)).toBe(true)
    }
    for (const p of container.querySelectorAll('picture')) expect(p.className).toBe('hidden sm:block')
  })

  it('el alt del recorte de «Para hoy» no nombra lo que el recorte no muestra', () => {
    const { container } = render(<PaginaProfes />)
    const alt = container.querySelector('img[data-recorte-profes][src*="para-hoy"]')!.getAttribute('alt')!
    expect(alt).toBe(T.pantallas.paraHoy.altCelular)
    expect(alt).not.toMatch(/resumen/i)
    expect(container.querySelector('img[data-captura-profes][src*="para-hoy"]')!.getAttribute('alt')).toBe(T.pantallas.paraHoy.alt)
  })
})
