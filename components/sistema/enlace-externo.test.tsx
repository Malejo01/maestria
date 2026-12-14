// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { EnlaceExterno } from './enlace-externo'
import { ENLACE_EXTERNO } from '@/lib/textos'

afterEach(cleanup)

describe('EnlaceExterno · LS450', () => {
  it('abre otra pestaña con rel seguro, avisa al lector de pantalla y lleva el ícono', () => {
    const { container } = render(<EnlaceExterno href="https://wa.me/?text=hola">Abrir WhatsApp</EnlaceExterno>)
    const a = screen.getByRole('link')
    expect(a.getAttribute('target')).toBe('_blank')
    expect(a.getAttribute('rel')).toBe('noopener noreferrer')
    expect(a.textContent).toContain(`(${ENLACE_EXTERNO.aviso})`)
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
  })

  it('con destino, el aviso lo nombra', () => {
    render(<EnlaceExterno href="https://x.test" destino="WhatsApp">Hablemos</EnlaceExterno>)
    expect(screen.getByRole('link').textContent).toContain(`(${ENLACE_EXTERNO.conDestino('WhatsApp')})`)
  })

  it('con aria-label propio, el aviso va en la etiqueta (la etiqueta reemplaza al contenido)', () => {
    render(<EnlaceExterno href="/aula/ABC" aria-label="Ver su link: Ana">Ver su link</EnlaceExterno>)
    const a = screen.getByRole('link')
    expect(a.getAttribute('aria-label')).toBe(`Ver su link: Ana (${ENLACE_EXTERNO.aviso})`)
    expect(a.textContent).not.toContain(ENLACE_EXTERNO.aviso)
  })

  it('sin ícono ni aviso cuando el enlace ya los trae', () => {
    const { container } = render(<EnlaceExterno href="/aulas" conIcono={false} sinAviso>Ver como alumno</EnlaceExterno>)
    expect(container.querySelector('svg')).toBeNull()
    expect(screen.getByRole('link').textContent).toBe('Ver como alumno')
  })
})
