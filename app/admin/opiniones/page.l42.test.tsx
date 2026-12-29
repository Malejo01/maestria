// @vitest-environment jsdom
/** L42 · C543 (una palabra larga no rompe la página), C546 (dos regiones no se llaman igual) y C551 (de a 20; la materia queda fija). */
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ cuantos: 45 }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => ({ email: 'a@x' }) }))
vi.mock('@/lib/opiniones-server', () => ({
  leerOpiniones: async () =>
    Array.from({ length: m.cuantos }, (_, i) => ({ materia: 'Materia ficticia', momento: 'segunda_practica', puntaje: 4, recomendaria: 'si', comentario: `Comentario ${i + 1}`, cerrada: false, fecha: '2026-12-01T10:00:00Z', alumno: null, alumnoId: `a-${i}`, materiaId: 1 })),
}))
vi.mock('@/lib/progreso-compartido-server', () => ({ decideNombreConsentido: async () => () => false }))
vi.mock('next/navigation', () => ({ notFound: vi.fn() }))

import Pagina from './page'
import { etiquetaDeTabla, OPINIONES_ADMIN as T } from '@/lib/textos'

afterEach(() => {
  cleanup()
  m.cuantos = 45
})

const comentarios = () => screen.queryAllByText(/^Comentario \d+$/)

describe('L42 · /admin/opiniones', () => {
  it('C543 · el comentario corta las palabras largas y su tarjeta se puede achicar', async () => {
    render(await Pagina())
    const texto = screen.getByText('Comentario 1')
    expect(texto.className).toContain('[overflow-wrap:anywhere]')
    expect(texto.closest('li')!.className).toContain('min-w-0')
  })

  it('C546 · la región de la tabla no se llama como su sección', async () => {
    render(await Pagina())
    expect(screen.getAllByRole('region', { name: T.porMateria })).toHaveLength(1)
    expect(screen.getByRole('region', { name: etiquetaDeTabla(T.porMateria) }).querySelector('table')).not.toBeNull()
  })

  it('C551 · la primera columna (la materia) queda fija', async () => {
    render(await Pagina())
    expect(screen.getByRole('region', { name: etiquetaDeTabla(T.porMateria) }).className).toContain('[&_tr>:first-child]:sticky')
  })

  it('C551 · 20 comentarios, «Ver más comentarios» suma 20 y el foco va al primero nuevo; al final no queda botón', async () => {
    render(await Pagina())
    expect(comentarios()).toHaveLength(20)
    await userEvent.click(screen.getByRole('button', { name: T.verMas }))
    expect(comentarios()).toHaveLength(40)
    expect(document.activeElement).toBe(screen.getByText('Comentario 21').closest('li'))
    await userEvent.click(screen.getByRole('button', { name: T.verMas }))
    expect(comentarios()).toHaveLength(45)
    expect(screen.queryByRole('button', { name: T.verMas })).toBeNull()
  })

  it('C551 · con 20 o menos no hay botón', async () => {
    m.cuantos = 20
    render(await Pagina())
    expect(comentarios()).toHaveLength(20)
    expect(screen.queryByRole('button', { name: T.verMas })).toBeNull()
  })
})
