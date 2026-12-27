// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { AccesosGrandes } from '@/components/docente/accesos-grandes'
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

describe('EQD3.4 (2) · accesos de Hoy y barra de abajo', () => {
  it('los accesos grandes van en una columna cuando no entran dos', () => {
    const { container } = render(<AccesosGrandes vista="alumnos" />)
    const grilla = container.querySelector('[data-accesos-grandes] > div')!
    expect(grilla.className.split(' ')).toContain('max-[20em]:grid-cols-1')
  })

  it('el rótulo de la barra de abajo se achica con la pantalla angosta (cinco pestañas con «ambos»)', () => {
    const caparazon = readFileSync(join(process.cwd(), 'components/caparazon/caparazon.tsx'), 'utf8')
    const barra = caparazon.slice(caparazon.indexOf('function BarraInferior'), caparazon.indexOf('function Franja'))
    expect(barra).toContain('text-[min(0.6875rem,3.8vw)]')
    expect(barra).toContain('text-center')
  })
})
