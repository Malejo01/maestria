// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ContarComoLeFue } from './contar-como-le-fue'
import { MENSAJES_WHATSAPP } from '@/lib/textos'

afterEach(cleanup)
const D = MENSAJES_WHATSAPP.dialogo
const MENSAJE = 'Hola Lu, hiciste la tarea «Matemática»: tu mejor nota fue 8,0 de 10. Muy bien, seguí así.'

describe('ContarComoLeFue (BM2b)', () => {
  it('el botón abre un diálogo con el mensaje editable; no abre WhatsApp todavía', async () => {
    const usuario = userEvent.setup()
    render(<ContarComoLeFue etiqueta="Contarle cómo le fue" mensaje={MENSAJE} />)
    expect(document.querySelector('a[href*="wa.me"]')).toBeNull()
    await usuario.click(screen.getByRole('button', { name: 'Contarle cómo le fue' }))
    const campo = screen.getByLabelText(D.mensaje) as HTMLTextAreaElement
    expect(campo.value).toBe(MENSAJE)
    expect(screen.getByRole('button', { name: D.copiar })).toBeTruthy()
    expect(screen.getByRole('link', { name: new RegExp(`^${D.abrir}`) })).toBeTruthy()
  })

  it('lo que se edita es lo que se copia y lo que va a WhatsApp', async () => {
    const usuario = userEvent.setup()
    render(<ContarComoLeFue etiqueta="Contarle cómo le fue" mensaje="Hola" telefono="+54 9 11 5555-1234" />)
    await usuario.click(screen.getByRole('button', { name: 'Contarle cómo le fue' }))
    const campo = screen.getByLabelText(D.mensaje)
    await usuario.clear(campo)
    await usuario.type(campo, 'Mensaje nuevo')
    await usuario.click(screen.getByRole('button', { name: D.copiar }))
    expect(await navigator.clipboard.readText()).toBe('Mensaje nuevo')
    expect(screen.getByRole('link', { name: new RegExp(`^${D.abrir}`) }).getAttribute('href')).toBe('https://wa.me/5491155551234?text=Mensaje%20nuevo')
  })
})
