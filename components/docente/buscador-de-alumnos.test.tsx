// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { BuscadorDeAlumnos } from './buscador-de-alumnos'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

const alumnos = [
  { clave: 'a', userId: 'u1', pendiente: null, nombre: 'Ana Pérez' },
  { clave: 'b', userId: 'u2', pendiente: null, nombre: 'Beto Gómez' },
]

afterEach(() => {
  cleanup()
  window.history.replaceState({}, '', '/')
})

describe('LS4 · el buscador de la lista lee ?buscar=', () => {
  it('abre con el texto puesto y los resultados', () => {
    window.history.replaceState({}, '', '/teacher?seccion=alumnos&buscar=ana')
    render(<BuscadorDeAlumnos alumnos={alumnos} />)
    expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('ana')
    expect(screen.getByText('Ana Pérez')).toBeTruthy()
  })
  it('sin el parámetro, el campo arranca vacío', () => {
    render(<BuscadorDeAlumnos alumnos={alumnos} />)
    expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('')
  })
})

describe('LS477 · Escape en el buscador de alumnos', () => {
  it('cierra la lista sin sacar el foco del campo; un segundo Escape borra lo escrito', async () => {
    const { default: userEvent } = await import('@testing-library/user-event')
    const usuario = userEvent.setup({ delay: null })
    render(<BuscadorDeAlumnos alumnos={alumnos} />)
    const campo = screen.getByRole('combobox') as HTMLInputElement
    await usuario.click(campo)
    await usuario.keyboard('an')
    expect(campo.getAttribute('aria-expanded')).toBe('true')
    await usuario.keyboard('{Escape}')
    expect(campo.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(campo)
    expect(campo.value).toBe('an')
    await usuario.keyboard('{Escape}')
    expect(campo.value).toBe('')
    expect(document.activeElement).toBe(campo)
  })
})
