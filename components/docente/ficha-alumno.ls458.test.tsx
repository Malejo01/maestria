// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { CARGA_FALLIDA, NO_ENCONTRADA } from '@/lib/textos'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/teacher/alumnos/otro',
}))

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

import { FichaAlumno } from './ficha-alumno'

/**
 * LS458 · Un alumno que no existe y uno de otra docente se ven igual: la 404 de siempre (título, frase, «Ir al inicio»), sin decir
 * «no es tu alumno» (eso confirmaría que existe) ni ofrecer «Reintentar».
 */
describe('FichaAlumno · LS458 · alumno que no existe o no es tuyo', () => {
  it('404: la pantalla «No encontramos esta página» con el link al inicio de la docente', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ error: 'Ese alumno no está en tus grupos.' }), { status: 404 }))
    render(<FichaAlumno userId="otro" />)
    expect(await screen.findByRole('heading', { name: NO_ENCONTRADA.titulo })).toBeTruthy()
    expect(screen.getByText(NO_ENCONTRADA.detalle)).toBeTruthy()
    expect((screen.getByRole('link', { name: NO_ENCONTRADA.irAlInicio }) as HTMLAnchorElement).getAttribute('href')).toBe('/teacher')
    expect(screen.queryByRole('button', { name: CARGA_FALLIDA.reintentar })).toBeNull()
    expect(screen.queryByText(/no está en tus grupos/i)).toBeNull()
  })

  it('un 500 sigue siendo un fallo de lectura con «Reintentar» (no se confunde con «no existe»)', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('{}', { status: 500 }))
    render(<FichaAlumno userId="otro" />)
    expect(await screen.findByRole('button', { name: CARGA_FALLIDA.reintentar })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: NO_ENCONTRADA.titulo })).toBeNull()
  })
})
