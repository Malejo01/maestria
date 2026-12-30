// @vitest-environment jsdom
/** ux67 · Entrando con vuelta a /preparar no se habla de «tus tareas» ni del código de un profe. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { IngresoCliente } from './ingreso-cliente'
import { INGRESO } from '@/lib/textos'

let busqueda = ''
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }), useSearchParams: () => new URLSearchParams(busqueda) }))
vi.mock('next-auth/react', () => ({ signIn: vi.fn(), useSession: () => ({ status: 'unauthenticated' }) }))

afterEach(cleanup)
const abrir = (query: string) => {
  busqueda = query
  render(<IngresoCliente conEmail={false} />)
}

describe('/sign-in · vuelta a /preparar', () => {
  it.each(['%2Fpreparar', '%2Fpreparar%3Fcodigo%3DINST-27'])('con callbackUrl=%s habla de la materia', (vuelta) => {
    abrir(`rol=alumno&callbackUrl=${vuelta}`)
    expect(screen.getByText('Con tu cuenta guardamos tu materia y tu avance.')).toBeTruthy()
    expect(screen.queryByText(INGRESO.alumno.tengoCodigo)).toBeNull()
  })
  it('el resto de los alumnos, como antes', () => {
    abrir('rol=alumno&callbackUrl=%2Faulas')
    expect(screen.getByText(INGRESO.alumno.bajada)).toBeTruthy()
    expect(screen.getByText(INGRESO.alumno.tengoCodigo)).toBeTruthy()
  })
})
