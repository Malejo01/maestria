// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { SesionAlDia } from './sesion-al-dia'

const m = vi.hoisted(() => ({
  usuario: { role: 'ALUMNO', isOnboarded: true } as Record<string, unknown>,
  recuperar: vi.fn(async (..._: unknown[]) => false),
  guardar: vi.fn(),
}))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: m.usuario }, status: 'authenticated' }) }))
vi.mock('@/hooks/use-refrescar-sesion', () => {
  const refrescar = async () => {}
  return { useRefrescarSesion: () => refrescar }
})
vi.mock('@/lib/recuperar-rol', () => ({ recuperarRol: m.recuperar }))
// El perfil del store es de antes del cambio: no se compara con ese.
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ userProfile: { role: 'DOCENTE' }, setUserProfile: m.guardar }) }))

const PERFIL = { role: 'DOCENTE', isOnboarded: true }
beforeEach(() => {
  m.recuperar.mockClear()
  m.guardar.mockClear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ profile: PERFIL }), { status: 200 })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('EQE1.1 · SesionAlDia mira el rol recién leído de la base', () => {
  it('lo compara con el de la sesión y, si no había nada que corregir, guarda el perfil', async () => {
    render(<SesionAlDia />)
    await waitFor(() => expect(m.guardar).toHaveBeenCalledWith(PERFIL))
    expect(m.recuperar).toHaveBeenCalledExactlyOnceWith(PERFIL, m.usuario, expect.any(Function))
  })
  it('si se ocupó (la página se recarga), no sigue', async () => {
    m.recuperar.mockResolvedValueOnce(true)
    render(<SesionAlDia />)
    await waitFor(() => expect(m.recuperar).toHaveBeenCalled())
    await new Promise((r) => queueMicrotask(() => r(null)))
    expect(m.guardar).not.toHaveBeenCalled()
  })
})
