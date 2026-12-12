// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { NAVEGACION } from '@/lib/textos'
import { SaltarAlContenido } from './saltar-al-contenido'

describe('LS418 · SaltarAlContenido', () => {
  it('es un enlace a #contenido con el texto del sistema, oculto hasta recibir el foco', () => {
    render(<SaltarAlContenido />)
    const enlace = screen.getByRole('link', { name: NAVEGACION.saltar })
    expect(enlace.getAttribute('href')).toBe('#contenido')
    expect(enlace.className).toContain('sr-only')
    expect(enlace.className).toContain('focus:not-sr-only')
  })

  it('es lo primero que recibe el foco con Tab', () => {
    document.body.innerHTML = ''
    render(<><SaltarAlContenido /><a href="/x">otro</a></>)
    const enlaces = screen.getAllByRole('link')
    expect(enlaces[0].getAttribute('href')).toBe('#contenido')
  })
})
