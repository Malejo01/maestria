// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CargandoConNombre } from '@/components/sistema/cargando'
import { EsqueletoDePantalla } from '@/components/sistema/esqueleto'

describe('LS368 · cargas con nombre', () => {
  it('el girador con nombre: región de estado que dice qué carga (el texto solo para el lector, o a la vista)', () => {
    const { rerender } = render(<CargandoConNombre etiqueta="Cargando tu progreso…" />)
    const region = screen.getByRole('status')
    expect(region.textContent).toContain('Cargando tu progreso…')
    expect(region.getAttribute('aria-busy')).toBe('true')
    expect(screen.getByText('Cargando tu progreso…').className).toContain('sr-only')
    rerender(<CargandoConNombre etiqueta="Calculando…" visible />)
    expect(screen.getByText('Calculando…').className).not.toContain('sr-only')
  })

  it('el esqueleto de pantalla: una sola región con la etiqueta y las tarjetas que se piden, sin texto de las cajas', () => {
    const { container } = render(<EsqueletoDePantalla etiqueta="Cargando el grupo…" tarjetas={2} />)
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('status').textContent).toContain('Cargando el grupo…')
    expect(container.querySelectorAll('.min-h-\\[5\\.5rem\\]')).toHaveLength(2)
  })
})
