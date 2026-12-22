// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MARCA_NO_ES_MIA, marcaVale, PreguntaDelTraspaso } from './pregunta-del-traspaso'

beforeEach(() => window.sessionStorage.clear())
afterEach(cleanup)

describe('PreguntaDelTraspaso (CZ1)', () => {
  it('dibuja una región con la pregunta con el nombre, y el foco queda en la pregunta', () => {
    render(<PreguntaDelTraspaso nombre="Ana Cz" par="par-1" alConfirmar={vi.fn()} alNegar={vi.fn()} />)
    const region = screen.getByRole('region', { name: 'En este navegador hay práctica de Ana Cz. ¿Es tuya?' })
    expect(region).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByText('En este navegador hay práctica de Ana Cz. ¿Es tuya?'))
  })

  it('«Sí, es mía» confirma y no deja marca', async () => {
    const si = vi.fn()
    const no = vi.fn()
    render(<PreguntaDelTraspaso nombre="Ana Cz" par="par-1" alConfirmar={si} alNegar={no} />)
    await userEvent.click(screen.getByRole('button', { name: 'Sí, es mía' }))
    expect(si).toHaveBeenCalledTimes(1)
    expect(no).not.toHaveBeenCalled()
    expect(marcaVale('par-1')).toBe(false)
  })

  it('«No soy Ana Cz» deja la marca de la sesión, avisa, no confirma y no toca la cookie', async () => {
    const si = vi.fn()
    const no = vi.fn()
    document.cookie = 'g=token'
    render(<PreguntaDelTraspaso nombre="Ana Cz" par="par-1" alConfirmar={si} alNegar={no} />)
    await userEvent.click(screen.getByRole('button', { name: 'No soy Ana Cz' }))
    expect(no).toHaveBeenCalledTimes(1)
    expect(si).not.toHaveBeenCalled()
    expect(JSON.parse(window.sessionStorage.getItem(MARCA_NO_ES_MIA) ?? 'null')).toEqual({ par: 'par-1' })
    expect(marcaVale('par-1')).toBe(true)
    expect(marcaVale('par-de-otra-cuenta'), 'con otro par la marca no vale').toBe(false)
    expect(document.cookie).toContain('g=token')
  })

  it('sin nombre usa «otra persona»; ocupada, los dos botones se apagan', () => {
    render(<PreguntaDelTraspaso nombre={null} par={null} alConfirmar={vi.fn()} alNegar={vi.fn()} ocupado />)
    expect(screen.getByText('En este navegador hay práctica de otra persona. ¿Es tuya?')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Sí, es mía' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('DD5: acepta un className (mx-0 anula el centrado) y la pregunta con foco conserva su contorno', () => {
    render(<PreguntaDelTraspaso nombre="Ana Cz" par="par-1" alConfirmar={vi.fn()} alNegar={vi.fn()} className="mx-0" />)
    const region = screen.getByRole('region')
    expect(region.className).toContain('mx-0')
    expect(region.className).toContain('max-w-md')
    const pregunta = screen.getByText('En este navegador hay práctica de Ana Cz. ¿Es tuya?')
    expect(pregunta.className).toContain('rounded-sm')
    expect(pregunta.className).toContain('outline-offset-4')
    expect(pregunta.className).not.toContain('outline-none')
  })
})
