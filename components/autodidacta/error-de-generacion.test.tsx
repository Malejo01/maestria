// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { ErrorDeGeneracion } from './error-de-generacion'
import { AUTODIDACTA as T } from '@/lib/textos'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('L18-b · armar la práctica sin conexión', () => {
  it('sin conexión, el genérico se cambia por «No hay conexión»', () => {
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
    render(<ErrorDeGeneracion texto={T.noSePudo} />)
    expect(screen.getByRole('alert').textContent).toBe(T.sinRed)
  })

  it('con conexión (un error del servidor) queda como estaba', () => {
    render(<ErrorDeGeneracion texto={T.noSePudo} />)
    expect(screen.getByRole('alert').textContent).toBe(T.noSePudo)
  })

  it('un mensaje propio del servidor no se pisa', () => {
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
    render(<ErrorDeGeneracion texto={T.diagnosticoUsado} />)
    expect(screen.getByRole('alert').textContent).toBe(T.diagnosticoUsado)
  })
})
