// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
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
    expect(await screen.findByText('Mensaje copiado')).toBeTruthy()
  })

  it('si no puede copiar, lo dice', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: async () => { throw new Error('no') } } })
    render(<BotonWhatsApp mensaje="x" etiqueta="Recordarle" />)
    await userEvent.click(screen.getByRole('button', { name: /Copiar el mensaje/ }))
    expect(await screen.findByText(/No se pudo copiar/)).toBeTruthy()
  })
})
