// @vitest-environment jsdom
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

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

describe('TraspasoDelPortal · compu compartida (CZ1)', () => {
  const preguntar = () => m.fetch.mockResolvedValueOnce(new Response(JSON.stringify({ claimed: false, reason: 'preguntar', nombre: 'Ana Cz', par: 'par-1' }), { status: 409 }))

  it('con el 409 dibuja la pregunta con el nombre, no relee la página y no deja marca de recuperado', async () => {
    preguntar()
    render(<TraspasoDelPortal slug="inst" />)
    const region = await screen.findByRole('region', { name: 'En este navegador hay práctica de Ana Cz. ¿Es tuya?' })
    expect(region.className, 'DD5: en la portada la tarjeta no se centra').toContain('mx-0')
    expect(m.refresh).not.toHaveBeenCalled()
    expect(window.sessionStorage.getItem('maestria:traspaso-recuperado')).toBeNull()
  })

  it('«Sí, es mía» manda confirmado y, con el traspaso, relee y cuenta que se recuperó', async () => {
    preguntar()
    render(<TraspasoDelPortal slug="inst" />)
    m.fetch.mockResolvedValueOnce(new Response(JSON.stringify({ claimed: true, movedAttempts: 2, movedMemberships: 0 }), { status: 200 }))
    await userEvent.click(await screen.findByRole('button', { name: 'Sí, es mía' }))
    await waitFor(() => expect(m.refresh).toHaveBeenCalledTimes(1))
    const init = m.fetch.mock.calls[1][1] as RequestInit
    expect(JSON.parse(String(init.body))).toEqual({ confirmado: true })
    expect(screen.queryByRole('region', { name: /hay práctica de/ })).toBeNull()
    expect(JSON.parse(window.sessionStorage.getItem('maestria:traspaso-recuperado') ?? 'null')).toMatchObject({ slug: 'inst' })
  })

  it('«No soy Ana Cz» no manda nada más, deja la marca y la pregunta se va', async () => {
    preguntar()
    render(<TraspasoDelPortal slug="inst" />)
    await userEvent.click(await screen.findByRole('button', { name: 'No soy Ana Cz' }))
    expect(m.fetch).toHaveBeenCalledTimes(1)
    expect(m.refresh).not.toHaveBeenCalled()
    expect(JSON.parse(window.sessionStorage.getItem('maestria:traspaso-no-es-mia') ?? 'null')).toEqual({ par: 'par-1' })
    expect(screen.queryByRole('region', { name: /hay práctica de/ })).toBeNull()
  })

  it('con la marca de la sesión no se reclama ni se pregunta', async () => {
    window.sessionStorage.setItem('maestria:traspaso-no-es-mia', JSON.stringify({ par: 'par-1' }))
    preguntar()
    const { container } = render(<TraspasoDelPortal slug="inst" />)
    await waitFor(() => expect(m.fetch).toHaveBeenCalledTimes(1))
    await new Promise((r) => setTimeout(r, 0))
    expect(container.textContent).toBe('')
    expect(m.refresh).not.toHaveBeenCalled()
  })

  it('con otra cuenta (otro par) la marca no vale: sale la pregunta', async () => {
    window.sessionStorage.setItem('maestria:traspaso-no-es-mia', JSON.stringify({ par: 'par-de-otra-cuenta' }))
    preguntar()
    render(<TraspasoDelPortal slug="inst" />)
    expect(await screen.findByRole('region', { name: 'En este navegador hay práctica de Ana Cz. ¿Es tuya?' })).toBeTruthy()
  })

  it('un 409 que no es la pregunta cae en el camino de siempre: nada a la vista', async () => {
    m.fetch.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'x' }), { status: 409 }))
    const { container } = render(<TraspasoDelPortal slug="inst" />)
    await waitFor(() => expect(m.fetch).toHaveBeenCalledTimes(1))
    await new Promise((r) => setTimeout(r, 0))
    expect(container.textContent).toBe('')
  })
})
