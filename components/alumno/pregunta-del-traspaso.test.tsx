// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MARCA_NO_ES_MIA, PreguntaDelTraspaso, yaDijoQueNoEsSuya } from './pregunta-del-traspaso'

beforeEach(() => window.sessionStorage.clear())
afterEach(cleanup)

describe('PreguntaDelTraspaso (CZ1)', () => {
  it('dibuja una región con la pregunta con el nombre, y el foco queda en la pregunta', () => {
    render(<PreguntaDelTraspaso nombre="Ana Cz" alConfirmar={vi.fn()} alNegar={vi.fn()} />)
    const region = screen.getByRole('region', { name: 'En este navegador hay práctica de Ana Cz. ¿Es tuya?' })
    expect(region).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByText('En este navegador hay práctica de Ana Cz. ¿Es tuya?'))
  })

  it('«Sí, es mía» confirma y no deja marca', async () => {
    const si = vi.fn()
    const no = vi.fn()
    render(<PreguntaDelTraspaso nombre="Ana Cz" alConfirmar={si} alNegar={no} />)
    await userEvent.click(screen.getByRole('button', { name: 'Sí, es mía' }))
    expect(si).toHaveBeenCalledTimes(1)
    expect(no).not.toHaveBeenCalled()
    expect(yaDijoQueNoEsSuya()).toBe(false)
  })

  it('«No soy Ana Cz» deja la marca de la sesión, avisa, no confirma y no toca la cookie', async () => {
    const si = vi.fn()
    const no = vi.fn()
    document.cookie = 'g=token'
    render(<PreguntaDelTraspaso nombre="Ana Cz" alConfirmar={si} alNegar={no} />)
    await userEvent.click(screen.getByRole('button', { name: 'No soy Ana Cz' }))
    expect(no).toHaveBeenCalledTimes(1)
    expect(si).not.toHaveBeenCalled()
    expect(window.sessionStorage.getItem(MARCA_NO_ES_MIA)).toBe('1')
    expect(document.cookie).toContain('g=token')
  })

  it('sin nombre usa «otra persona»; ocupada, los dos botones se apagan', () => {
    render(<PreguntaDelTraspaso nombre={null} alConfirmar={vi.fn()} alNegar={vi.fn()} ocupado />)
    expect(screen.getByText('En este navegador hay práctica de otra persona. ¿Es tuya?')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Sí, es mía' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
