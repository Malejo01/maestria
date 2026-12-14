// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SemanaDelFinal } from './semana-del-final'

afterEach(cleanup)

const base = { puedeSimulacro: true, puedePracticar: true, ocupado: false, hayFlojos: true, onSimulacro: () => {}, onRepasarLoFlojo: () => {} }

describe('SemanaDelFinal (BK3)', () => {
  it('con 5 días: «Te faltan 5 días: hoy, simulacro de 20 minutos» y el botón directo', async () => {
    const onSimulacro = vi.fn()
    render(<SemanaDelFinal {...base} dias={5} onSimulacro={onSimulacro} />)
    expect(screen.getByText('Te faltan 5 días: hoy, simulacro de 20 minutos')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Hacer el simulacro de 20 minutos' }))
    expect(onSimulacro).toHaveBeenCalled()
  })

  it('con 1 día, en singular', () => {
    render(<SemanaDelFinal {...base} dias={1} />)
    expect(screen.getByText('Falta 1 día: hoy, simulacro de 20 minutos')).toBeTruthy()
  })

  it('el día del examen: «Hoy es el examen: repasá lo flojo», con el botón de lo flojo', async () => {
    const onRepasar = vi.fn()
    render(<SemanaDelFinal {...base} dias={0} onRepasarLoFlojo={onRepasar} />)
    expect(screen.getByText('Hoy es el examen: repasá lo flojo')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /simulacro/ })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Repasar lo flojo' }))
    expect(onRepasar).toHaveBeenCalled()
  })

  it('sin pase, el botón lleva a practicar lo flojo y se explica', () => {
    render(<SemanaDelFinal {...base} dias={3} puedeSimulacro={false} />)
    expect(screen.getByText('El simulacro viene con el pase. Mientras, practicá lo flojo.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Hacer el simulacro/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Repasar lo flojo' })).toBeTruthy()
  })

  it('fuera de la semana del final, o con el examen pasado, no muestra nada', () => {
    for (const dias of [8, 30, -1, null]) {
      const { container, unmount } = render(<SemanaDelFinal {...base} dias={dias} />)
      expect(container.firstChild).toBeNull()
      unmount()
    }
  })
})
