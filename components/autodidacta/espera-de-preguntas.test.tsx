// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EsperaDePreguntas } from '@/components/autodidacta/espera-de-preguntas'
import { ESPERA_ANTES_DEL_AVISO_LARGO_MS } from '@/hooks/use-espera-larga'
import { AUTODIDACTA, CARGANDO } from '@/lib/textos'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('LS368 · la espera de las preguntas no asusta en una carga corta', () => {
  it('al empezar dice «Armando tus preguntas…» (sin «medio minuto»)', () => {
    render(<EsperaDePreguntas id="x" />)
    const region = screen.getByRole('status')
    expect(region.textContent).toContain(CARGANDO.armandoPreguntas)
    expect(region.textContent).not.toContain('medio minuto')
  })

  it('pasados unos segundos, avisa cuánto puede tardar y que no se cierre la pantalla', () => {
    render(<EsperaDePreguntas />)
    act(() => void vi.advanceTimersByTime(ESPERA_ANTES_DEL_AVISO_LARGO_MS))
    expect(screen.getByRole('status').textContent).toContain(AUTODIDACTA.esperaLarga)
  })
})
