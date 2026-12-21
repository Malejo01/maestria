// @vitest-environment jsdom
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'

const m = vi.hoisted(() => ({ refresh: vi.fn(), fetch: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: m.refresh }) }))

import { TraspasoDelPortal } from './traspaso-del-portal'

const responde = (cuerpo: unknown, status = 200) => m.fetch.mockResolvedValue(new Response(JSON.stringify(cuerpo), { status }))

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('fetch', m.fetch)
  window.sessionStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('TraspasoDelPortal (CX1)', () => {
  it('un solo POST al montar, también con StrictMode', async () => {
    responde({ claimed: false, reason: 'sin_invitado' })
    render(
      <StrictMode>
        <TraspasoDelPortal slug="inst" />
      </StrictMode>,
    )
    await waitFor(() => expect(m.fetch).toHaveBeenCalledTimes(1))
    expect(m.fetch.mock.calls[0][0]).toBe('/api/student/guest/claim')
    expect((m.fetch.mock.calls[0][1] as RequestInit).method).toBe('POST')
  })

  it('con un traspaso real: vuelve a leer la página una vez y cuenta que se recuperó', async () => {
    responde({ claimed: true, movedAttempts: 2, movedMemberships: 0 })
    render(
      <StrictMode>
        <TraspasoDelPortal slug="inst" />
      </StrictMode>,
    )
    await waitFor(() => expect(m.refresh).toHaveBeenCalledTimes(1))
    // CX6: la línea la muestra RecuperadoDelPortal tras el refresco; acá queda la marca, puesta antes de releer.
    expect(JSON.parse(window.sessionStorage.getItem('maestria:traspaso-recuperado') ?? 'null')).toMatchObject({ slug: 'inst' })
  })

  it.each([
    ['un 500', { error: 'x' }, 500],
    ['sin_invitado', { claimed: false, reason: 'sin_invitado' }, 200],
  ])('con %s: no muestra nada y no relee', async (_n, cuerpo, status) => {
    responde(cuerpo, status)
    const { container } = render(<TraspasoDelPortal slug="inst" />)
    await waitFor(() => expect(m.fetch).toHaveBeenCalledTimes(1))
    await new Promise((r) => setTimeout(r, 0))
    expect(container.textContent).toBe('')
    expect(m.refresh).not.toHaveBeenCalled()
  })

  it('un invitado reclamado sin intentos ni grupos (solo su materia): relee la página, pero no muestra la línea', async () => {
    responde({ claimed: true, movedAttempts: 0, movedMemberships: 0 })
    const { container } = render(<TraspasoDelPortal slug="inst" />)
    await waitFor(() => expect(m.refresh).toHaveBeenCalledTimes(1))
    await new Promise((r) => setTimeout(r, 0))
    expect(container.textContent).toBe('')
    expect(window.sessionStorage.getItem('maestria:traspaso-recuperado')).toBeNull()
  })

  it('si la red falla, no muestra nada', async () => {
    m.fetch.mockRejectedValue(new Error('red'))
    const { container } = render(<TraspasoDelPortal slug="inst" />)
    await waitFor(() => expect(m.fetch).toHaveBeenCalledTimes(1))
    await new Promise((r) => setTimeout(r, 0))
    expect(container.textContent).toBe('')
    expect(m.refresh).not.toHaveBeenCalled()
  })
})
