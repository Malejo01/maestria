// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Boton } from './boton'

describe('Boton deshabilitado (LS171)', () => {
  it.each(['principal', 'secundario', 'icono'] as const)('%s: sigue viéndose como botón y no se apaga a media opacidad', (variante) => {
    render(<Boton variante={variante} disabled>Guardar</Boton>)
    const clases = screen.getByRole('button', { name: 'Guardar' }).className
    expect(clases).toContain('disabled:opacity-100')
    expect(clases).toContain('disabled:border-borde')
    // LS204: `superficie-suave` es azulada (en oscuro, azul marino): deshabilitado parecía un botón azul tenue activo.
    expect(clases).toContain('disabled:bg-superficie-base')
    expect(clases).not.toContain('disabled:bg-superficie-suave')
    expect(clases).not.toMatch(/disabled:bg-accion/)
    expect(clases).toContain('disabled:text-texto-suave')
    expect(clases).not.toContain('disabled:opacity-50')
  })
})

describe('Boton icono deshabilitado (BR11d)', () => {
  it('usa el mismo fondo que el resto de los deshabilitados (superficie-base: en oscuro superficie-suave es azul y parece activo)', () => {
    render(<Boton variante="icono" disabled aria-label="Subir" />)
    const clases = screen.getByRole('button', { name: 'Subir' }).className
    expect(clases).toContain('disabled:bg-superficie-base')
    expect(clases).not.toContain('disabled:bg-superficie-suave')
  })
})

describe('Boton pareceHabilitado (LS171c)', () => {
  it('deshabilitado con la marca se dibuja como habilitado y lo dice con un atributo, no con una clase de opacidad', () => {
    render(<Boton disabled pareceHabilitado>Entrar</Boton>)
    const b = screen.getByRole('button', { name: 'Entrar' })
    expect(b.hasAttribute('data-parece-habilitado')).toBe(true)
    expect(b.className).toContain('disabled:bg-accion')
    expect(b.className).toContain('disabled:text-texto-sobre-accion')
  })
  it('sin la marca no hay atributo', () => {
    render(<Boton disabled>Entrar</Boton>)
    expect(screen.getByRole('button', { name: 'Entrar' }).hasAttribute('data-parece-habilitado')).toBe(false)
  })
})
