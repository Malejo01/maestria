// @vitest-environment jsdom
/** L70-3 · El título de la tarjeta de ejemplo es un encabezado; el nombre de la alumna de ejemplo, no. */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

import { TarjetaDeEjemplo } from './tarjeta-de-ejemplo'
import { PROFES } from '@/lib/textos'

afterEach(cleanup)

describe('TarjetaDeEjemplo · encabezados', () => {
  it('h2 es el título de la tarjeta (solo para lectores) y el nombre es un párrafo que se ve igual', () => {
    render(<TarjetaDeEjemplo />)
    const h2 = screen.getByRole('heading', { level: 2 })
    expect(h2.textContent).toBe(PROFES.ejemplo.titulo)
    expect(h2.className).toContain('sr-only')
    const nombre = screen.getByText(PROFES.ejemplo.alumno)
    expect(nombre.tagName).toBe('P')
    expect(nombre.className).toBe('cuerpo font-bold text-texto')
    expect(screen.getByRole('region', { name: PROFES.ejemplo.titulo })).toBeTruthy()
  })
})
