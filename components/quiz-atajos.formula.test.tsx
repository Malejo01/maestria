// @vitest-environment jsdom
/** EQD3.2 (revisión) · Con una fórmula ancha enfocada solo se frenan ← y →: el resto de los atajos sigue andando. */
import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAtajosDeCuestionario } from './quiz-atajos'

afterEach(cleanup)

const acciones = { elegir: vi.fn(), salir: vi.fn(), ayuda: vi.fn(), anterior: vi.fn(), siguiente: vi.fn() }
const estado = { tipoDePregunta: 'multiple_choice' as const, cantidadDeOpciones: 4, hayRespuesta: false, enviada: false, dialogoAbierto: false, puedeIrAtras: true, puedeIrAdelante: true }

function Pantalla() {
  useAtajosDeCuestionario({ activo: true, estado, acciones })
  return <span tabIndex={0} data-formula-deslizable="">x</span>
}

describe('EQD3.2 · atajos con una fórmula enfocada', () => {
  it('Esc, ?, 1-4 y A-D andan; ← y → quedan para deslizar', () => {
    const { container } = render(<Pantalla />)
    const formula = container.querySelector('span')!
    formula.focus()
    for (const key of ['Escape', '?', '2', 'c']) fireEvent.keyDown(formula, { key })
    expect(acciones.salir).toHaveBeenCalledTimes(1)
    expect(acciones.ayuda).toHaveBeenCalledTimes(1)
    expect(acciones.elegir).toHaveBeenCalledTimes(2)
    for (const key of ['ArrowLeft', 'ArrowRight']) expect(fireEvent.keyDown(formula, { key })).toBe(true)
    expect(acciones.anterior).not.toHaveBeenCalled()
    expect(acciones.siguiente).not.toHaveBeenCalled()
  })
})
