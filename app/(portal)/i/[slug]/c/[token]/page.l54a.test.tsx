// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { CURSOS_INSTITUTO as T } from '@/lib/textos'

/** C662 · El link de un curso cerrado, para quien era del curso y para quien nunca entró. */
const m = vi.hoisted(() => ({
  cerradoDelLink: vi.fn(),
  materiaDelCerrado: vi.fn(),
  getViewer: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => true, cursoDelLink: async () => null, cursoAnteriorDe: vi.fn(), materiaEnElCurso: vi.fn() }))
vi.mock('@/lib/curso-cerrado-server', () => ({ cursoCerradoDelLink: m.cerradoDelLink, materiaDelCursoCerrado: m.materiaDelCerrado }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.getViewer }))
vi.mock('next/navigation', () => ({ notFound: m.notFound }))
vi.mock('@/components/portal/sumarse-al-curso', () => ({ SumarseAlCurso: () => null }))

import Pagina from './page'

const props = { params: Promise.resolve({ slug: 'demo', token: 'a'.repeat(43) }) }
beforeEach(() => {
  vi.clearAllMocks()
  m.cerradoDelLink.mockResolvedValue(4)
  m.getViewer.mockResolvedValue({ id: 'alu', isGuest: false })
  m.materiaDelCerrado.mockResolvedValue(70)
})
afterEach(cleanup)

describe('L54 · el link de un curso cerrado', () => {
  it('quien era del curso: se cerró, y su materia', async () => {
    render(await Pagina(props))
    expect(screen.getByRole('heading', { level: 1, name: T.cerrado.titulo })).toBeTruthy()
    expect(screen.getByText(T.cerrado.detalle)).toBeTruthy()
    expect(screen.getByRole('link', { name: T.sumarse.irAMiMateria }).getAttribute('href')).toBe('/autodidacta/70')
    expect(m.materiaDelCerrado).toHaveBeenCalledWith('alu', 4)
  })

  it.each([
    ['nunca entró', { materia: null }],
    ['sin cuenta', { viewer: null }],
    ['invitado', { viewer: { id: 'guest_1', isGuest: true } }],
    ['el link no es de un curso cerrado', { curso: null }],
  ])('%s: la 404 de siempre', async (_, caso: { materia?: null; viewer?: unknown; curso?: null }) => {
    if ('materia' in caso) m.materiaDelCerrado.mockResolvedValue(null)
    if ('viewer' in caso) m.getViewer.mockResolvedValue(caso.viewer)
    if ('curso' in caso) m.cerradoDelLink.mockResolvedValue(null)
    await expect(Pagina(props)).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
