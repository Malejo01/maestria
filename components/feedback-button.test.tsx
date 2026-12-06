// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { FeedbackButton } from './feedback-button'
import { CLAVE_ALGO_NO_ANDUVO, MS_DE_LA_PILDORA } from '@/lib/algo-no-anduvo'

let reducido = false
vi.mock('next/navigation', () => ({ usePathname: () => '/materias' }))
vi.mock('framer-motion', async (original) => {
  const real = await original<typeof import('framer-motion')>()
  return { ...real, useReducedMotion: () => reducido }
})

const PILDORA = '¿Algo no anduvo? Contanos acá'

beforeEach(() => {
  window.localStorage.clear()
  reducido = false
  vi.useFakeTimers()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const disparador = () => document.querySelector('button[aria-controls]') as HTMLButtonElement

describe('AM6 · el botón de reportar se encuentra', () => {
  it('la primera vez entra como píldora con el texto y a los 3 s queda el círculo', () => {
    render(<FeedbackButton />)
    expect(screen.getByText(PILDORA)).toBeTruthy()
    expect(window.localStorage.getItem(CLAVE_ALGO_NO_ANDUVO)).toBe('1')
    act(() => {
      vi.advanceTimersByTime(MS_DE_LA_PILDORA + 50)
    })
    expect(screen.queryByText(PILDORA)).toBeNull()
    expect(disparador()).toBeTruthy()
  })

  it('la segunda vez es el círculo directo', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    render(<FeedbackButton />)
    expect(screen.queryByText(PILDORA)).toBeNull()
    expect(screen.queryByText('Reportar problema')).toBeNull()
  })

  it('con el puntero se despliega el texto y al salir se achica', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    render(<FeedbackButton />)
    fireEvent.pointerEnter(disparador(), { pointerType: 'mouse' })
    expect(screen.getByText('Reportar problema')).toBeTruthy()
    fireEvent.pointerLeave(disparador(), { pointerType: 'mouse' })
    expect(screen.queryByText('Reportar problema')).toBeNull()
  })

  it('un toque en el celular no deja el texto desplegado', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    render(<FeedbackButton />)
    fireEvent.pointerEnter(disparador(), { pointerType: 'touch' })
    expect(screen.queryByText('Reportar problema')).toBeNull()
  })

  it('con el foco del teclado se despliega; con foco de mouse, no', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    const matches = vi.spyOn(HTMLElement.prototype, 'matches')
    matches.mockImplementation(() => false)
    render(<FeedbackButton />)
    fireEvent.focus(disparador())
    expect(screen.queryByText('Reportar problema')).toBeNull()
    matches.mockImplementation((q: string) => q === ':focus-visible')
    fireEvent.focus(disparador())
    expect(screen.getByText('Reportar problema')).toBeTruthy()
    fireEvent.blur(disparador())
    expect(screen.queryByText('Reportar problema')).toBeNull()
  })

  it('el nombre accesible contiene el texto visible', () => {
    render(<FeedbackButton />)
    expect(screen.getByRole('button', { name: PILDORA })).toBeTruthy()
  })

  it('el temporizador de los 3 s no se reinicia si cambia el movimiento reducido', () => {
    const { rerender } = render(<FeedbackButton />)
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    reducido = true
    rerender(<FeedbackButton />)
    act(() => {
      vi.advanceTimersByTime(1100)
    })
    expect(screen.queryByText(PILDORA)).toBeNull()
  })

  it('al desmontar se limpia el temporizador', () => {
    const limpiar = vi.spyOn(window, 'clearTimeout')
    const { unmount } = render(<FeedbackButton />)
    unmount()
    expect(limpiar).toHaveBeenCalled()
    expect(() => vi.advanceTimersByTime(MS_DE_LA_PILDORA * 2)).not.toThrow()
  })

  it('con el almacenamiento roto no explota y cuenta como primera vez', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloqueado')
    })
    expect(() => render(<FeedbackButton />)).not.toThrow()
    expect(screen.getByText(PILDORA)).toBeTruthy()
  })

  it('con movimiento reducido el texto queda visible la primera vez, sin achicarse', () => {
    reducido = true
    render(<FeedbackButton />)
    act(() => {
      vi.advanceTimersByTime(MS_DE_LA_PILDORA * 3)
    })
    expect(screen.getByText(PILDORA)).toBeTruthy()
  })

  it('el formulario se abre con un toque', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    render(<FeedbackButton />)
    fireEvent.click(disparador())
    expect(screen.getByRole('dialog', { name: 'Reportar un problema' })).toBeTruthy()
    expect(screen.getByLabelText('Descripción del problema')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Enviar reporte' })).toBeTruthy()
  })

  it('el formulario se envía como antes', async () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) })
    vi.stubGlobal('fetch', fetchMock)
    render(<FeedbackButton />)
    fireEvent.click(disparador())
    fireEvent.change(screen.getByLabelText('Descripción del problema'), { target: { value: 'Se trabó' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Enviar reporte' }))
    })
    expect(fetchMock).toHaveBeenCalledWith('/api/feedback', expect.objectContaining({ method: 'POST' }))
    expect(screen.getByText('Gracias. Quedó registrado.')).toBeTruthy()
  })
})
