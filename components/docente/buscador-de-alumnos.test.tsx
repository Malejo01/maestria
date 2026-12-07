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
