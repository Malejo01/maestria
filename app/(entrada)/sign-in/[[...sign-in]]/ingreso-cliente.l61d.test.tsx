// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IngresoCliente } from './ingreso-cliente'
import { vieneDePreparar, recordarVieneDePreparar } from '@/lib/codigo-del-link'
import { INGRESO } from '@/lib/textos'

/** L61-2 · Desde /alumnos se entra por acá con vuelta a /preparar: la bienvenida tiene que ser la de quien prepara un examen. */
let busqueda = ''
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(busqueda),
}))
vi.mock('next-auth/react', () => ({ signIn: vi.fn(), useSession: () => ({ status: 'unauthenticated' }) }))
vi.mock('@/lib/hay-conexion-para-entrar', () => ({ hayConexionParaEntrar: async () => true }))

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

const tocarGoogle = async (query: string) => {
  busqueda = query
  render(<IngresoCliente conEmail={false} />)
  await userEvent.click(screen.getByRole('button', { name: INGRESO.conGoogle }))
}

describe('/sign-in · vuelta a /preparar', () => {
  it('deja la marca', async () => {
    await tocarGoogle('rol=alumno&callbackUrl=%2Fpreparar')
    expect(vieneDePreparar(window.localStorage)).toBe(true)
  })
  it('con otro destino la borra, como siempre', async () => {
    recordarVieneDePreparar(window.localStorage)
    await tocarGoogle('rol=alumno&callbackUrl=%2Fpracticar')
    expect(vieneDePreparar(window.localStorage)).toBe(false)
  })
})
