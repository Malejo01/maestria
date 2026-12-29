// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { InterruptoresDeAvisos } from './interruptores-de-avisos'
import { PREFERENCIAS_POR_DEFECTO } from '@/lib/email/tipos'
import { MAILS_DOCENTE } from '@/lib/textos'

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

  it('LS118c · el aviso «no te va a llegar ningún mail» entra a una región viva que ya estaba montada', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ preferencias: { ...PREFERENCIAS_POR_DEFECTO, bienvenida: false, semanal: false, practico: false } }) })
    vi.stubGlobal('fetch', fetchMock)
    const { container } = render(<InterruptoresDeAvisos inicial={{ ...PREFERENCIAS_POR_DEFECTO, bienvenida: false, semanal: false, practico: true }} />)
    const region = container.querySelector('[data-aviso-ningun-mail]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('')
    // LS118c2 · Vacía, la región no ocupa lugar (sale del flujo) y no es el último hijo: en un `space-y` sumaría su margen.
    expect(region.className).toContain('empty:sr-only')
    expect(region.nextElementSibling).not.toBeNull()
    expect(screen.queryByText(MAILS_DOCENTE.avisos.ningunMail)).toBeNull()
    fireEvent.click(screen.getByRole('switch', { name: /Tu alumno practicó/ }))
    await waitFor(() => expect(region.textContent).toBe(MAILS_DOCENTE.avisos.soloAvisosDelPlan))
    expect(container.querySelector('[data-aviso-ningun-mail]')).toBe(region)
    vi.unstubAllGlobals()
  })
})
