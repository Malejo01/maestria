// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { OrigenDelTema } from './origen-del-tema'
import { ORIGEN_DEL_TEMA as T } from '@/lib/textos'

// jsdom no implementa `window.scrollTo` y avisa «Not implemented»; nada de lo que se afirma acá depende de él.
beforeEach(() => {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
})
afterEach(cleanup)

const origen = { tareas: 3, practicas: 12, fechas: ['2026-11-02', '2026-11-05', '2026-11-20', '2026-11-28'] }

describe('OrigenDelTema (AO3)', () => {
  it('cerrado: botón con aria-expanded=false y sin el detalle', () => {
    render(<OrigenDelTema origen={origen} estado="Flojo"><span>Fracciones</span></OrigenDelTema>)
    const boton = screen.getByRole('button', { name: T.boton('Flojo') })
    expect(boton.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText('3 tareas, 12 prácticas')).toBeNull()
  })
  it('al tocarlo muestra «3 tareas, 12 prácticas» y primera y última fecha', async () => {
    render(<OrigenDelTema origen={origen} estado="Flojo"><span>Fracciones</span></OrigenDelTema>)
    const boton = screen.getByRole('button')
    await userEvent.click(boton)
    expect(boton.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('3 tareas, 12 prácticas')).toBeTruthy()
    expect(screen.getByText('Del 2 nov al 28 nov')).toBeTruthy()
  })
  it('con teclado (Enter) y plurales en singular', async () => {
    render(<OrigenDelTema origen={{ tareas: 1, practicas: 1, fechas: ['2026-11-02'] }} estado="Dominado"><span>X</span></OrigenDelTema>)
    screen.getByRole('button').focus()
    await userEvent.keyboard('{Enter}')
    expect(screen.getByText('1 tarea, 1 práctica')).toBeTruthy()
    expect(screen.getByText('Fechas: 2 nov')).toBeTruthy()
  })
  it('AO7 · siempre los dos números, y la explicación larga va plegada en «Cómo se cuenta»', async () => {
    render(<OrigenDelTema origen={{ tareas: 0, practicas: 2, fechas: [] }} estado="Flojo"><span>X</span></OrigenDelTema>)
    await userEvent.click(screen.getByRole('button'))
    expect(screen.getByText('0 tareas, 2 prácticas')).toBeTruthy()
    expect(screen.getByText(T.sinFechas)).toBeTruthy()
    const como = screen.getByText(T.comoSeCuenta)
    expect(como.closest('details')).toBeTruthy()
    expect(como.closest('details')?.hasAttribute('open')).toBe(false)
  })
  it('sin origen dibuja sólo el chip, sin botón', () => {
    render(<OrigenDelTema origen={null} estado="Flojo"><span>Chip</span></OrigenDelTema>)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('Chip')).toBeTruthy()
  })
})
