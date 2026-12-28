// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SugerenciaDelDocente } from './sugerencia-del-docente'

afterEach(cleanup)

describe('SugerenciaDelDocente (CI3)', () => {
  it('dice quién sugiere qué, con la nota de lo que ve la docente', () => {
    render(<SugerenciaDelDocente docente="Ana Docente" temas={['Límites', 'Derivadas']} alPracticar={vi.fn()} />)
    expect(screen.getByText('Ana Docente sugiere practicar: Límites · Derivadas.')).toBeTruthy()
    expect(screen.getByText('Tu docente solo ve lo que compartís con la casilla de abajo.')).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Sugerencia de tu docente' })).toBeTruthy()
  })
  it('«Practicar estos temas» pide esos temas', async () => {
    const alPracticar = vi.fn()
    render(<SugerenciaDelDocente docente="Ana" temas={['Límites', 'Derivadas']} alPracticar={alPracticar} />)
    await userEvent.click(screen.getByRole('button', { name: 'Practicar estos temas' }))
    expect(alPracticar).toHaveBeenCalledWith(['Límites', 'Derivadas'])
  })
  it('sin poder practicar, el botón queda apagado y lo dice', () => {
    render(<SugerenciaDelDocente docente="Ana" temas={['Límites']} />)
    expect((screen.getByRole('button', { name: 'Practicar estos temas' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('Ahora no podés pedir otra práctica.')).toBeTruthy()
  })
  it('sin temas no dibuja nada', () => {
    const { container } = render(<SugerenciaDelDocente docente="Ana" temas={[]} />)
    expect(container.innerHTML).toBe('')
  })
  it('no dice cuántas la ven ni quién la practicó', () => {
    const { container } = render(<SugerenciaDelDocente docente="Ana" temas={['Límites']} alPracticar={vi.fn()} />)
    expect(container.textContent).not.toMatch(/\d+ (alumn|compa|lo ven)|practicaron|ya lo practic/i)
  })

  it('CI6b · sin diagnóstico «Practicar estos temas» es secundario; con diagnóstico, principal', () => {
    const { rerender } = render(<SugerenciaDelDocente docente="Ana" temas={['Límites']} alPracticar={vi.fn()} hizoDiagnostico={false} />)
    const sec = screen.getByRole('button', { name: 'Practicar estos temas' }).className
    rerender(<SugerenciaDelDocente docente="Ana" temas={['Límites']} alPracticar={vi.fn()} hizoDiagnostico />)
    const pri = screen.getByRole('button', { name: 'Practicar estos temas' }).className
    expect(pri).toContain('bg-accion ')
    expect(sec).not.toContain('bg-accion ')
    expect(sec).toContain('border-borde-control')
  })
  it('L22-b (C421) · con `secundario`, «Practicar estos temas» es secundario aunque haya diagnóstico', () => {
    render(<SugerenciaDelDocente docente="Ana" temas={['Límites']} alPracticar={vi.fn()} hizoDiagnostico secundario />)
    const boton = screen.getByRole('button', { name: 'Practicar estos temas' })
    expect(boton.className).not.toContain('bg-accion ')
    expect(boton.className).toContain('border-borde-control')
  })
  it('CI6b · sin pase dice que cuenta como una gratis; con pase, o sin poder practicar, no', () => {
    const { rerender } = render(<SugerenciaDelDocente docente="Ana" temas={['Límites']} alPracticar={vi.fn()} tienePase={false} />)
    expect(screen.getByText('Cuenta como una de tus prácticas gratis.')).toBeTruthy()
    rerender(<SugerenciaDelDocente docente="Ana" temas={['Límites']} alPracticar={vi.fn()} tienePase />)
    expect(screen.queryByText('Cuenta como una de tus prácticas gratis.')).toBeNull()
    rerender(<SugerenciaDelDocente docente="Ana" temas={['Límites']} tienePase={false} />)
    expect(screen.queryByText('Cuenta como una de tus prácticas gratis.')).toBeNull()
  })
})
