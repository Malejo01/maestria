// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { SincronizaContexto } from './sincroniza-contexto'
import { dejarPasar } from '@/tests/lib/turnos'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

beforeEach(() => {
  window.sessionStorage.clear()
  refresh.mockClear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('LS36 · la cookie de contexto se pide una vez por pestaña y por cuenta', () => {
  it('quien entra con otra cuenta en la misma pestaña la recibe; la misma cuenta no la vuelve a pedir', async () => {
    const pedido = vi.fn(async () => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', pedido)

    const a = render(<SincronizaContexto userId="alumna-1" />)
    await waitFor(() => expect(pedido).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1))
    a.unmount()

    // Otra cuenta, misma pestaña: antes la marca de la pestaña lo impedía.
    const b = render(<SincronizaContexto userId="agus-2" />)
    await waitFor(() => expect(pedido).toHaveBeenCalledTimes(2))
    b.unmount()

    // La misma cuenta otra vez: ya se pidió.
    render(<SincronizaContexto userId="agus-2" />)
    // Se deja pasar un rato: comprueba que NO se vuelve a pedir.
    await dejarPasar(30)
    expect(pedido).toHaveBeenCalledTimes(2)
  })
})
