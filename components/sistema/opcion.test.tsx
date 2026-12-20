// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Opcion } from './opcion'

afterEach(cleanup)

describe('Opcion (LS205): el elegido se ve sin depender del color', () => {
  it('elegida: lleva un tilde decorativo y aria-pressed=true; el nombre accesible no cambia', () => {
    render(<Opcion activa>10 preguntas</Opcion>)
    const b = screen.getByRole('button', { name: '10 preguntas' })
    expect(b.getAttribute('aria-pressed')).toBe('true')
    const tilde = b.querySelector('[data-opcion-elegida="true"]')
    expect(tilde).not.toBeNull()
    expect(tilde?.getAttribute('aria-hidden')).toBe('true')
  })
  it('LS205b: elegido y no elegido reservan el mismo lugar del tilde (mismo padding y mismo ancho de ícono), el otro va invisible', () => {
    render(<><Opcion activa>Uno</Opcion><Opcion activa={false}>Dos</Opcion></>)
    const elegido = screen.getByRole('button', { name: 'Uno' })
    const libre = screen.getByRole('button', { name: 'Dos' })
    const clasesSinEstado = (b: HTMLElement) => b.className.split(' ').filter((c) => !/^(border-accion|bg-accion-tenue|border-borde-control|bg-superficie-tarjeta|hover:border-texto)$/.test(c)).sort().join(' ')
    expect(clasesSinEstado(elegido)).toBe(clasesSinEstado(libre))
    const t1 = elegido.querySelector('svg') as SVGElement
    const t2 = libre.querySelector('svg') as SVGElement
    expect(t2).not.toBeNull()
    expect(t2.getAttribute('class')).toContain('invisible')
    expect(t1.getAttribute('class')).not.toContain('invisible')
    const reserva = (t: SVGElement) => (t.getAttribute('class') ?? '').split(' ').filter((c) => c !== 'invisible').sort().join(' ')
    expect(reserva(t2)).toBe(reserva(t1))
    expect(t2.getAttribute('aria-hidden')).toBe('true')
  })
  it('sin elegir: el tilde no está visible y aria-pressed=false', () => {
    render(<Opcion activa={false}>5 preguntas</Opcion>)
    const b = screen.getByRole('button', { name: '5 preguntas' })
    expect(b.getAttribute('aria-pressed')).toBe('false')
    expect(b.querySelector('[data-opcion-elegida="true"]')).toBeNull()
    expect(b.querySelector('[data-opcion-elegida="false"]')?.getAttribute('class')).toContain('invisible')
  })
  it('tarjeta elegida: el tilde va arriba a la derecha, sin ocupar lugar en el texto', () => {
    render(<Opcion activa forma="tarjeta">Secundario</Opcion>)
    const b = screen.getByRole('button', { name: 'Secundario' })
    expect(b.className).toContain('relative')
    expect(b.querySelector('[data-opcion-elegida="true"]')?.getAttribute('class')).toContain('absolute')
  })
})
