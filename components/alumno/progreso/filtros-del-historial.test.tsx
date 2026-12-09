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

describe('LS15 · rótulos siempre visibles', () => {
  it('con pocas materias, «Materia» y «Tipo de ejercicio» son texto visible y nombran su grupo', () => {
    mostrar(['A', 'B'])
    for (const rotulo of [MI_PROGRESO.filtros.materia, MI_PROGRESO.filtroModo]) {
      expect(screen.getByText(rotulo)).toBeTruthy()
      expect(screen.getByRole('group', { name: rotulo })).toBeTruthy()
    }
    expect(MI_PROGRESO.filtroModo).toBe('Tipo de ejercicio')
  })
  it('con desplegable, «Tipo de ejercicio» sigue rotulado', () => {
    mostrar(['A', 'B', 'C', 'D', 'E'])
    expect(screen.getByRole('group', { name: MI_PROGRESO.filtroModo })).toBeTruthy()
  })
})
