// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { Bienvenida } from './bienvenida'

const m = vi.hoisted(() => ({ recuperar: vi.fn(), perfil: {} as unknown, usuario: { role: null, isOnboarded: false } }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ getSession: async () => ({ user: m.usuario }) }))
vi.mock('@/hooks/use-refrescar-sesion', () => {
  const refrescar = async () => {}
  return { useRefrescarSesion: () => refrescar }
})
vi.mock('@/lib/recuperar-rol', () => ({ recuperarRol: m.recuperar }))

beforeEach(() => {
  m.recuperar.mockReset()
  localStorage.setItem('maestria-rol-elegido', 'alumno')
  m.perfil = { role: 'DOCENTE', isOnboarded: true }
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ profile: m.perfil }), { status: 200 })))
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  window.history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
})
const seguir = () => screen.queryByRole('button', { name: 'Tengo un código' })

describe('EQE1.1 · la bienvenida no vuelve a preguntar a quien ya tiene rol en la base', () => {
  it('si se recupera, no muestra ninguna pregunta', async () => {
    m.recuperar.mockResolvedValue(true)
    render(<Bienvenida />)
    await waitFor(() => expect(m.recuperar).toHaveBeenCalledWith(m.perfil, m.usuario, expect.any(Function)))
    expect(seguir()).toBeNull()
  })
  it('una cuenta nueva la ve como siempre', async () => {
    m.recuperar.mockResolvedValue(false)
    render(<Bienvenida />)
    expect(await screen.findByRole('button', { name: 'Tengo un código' })).toBeTruthy()
  })
  it('si el refresco falla, la pregunta aparece igual', async () => {
    m.recuperar.mockImplementation(async (_b: unknown, _s: unknown, refrescar: () => Promise<void>) => {
      await refrescar()
      return false
    })
    render(<Bienvenida />)
    expect(await screen.findByRole('button', { name: 'Tengo un código' })).toBeTruthy()
  })
  it('si no se puede leer el perfil, sigue como siempre', async () => {
    m.recuperar.mockResolvedValue(false)
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('sin red') }))
    render(<Bienvenida />)
    expect(await screen.findByRole('button', { name: 'Tengo un código' })).toBeTruthy()
  })
})
