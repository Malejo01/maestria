// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { tomarPedidoDeDiagnostico } from '@/lib/abrir-diagnostico'
import { TarjetaDeMateria } from './tarjeta-de-materia'

/** C690 · «Empezar con el diagnóstico» de la lista deja pedido que la materia lo abra. Datos ficticios. */
afterEach(() => {
  cleanup()
  window.sessionStorage.clear()
})

const materia = { id: 4, nombre: 'Biología', temas: 2, fechaExamen: null }
const datos = { temasTotal: 2, bien: 0, hayResultados: false }

function tocar(opciones: Record<string, boolean> = {}) {
  render(<TarjetaDeMateria materia={materia} datos={datos} />)
  const enlace = screen.getByRole('link', { name: /^Empezar con el diagnóstico/ })
  enlace.addEventListener('click', (e) => e.preventDefault())
  fireEvent.click(enlace, opciones)
}

describe('C690 · el botón de la lista', () => {
  it('al tocarlo queda el pedido para esa materia', () => {
    tocar()
    expect(tomarPedidoDeDiagnostico(4)).toBe(true)
  })

  it('abrirlo en otra pestaña (Ctrl) no deja nada pendiente en esta', () => {
    tocar({ ctrlKey: true })
    expect(tomarPedidoDeDiagnostico(4)).toBe(false)
  })
})
