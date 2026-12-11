// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Boton } from './boton'

describe('Boton deshabilitado (LS171)', () => {
  it.each(['principal', 'secundario'] as const)('%s: sigue viéndose como botón y no se apaga a media opacidad', (variante) => {
    render(<Boton variante={variante} disabled>Guardar</Boton>)
    const clases = screen.getByRole('button', { name: 'Guardar' }).className
    expect(clases).toContain('disabled:opacity-100')
    expect(clases).toContain('disabled:border-borde')
    expect(clases).toContain('disabled:bg-superficie-suave')
    expect(clases).toContain('disabled:text-texto-suave')
    expect(clases).not.toContain('disabled:opacity-50')
  })
})
