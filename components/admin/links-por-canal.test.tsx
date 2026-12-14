// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { LinksPorCanal } from './links-por-canal'
import { NOMBRE_DEL_CANAL, CANALES } from '@/lib/origen'
import { ORIGEN } from '@/lib/textos'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('LinksPorCanal · LS82 · el «Copiado» se apaga solo y no sobrevive a la pantalla', () => {
  const copiarPrimero = async () => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: vi.fn(async () => {}) } })
    vi.useFakeTimers()
    const vista = render(<LinksPorCanal base="https://ejemplo.test" />)
    const boton = screen.getByRole('button', { name: `${ORIGEN.links.copiar} ${NOMBRE_DEL_CANAL[CANALES[0]]}` })
    await act(async () => {
      fireEvent.click(boton)
    })
    return { vista, boton }
  }

  it('vuelve a «Copiar» a los 2 s', async () => {
    const { boton } = await copiarPrimero()
    expect(boton.textContent).toContain(ORIGEN.links.copiado)
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(boton.textContent).toContain(ORIGEN.links.copiar)
  })

  it('al desmontar, no queda un temporizador corriendo', async () => {
    const { vista } = await copiarPrimero()
    expect(vi.getTimerCount()).toBe(1)
    vista.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
