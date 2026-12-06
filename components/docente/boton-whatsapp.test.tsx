// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BotonWhatsApp } from './boton-whatsapp'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('BotonWhatsApp (AO5)', () => {
  it('abre wa.me con el texto, sin número', () => {
    render(<BotonWhatsApp mensaje="Hola Lu" etiqueta="Recordarle" para="Lu" />)
    const a = screen.getByRole('link', { name: /Recordarle: Lu/ })
    expect(a.getAttribute('href')).toBe('https://wa.me/?text=Hola%20Lu')
    expect(a.getAttribute('target')).toBe('_blank')
  })

  it('con teléfono lo pone en el link', () => {
    render(<BotonWhatsApp mensaje="Hola" telefono="+54 11 5555 1234" etiqueta="Recordarle" />)
    expect(screen.getByRole('link').getAttribute('href')).toBe('https://wa.me/541155551234?text=Hola')
  })

  it('copia el mensaje y lo confirma', async () => {
    const writeText = vi.fn(async () => {})
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    render(<BotonWhatsApp mensaje="Hola Lu" etiqueta="Recordarle" />)
    await userEvent.click(screen.getByRole('button', { name: /Copiar el mensaje/ }))
    expect(writeText).toHaveBeenCalledWith('Hola Lu')
    expect((await screen.findAllByText('Mensaje copiado')).length).toBeGreaterThan(0)
  })

  it('si no puede copiar, lo dice', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: async () => { throw new Error('no') } } })
    render(<BotonWhatsApp mensaje="x" etiqueta="Recordarle" />)
    await userEvent.click(screen.getByRole('button', { name: /Copiar el mensaje/ }))
    expect((await screen.findAllByText(/No se pudo copiar/)).length).toBeGreaterThan(0)
  })

  it('el copiado vuelve a su estado a los 3 s', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: async () => {} } })
    render(<BotonWhatsApp mensaje="Hola" etiqueta="Recordarle" />)
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      await userEvent.click(screen.getByRole('button', { name: /Copiar el mensaje/ }))
      expect((await screen.findAllByText('Mensaje copiado')).length).toBeGreaterThan(0)
      await act(async () => { vi.advanceTimersByTime(3100) })
      expect(screen.queryAllByText('Mensaje copiado').length).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })
})
