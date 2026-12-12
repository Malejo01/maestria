// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { AccuracyBar } from '@/components/classroom-report-parts'
import { TarjetaDeEjemplo } from '@/components/profes/tarjeta-de-ejemplo'
import { ETIQUETAS_ACCESIBLES } from '@/lib/textos'

afterEach(cleanup)

describe('LS459 · el lector de pantalla obtiene el valor de las barras', () => {
  it('la barra de aciertos del reporte es un medidor con valor y nombre', () => {
    render(<AccuracyBar accuracy={0.72} />)
    const barra = screen.getByRole('meter')
    expect(barra.getAttribute('aria-valuenow')).toBe('72')
    expect(barra.getAttribute('aria-valuemin')).toBe('0')
    expect(barra.getAttribute('aria-valuemax')).toBe('100')
    expect(barra.getAttribute('aria-label')).toBe(ETIQUETAS_ACCESIBLES.aciertos(72))
  })

  it('cada tema de la ficha de ejemplo tiene su medidor con el nivel escrito (no solo color)', () => {
    const { container } = render(<TarjetaDeEjemplo />)
    const medidores = screen.getAllByRole('meter')
    expect(medidores.length).toBeGreaterThan(0)
    for (const m of medidores) {
      expect(m.getAttribute('aria-valuenow')).not.toBeNull()
      expect((m.getAttribute('aria-label') ?? '').length).toBeGreaterThan(5)
    }
    // El nivel («Bien», «Regular», «Flojo») está también como texto en cada fila.
    for (const fila of container.querySelectorAll('[data-nivel]')) {
      expect((fila.textContent ?? '').replace(/\s+/g, ' ')).toMatch(/\d+ % \S+/)
    }
  })
})
