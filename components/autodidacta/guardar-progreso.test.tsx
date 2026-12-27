// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const signIn = vi.hoisted(() => vi.fn())
vi.mock('next-auth/react', () => ({ signIn, getProviders: async () => ({ google: {} }) }))

import { AvisoDeAvanceEnElNavegador, GuardarProgreso, rutaDeVuelta } from './guardar-progreso'

afterEach(() => {
  cleanup()
  signIn.mockReset()
})

describe('GuardarProgreso', () => {
  it('invita a guardar con Google y entra con vuelta a /aulas (ahí se traspasa el progreso)', async () => {
    render(<GuardarProgreso />)
    expect(screen.getByRole('heading', { name: 'Guardá tu progreso con Google' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar con Google' }))
    await waitFor(() => expect(signIn).toHaveBeenCalledWith('google', { callbackUrl: '/aulas' }))
  })

  it('se puede cerrar', () => {
    render(<GuardarProgreso />)
    fireEvent.click(screen.getByRole('button', { name: 'Ahora no' }))
    expect(screen.queryByRole('heading', { name: 'Guardá tu progreso con Google' })).toBeNull()
  })

  it('CX5 · con volverA válido vuelve a la portada del instituto', async () => {
    render(<GuardarProgreso volverA="/i/instituto-demo" />)
    fireEvent.click(screen.getByRole('button', { name: 'Guardar con Google' }))
    await waitFor(() => expect(signIn).toHaveBeenCalledWith('google', { callbackUrl: '/i/instituto-demo' }))
  })

  it('CX5 · con un volverA ajeno o torcido vuelve a /aulas', async () => {
    for (const malo of ['https://otro', '//otro.com', '/i/x/../aulas', '/i/x/y', '/aulas', '/i/', '/i/X', 'javascript:alert(1)', '/i/x\n', '']) {
      signIn.mockReset()
      const { unmount } = render(<GuardarProgreso volverA={malo} />)
      fireEvent.click(screen.getByRole('button', { name: 'Guardar con Google' }))
      await waitFor(() => expect(signIn, malo).toHaveBeenCalledWith('google', { callbackUrl: '/aulas' }))
      unmount()
    }
  })

  it('CX5 · el aviso del resultado también valida la vuelta', async () => {
    render(<AvisoDeAvanceEnElNavegador volverA="https://otro" />)
    fireEvent.click(screen.getByRole('button', { name: 'Guardar con Google' }))
    await waitFor(() => expect(signIn).toHaveBeenCalledWith('google', { callbackUrl: '/aulas' }))
  })

  it('CX5 · mutación: sin la validación, el dominio ajeno pasaría y este caso lo pone en rojo', () => {
    const sinValidar = (v?: string) => v ?? '/aulas' // la versión rota: acepta cualquier cosa
    const caso = (f: (v?: string) => string) => f('https://otro') === '/aulas' && f('/i/x/../aulas') === '/aulas'
    expect(caso(rutaDeVuelta), 'la real rechaza').toBe(true)
    expect(caso(sinValidar), 'la mutante sería detectada').toBe(false)
  })
})
