// @vitest-environment jsdom
/**
 * L58 · C687 (revisión) — Con materias propias la barra ya no lleva a /practicar: queda un enlace suave al pie de la lista y de la
 * materia (con una sola materia se llega directo a ella). Si hay una práctica suelta a medias, lo dice.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const m = vi.hoisted(() => ({ borrador: null as unknown, valido: true }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'alu-1' } } }) }))
vi.mock('@/lib/borrador-cuestionario', () => ({ almacenDelNavegador: () => ({}), cargarBorrador: () => m.borrador, evaluarBorrador: () => ({ valido: m.valido }) }))

import { PracticarSinPrograma } from './practicar-sin-programa'

beforeEach(() => {
  m.borrador = null
  m.valido = true
})
afterEach(cleanup)

const enlace = () => screen.getByRole('link') as HTMLAnchorElement

describe('C687 · «Practicar sin un programa»', () => {
  it('lleva a /practicar', () => {
    render(<PracticarSinPrograma />)
    expect(enlace().textContent).toBe('Practicar sin un programa')
    expect(enlace().getAttribute('href')).toBe('/practicar')
  })

  it('con una práctica suelta a medias: «Seguir la práctica que dejaste»', () => {
    m.borrador = { config: {} }
    render(<PracticarSinPrograma />)
    expect(enlace().textContent).toBe('Seguir la práctica que dejaste')
    expect(enlace().getAttribute('href')).toBe('/practicar')
  })

  it.each([
    ['vencida', { config: {} }, false],
    ['de una materia (se sigue en la materia)', { config: { autodidacta: { programId: 1 } } }, true],
  ])('%s: no cuenta', (_c, borrador, valido) => {
    m.borrador = borrador
    m.valido = valido
    render(<PracticarSinPrograma />)
    expect(enlace().textContent).toBe('Practicar sin un programa')
  })
})
