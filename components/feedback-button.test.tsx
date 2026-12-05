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

const disparador = () => screen.getByRole('button', { name: 'Reportar un problema' })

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

  it('con hover o foco se despliega el texto', () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    render(<FeedbackButton />)
    fireEvent.focus(disparador())
    expect(screen.getByText('Reportar problema')).toBeTruthy()
    fireEvent.blur(disparador())
    expect(screen.queryByText('Reportar problema')).toBeNull()
    fireEvent.mouseEnter(disparador())
    expect(screen.getByText('Reportar problema')).toBeTruthy()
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
