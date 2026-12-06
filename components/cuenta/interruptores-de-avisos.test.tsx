// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { InterruptoresDeAvisos } from './interruptores-de-avisos'
import { PREFERENCIAS_POR_DEFECTO } from '@/lib/email/tipos'

describe('AQ4 · interruptores de /cuenta/avisos', () => {
  it('son interruptores (role="switch") con su detalle, no casillas sueltas', () => {
    render(<InterruptoresDeAvisos inicial={{ ...PREFERENCIAS_POR_DEFECTO }} />)
    const interruptores = screen.getAllByRole('switch')
    expect(interruptores).toHaveLength(3)
    for (const i of interruptores) {
      expect(i.getAttribute('aria-describedby')).toBeTruthy()
      // La perilla es un hermano del control (peer): sin ella parecería una casilla.
      expect(i.className).toContain('peer')
      expect(i.parentElement?.querySelectorAll('span[aria-hidden]').length).toBe(2)
    }
  })

  it('al tocarlo guarda y refleja el estado', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ preferencias: { ...PREFERENCIAS_POR_DEFECTO, semanal: false } }) })
    vi.stubGlobal('fetch', fetchMock)
    render(<InterruptoresDeAvisos inicial={{ ...PREFERENCIAS_POR_DEFECTO, semanal: true }} />)
    const semanal = screen.getByRole('switch', { name: /Resumen de los lunes/ }) as HTMLInputElement
    fireEvent.click(semanal)
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toEqual({ semanal: false })
    vi.unstubAllGlobals()
  })
})
