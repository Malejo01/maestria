// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueCambio } from './progreso-por-unidad'
import { AUTODIDACTA, AUTODIDACTA_PROGRESO as P } from '@/lib/textos'
import type { CambioDeTema } from '@/lib/autodidacta-progreso'

afterEach(cleanup)

const nuevo = (tema: string): CambioDeTema => ({ tema, de: 'sin_datos', a: 'flojo', mejoro: false })

describe('L18-c · «Qué cambió» todo desde «sin datos»', () => {
  it('es una sola línea, sin lista ni título, y «Practicar estos temas» pide esos temas', () => {
    const onPracticar = vi.fn()
    const { container } = render(<QueCambio cambios={[nuevo('X'), nuevo('Y'), nuevo('Z')]} onPracticar={onPracticar} />)
    expect(screen.getByText('Con tu práctica, para reforzar: X, Y y Z.')).toBeTruthy()
    expect(screen.queryByText(P.queCambioTitulo)).toBeNull()
    expect(container.querySelector('li')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: P.practicarEstos }))
    expect(onPracticar).toHaveBeenCalledWith(['X', 'Y', 'Z'])
    expect(screen.queryByText(AUTODIDACTA.cuentaComoGratis)).toBeNull()
  })
  it('con un solo tema el botón va en singular', () => {
    render(<QueCambio cambios={[nuevo('X')]} onPracticar={() => {}} />)
    expect(screen.getByRole('button', { name: P.practicarTema })).toBeTruthy()
  })
  it('sin cupo no hay botón; armando, queda apagado; sin pase dice que cuenta como gratis', () => {
    render(<QueCambio cambios={[nuevo('X'), nuevo('Y')]} />)
    expect(screen.queryByRole('button')).toBeNull()
    cleanup()
    render(<QueCambio cambios={[nuevo('X'), nuevo('Y')]} onPracticar={() => {}} ocupado cuentaComoGratis />)
    expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(AUTODIDACTA.cuentaComoGratis)).toBeTruthy()
  })
})
