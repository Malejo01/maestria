// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { GuardarAlVolver, olvidarElCierre } from './guardar-al-volver'
import { PORTAL_VUELTA as T } from '@/lib/textos'

const signIn = vi.fn()
vi.mock('next-auth/react', () => ({ signIn: (...a: unknown[]) => signIn(...a), getProviders: async () => ({ google: {} }) }))

beforeEach(() => {
  signIn.mockClear()
  sessionStorage.clear()
  localStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('GuardarAlVolver', () => {
  it('dice qué se pierde y entra con Google volviendo a la portada', async () => {
    render(<GuardarAlVolver slug="instituto-demo" />)
    expect(screen.getByRole('heading', { level: 2, name: T.titulo })).toBeTruthy()
    expect(screen.getByText(T.detalle)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: T.boton }))
    await waitFor(() => expect(signIn).toHaveBeenCalledWith('google', { callbackUrl: '/i/instituto-demo' }))
    expect(localStorage.length).toBe(1) // el rol elegido
  })

  it('L13.4-c · invita a guardar la materia, sin dar por hecho que ya practicó', () => {
    render(<GuardarAlVolver slug="instituto-demo" />)
    expect(screen.getByRole('heading', { level: 2, name: 'Guardá tu materia' })).toBeTruthy()
    expect(screen.getByText('Por ahora está guardada solo en este navegador. Si borrás los datos o entrás desde otro celular, empezás de cero. Con Google la tenés en cualquier lado.')).toBeTruthy()
  })

  it('«Ahora no» lo cierra y no vuelve en esa visita (aunque se vuelva a montar), pero sí en otro instituto', async () => {
    const { unmount } = render(<GuardarAlVolver slug="instituto-demo" />)
    await userEvent.click(screen.getByRole('button', { name: T.cerrar }))
    expect(screen.queryByText(T.titulo)).toBeNull()
    unmount()
    render(<GuardarAlVolver slug="instituto-demo" />)
    expect(screen.queryByText(T.titulo)).toBeNull()
    cleanup()
    render(<GuardarAlVolver slug="otro" />)
    expect(screen.getByText(T.titulo)).toBeTruthy()
  })

  it('sin almacenamiento igual se cierra', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('lleno')
    })
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado')
    })
    render(<GuardarAlVolver slug="instituto-demo" />)
    await userEvent.click(screen.getByRole('button', { name: T.cerrar }))
    expect(screen.queryByText(T.titulo)).toBeNull()
  })

  it('olvidarElCierre lo vuelve a mostrar (otra persona en la misma compu)', async () => {
    render(<GuardarAlVolver slug="instituto-demo" />)
    await userEvent.click(screen.getByRole('button', { name: T.cerrar }))
    cleanup()
    olvidarElCierre('instituto-demo')
    render(<GuardarAlVolver slug="instituto-demo" />)
    expect(screen.getByText(T.titulo)).toBeTruthy()
  })
})
