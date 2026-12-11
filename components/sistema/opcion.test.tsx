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
    const tilde = b.querySelector('[data-opcion-elegida]')
    expect(tilde).not.toBeNull()
    expect(tilde?.getAttribute('aria-hidden')).toBe('true')
  })
  it('sin elegir: sin tilde y aria-pressed=false', () => {
    render(<Opcion activa={false}>5 preguntas</Opcion>)
    const b = screen.getByRole('button', { name: '5 preguntas' })
    expect(b.getAttribute('aria-pressed')).toBe('false')
    expect(b.querySelector('[data-opcion-elegida]')).toBeNull()
  })
  it('tarjeta elegida: el tilde va arriba a la derecha, sin ocupar lugar en el texto', () => {
    render(<Opcion activa forma="tarjeta">Secundario</Opcion>)
    const b = screen.getByRole('button', { name: 'Secundario' })
    expect(b.className).toContain('relative')
    expect(b.querySelector('[data-opcion-elegida]')?.getAttribute('class')).toContain('absolute')
  })
})
