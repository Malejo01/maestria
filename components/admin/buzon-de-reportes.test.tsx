// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { olvidarLecturas } from '@/lib/pedir-json'
import { BuzonDeReportes } from './buzon-de-reportes'
import { EVENTO_SESION_VENCIDA } from '@/lib/sesion-vencida'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('BuzonDeReportes · LS95c · sesión vencida', () => {
  const responder = (estado: number, cuerpo: unknown) =>
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(cuerpo), { status: estado })))

  it('un 500 muestra «Reintentar» (control)', async () => {
    olvidarLecturas()
    responder(500, { error: 'Se cayó' })
    render(<BuzonDeReportes />)
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })

  it('un 401 sesion_vencida no pinta CargaFallida ni «Tu sesión venció»: ya lo dice la franja global', async () => {
    olvidarLecturas()
    responder(401, { error: 'sesion_vencida' })
    const avisada = new Promise<void>((resolver) => window.addEventListener(EVENTO_SESION_VENCIDA, () => resolver(), { once: true }))
    render(<BuzonDeReportes />)
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    // El aviso global sale justo antes de que la lectura devuelva el error: se espera a que salga y se deja asentar el render.
    await avisada
    await act(async () => {})
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
    expect(screen.queryByText(/Tu sesión venció/)).toBeNull()
    expect(screen.getByRole('status')).toBeTruthy()
  })
})
