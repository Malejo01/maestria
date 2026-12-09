// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { FiltrosDelHistorial } from './filtros-del-historial'
import { MI_PROGRESO } from '@/lib/textos'

afterEach(cleanup)
const mostrar = (materias: string[], alElegir = vi.fn()) =>
  render(<FiltrosDelHistorial materias={['all', ...materias]} materia="all" alElegirMateria={alElegir} modo="all" alElegirModo={() => {}} />)

describe('LS4 · filtro de materias', () => {
  it('con 5 materias o más es un select con etiqueta visible', () => {
    const alElegir = vi.fn()
    mostrar(['A', 'B', 'C', 'D', 'E'], alElegir)
    const select = screen.getByLabelText(MI_PROGRESO.filtros.materia) as HTMLSelectElement
    expect(select.tagName).toBe('SELECT')
    expect(select.options.length).toBe(6)
    fireEvent.change(select, { target: { value: 'C' } })
    expect(alElegir).toHaveBeenCalledWith('C')
  })

  it('con menos de 5 siguen los botones', () => {
    mostrar(['A', 'B', 'C', 'D'])
    expect(screen.queryByRole('combobox', { name: MI_PROGRESO.filtros.materia })).toBeNull()
    expect(screen.getByRole('button', { name: 'A' })).toBeTruthy()
  })
})
