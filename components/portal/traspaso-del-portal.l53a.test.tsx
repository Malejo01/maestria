// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { TraspasoDelPortal } from './traspaso-del-portal'
import { TRASPASO_COMPARTIDO as T } from '@/lib/textos'

/** C652 · Con el traspaso confirmado el cuestionario a medias pasa a la cuenta; con «No soy …», nunca. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
const VIEJA = 'maestria:borrador:guest_a:materia-7'
const NUEVA = 'maestria:borrador:cuenta1:materia-7'
const json = (status: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status })
const pedir = vi.fn()

beforeEach(() => {
  window.localStorage.clear()
  window.sessionStorage.clear()
  window.localStorage.setItem(VIEJA, JSON.stringify({ actualizadoEl: '2026-12-29T10:00:00Z', config: {} }))
  vi.stubGlobal('fetch', pedir)
  pedir.mockReset()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const preguntar = () => json(409, { claimed: false, reason: 'preguntar', nombre: 'Ana', par: 'p1' })
const reclamado = () => json(200, { claimed: true, movedAttempts: 1, movedMemberships: 0, borradores: { de: ['guest_a'], a: 'cuenta1' } })

describe('L53 · TraspasoDelPortal y los borradores', () => {
  it('reclamado: pasa a la cuenta', async () => {
    pedir.mockResolvedValue(reclamado())
    render(<TraspasoDelPortal slug="s" />)
    await waitFor(() => expect(window.localStorage.getItem(NUEVA)).not.toBeNull())
    expect(window.localStorage.getItem(VIEJA)).toBeNull()
  })

  it('«No soy …»: se queda en el invitado', async () => {
    pedir.mockResolvedValue(preguntar())
    render(<TraspasoDelPortal slug="s" />)
    fireEvent.click(await screen.findByRole('button', { name: T.no('Ana') }))
    expect(pedir).toHaveBeenCalledTimes(1)
    expect(window.localStorage.getItem(VIEJA)).not.toBeNull()
    expect(window.localStorage.getItem(NUEVA)).toBeNull()
  })

  it('«Sí, es mía»: pasa', async () => {
    pedir.mockResolvedValueOnce(preguntar()).mockResolvedValueOnce(reclamado())
    render(<TraspasoDelPortal slug="s" />)
    fireEvent.click(await screen.findByRole('button', { name: T.si }))
    await waitFor(() => expect(window.localStorage.getItem(NUEVA)).not.toBeNull())
  })
})
