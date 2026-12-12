// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { InterruptoresDeAvisos } from './interruptores-de-avisos'
import { PREFERENCIAS_POR_DEFECTO } from '@/lib/email/tipos'
import { instalarAvisoDeSesionVencida } from '@/lib/sesion-vencida'
import { MAILS_DOCENTE } from '@/lib/textos'

/** Un pedido que nunca responde (señal de mala cobertura) y que, como el de verdad, falla si se lo aborta. */
const colgado = vi.fn((_url: unknown, init?: RequestInit) => {
  return new Promise<Response>((_resuelve, rechaza) => {
    init?.signal?.addEventListener('abort', () => rechaza(init.signal!.reason ?? new DOMException('Aborted', 'AbortError')))
  })
})

describe('LS442 · un guardado que no responde no deja la pantalla en «Guardando…» para siempre', () => {
  const original = window.fetch
  beforeEach(() => {
    vi.useFakeTimers()
    colgado.mockClear()
    window.fetch = colgado as unknown as typeof fetch
    instalarAvisoDeSesionVencida()
  })
  afterEach(() => {
    cleanup()
    window.fetch = original
    vi.useRealTimers()
  })

  it('a los 20 s corta el pedido, devuelve el interruptor y dice que no se guardó', async () => {
    render(<InterruptoresDeAvisos inicial={{ ...PREFERENCIAS_POR_DEFECTO, semanal: true }} />)
    const semanal = screen.getByRole('switch', { name: /Resumen de los lunes/ }) as HTMLInputElement
    fireEvent.click(semanal)
    expect(screen.getByText(MAILS_DOCENTE.avisos.guardando)).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(19_000)
    })
    expect(screen.getByText(MAILS_DOCENTE.avisos.guardando)).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_500)
    })
    expect(screen.queryByText(MAILS_DOCENTE.avisos.guardando)).toBeNull()
    expect(screen.getByText(MAILS_DOCENTE.avisos.noSeGuardo)).toBeTruthy()
    expect(semanal.checked).toBe(true)
  })
})
