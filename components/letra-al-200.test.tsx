// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { BotonWhatsApp } from '@/components/docente/boton-whatsapp'
import { MENSAJES_WHATSAPP } from '@/lib/textos'

/**
 * EQD3.4 · A 390 px con la letra al 200 % (o 195 px de ancho). jsdom no calcula la maqueta: se comprueba que cada pieza
 * tenga las clases que la dejan partir en renglones o acomodarse. El resto se mira en pantalla.
 */
afterEach(cleanup)

describe('EQD3.4 (1) · «Copiar el mensaje» envuelve', () => {
  it('los dos botones de WhatsApp pueden partir el texto y achicarse', () => {
    render(<BotonWhatsApp etiqueta="Recordarles" para="Mate" mensaje="hola" />)
    const botones = [screen.getByRole('link'), screen.getByRole('button', { name: new RegExp(MENSAJES_WHATSAPP.botones.copiar) })]
    for (const boton of botones) {
      const clases = boton.className.split(' ')
      expect(clases).toContain('whitespace-normal')
      expect(clases).not.toContain('whitespace-nowrap')
      expect(clases).not.toContain('shrink-0')
      expect(clases).toContain('max-w-full')
    }
  })
})
