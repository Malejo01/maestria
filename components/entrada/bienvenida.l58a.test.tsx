// @vitest-environment jsdom
/**
 * L58 · C691 — Con la sesión ya iniciada y la bienvenida a medias, el programa del link también se recuerda: al terminar se llega
 * a ese programa, también si en el medio se pasó por otra pantalla.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Bienvenida } from './bienvenida'
import { programaRecordado } from '@/lib/preparar-programa'
import { PREPARAR } from '@/lib/textos'

const { replace, getSession } = vi.hoisted(() => ({ replace: vi.fn(), getSession: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace }), useSearchParams: () => new URLSearchParams() }))
vi.mock('next-auth/react', () => ({ getSession }))
vi.mock('@/hooks/use-refrescar-sesion', () => ({ useRefrescarSesion: () => async () => {} }))

beforeEach(() => {
  replace.mockClear()
  getSession.mockResolvedValue({ user: { id: 'alu-1', role: null, isOnboarded: false } })
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
  window.history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
})

const terminar = async () => userEvent.click(await screen.findByRole('button', { name: PREPARAR.bienvenida.boton }))

describe('C691 · el programa del link con la sesión iniciada', () => {
  it('abierto en /preparar?programa=…: al terminar, a ese programa', async () => {
    window.history.replaceState(null, '', '/preparar?programa=analisis1')
    render(<Bienvenida />)
    await terminar()
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/preparar?programa=analisis1'))
  })

  it('si sale y termina la bienvenida en otra pantalla, también', async () => {
    window.history.replaceState(null, '', '/preparar?programa=analisis1')
    render(<Bienvenida />)
    await screen.findByRole('button', { name: PREPARAR.bienvenida.boton })
    cleanup()
    window.history.replaceState(null, '', '/autodidacta')
    render(<Bienvenida />)
    await terminar()
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/preparar?programa=analisis1'))
  })

  it('un `programa` en otra ruta o con forma rara no se recuerda', async () => {
    window.history.replaceState(null, '', '/autodidacta?programa=analisis1')
    render(<Bienvenida />)
    await screen.findByRole('button', { name: /Soy alumno/ })
    expect(programaRecordado(localStorage)).toBeNull()
    cleanup()
    window.history.replaceState(null, '', '/preparar?programa=../x')
    render(<Bienvenida />)
    await screen.findByRole('button', { name: PREPARAR.bienvenida.boton })
    expect(programaRecordado(localStorage)).toBeNull()
  })
})
